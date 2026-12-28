param(
  [switch]$PythonOnly,
  [int]$PythonPort = 8001
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$PyDir = Join-Path $RepoRoot "engines\afiliops-py"
$VenvPy = Join-Path $PyDir ".venv\Scripts\python.exe"

if (-not (Test-Path $VenvPy)) {
  Write-Host "[AfiliOps Polyglot] Virtualenv Python belum ditemukan di $VenvPy." -ForegroundColor Yellow
  Write-Host "Membuat virtualenv dan memasang dependensi Python..." -ForegroundColor Cyan
  $SysPy = (Get-Command python -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
  if (-not $SysPy -or $SysPy -like "*WindowsApps*") {
    $Candidate = Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"
    if (Test-Path $Candidate) { $SysPy = $Candidate }
  }
  if (-not $SysPy) {
    throw "Python 3.12 tidak ditemukan. Jalankan: winget install --id Python.Python.3.12 --exact"
  }
  & $SysPy -m venv (Join-Path $PyDir ".venv")
  & $VenvPy -m pip install -e "$PyDir[dev]" --quiet
}

if ($PythonOnly) {
  Write-Host "[AfiliOps Polyglot] Menyalakan Python FastAPI Engine di http://127.0.0.1:$PythonPort ..." -ForegroundColor Green
  Push-Location $PyDir
  try {
    & $VenvPy -m uvicorn app.main:app --host 127.0.0.1 --port $PythonPort --reload
  } finally {
    Pop-Location
  }
  exit 0
}

Write-Host "[AfiliOps Polyglot] Menyalakan 3-Layer Stack:" -ForegroundColor Green
Write-Host "  1. Next.js TypeScript Gateway -> http://localhost:3000" -ForegroundColor Cyan
Write-Host "  2. Python FastAPI AI/Finance  -> http://127.0.0.1:$PythonPort (Port 8000 tetap bebas untuk Luna BE-Local-Engine)" -ForegroundColor Cyan
Write-Host "  3. Supabase PostgreSQL PLpgSQL -> Live Cloud RPC" -ForegroundColor Cyan

$pyProc = Start-Process -FilePath $VenvPy `
  -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$PythonPort" `
  -WorkingDirectory $PyDir `
  -PassThru -NoNewWindow

try {
  Push-Location $RepoRoot
  & npm run dev
} finally {
  Pop-Location
  if ($pyProc -and -not $pyProc.HasExited) {
    Write-Host "[AfiliOps Polyglot] Menghentikan Python FastAPI Engine (PID $($pyProc.Id))..." -ForegroundColor Yellow
    Stop-Process -Id $pyProc.Id -Force -ErrorAction SilentlyContinue
  }
}
