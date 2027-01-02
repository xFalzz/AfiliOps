"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { UMKM_RULEBOOKS, WORKFLOW_STEPS } from "@/lib/landing-data";
import {
  AfiliOpsMark,
  ClippedSwitch,
  ElasticButton,
  LocalTickRuler,
  type SwitchOption,
} from "./PremotioPrimitives";
import { StoryCanvasEngine, type CanvasSceneState } from "./StoryCanvasEngine";

// Scene media and content definitions for the scroll story.

const LIBRARY_POSTERS = [
  { tag: "DASBOR BRAND", title: "Portal Owner", meta: "Ringkasan Bisnis", tone: "dark", img: "/media/dash-owner.webp" },
  { tag: "DETIK 00:04", title: "Cek Video", meta: "Aturan BPOM", tone: "crimson", img: "/media/dash-video.webp" },
  { tag: "KOMISI BERSIH", title: "Hitung Pasti", meta: "Tanpa Salah Bayar", tone: "light", img: "/media/dash-payouts.webp" },
  { tag: "PANDUAN EDIT", title: "Potong Cepat", meta: "Tanpa Rekam Ulang", tone: "charcoal", img: "/media/be-local-engine.webp" },
  { tag: "ATURAN UMKM", title: "Siap Pakai", meta: "Skincare & F&B", tone: "dark", img: "/media/be-python-docs.webp" },
  { tag: "PERSETUJUAN", title: "Kendali Owner", meta: "Keputusan di Anda", tone: "light", img: "/media/dash-approvals.webp" },
  { tag: "SIMULATOR", title: "Coba Langsung", meta: "Video & Komisi", tone: "crimson", img: "/media/fe-studio.webp" },
  { tag: "MODE GELAP", title: "Nyaman di Mata", meta: "Tinjauan Panjang", tone: "charcoal", img: "/media/dash-owner-dark.webp" },
  { tag: "KEAMANAN", title: "Data Terpisah", meta: "Aman per Brand", tone: "dark", img: "/media/dash-developer.webp" },
  { tag: "AKUN PINTAR", title: "Masuk Cepat", meta: "Otomatis Kenali Peran", tone: "light", img: "/media/dash-login.webp" },
  { tag: "PORTAL", title: "Kreator Hub", meta: "Banyak Sosmed", tone: "crimson", img: "/media/dash-kreator.webp" },
  { tag: "KEAMANAN DATA", title: "Terjaga Utuh", meta: "Riwayat Tercatat", tone: "charcoal", img: "/media/fe-arsitektur.webp" },
  { tag: "DAFTAR BARU", title: "Banyak Brand", meta: "Kode Undangan", tone: "dark", img: "/media/dash-register.webp" },
  { tag: "BERANDA", title: "Halaman Utama", meta: "Interaktif Penuh", tone: "light", img: "/media/fe-hero.webp" },
  { tag: "LAPORAN TOKO", title: "Potong Retur", meta: "TikTok & Shopee", tone: "charcoal", img: "/media/be-python-docs.webp" },
  { tag: "SLIP KOMISI", title: "Rekap Bersih", meta: "Rp 2.030.000 Net", tone: "crimson", img: "/media/dash-payouts.webp" },
] as const;

const MODULE_CATEGORIES = [
  { id: "audit", label: "Cek Video", desc: "Menandai detik ucapan, teks layar, dan caption yang berisiko kena teguran.", img: "/media/dash-video.webp" },
  { id: "rulebook", label: "Aturan Brand", desc: "Pilihan aturan siap pakai untuk Skincare BPOM, F&B Kesehatan, dan Fashion Lokal.", img: "/media/fe-studio.webp" },
  { id: "luna", label: "Panduan Edit", desc: "Langkah potong suara dan ganti teks layar yang jelas tanpa perlu rekam ulang.", img: "/media/be-local-engine.webp" },
  { id: "escrow", label: "Komisi Bersih", desc: "Hitung komisi bulat tanpa pesanan retur dan batal dengan rumus pasti.", img: "/media/dash-payouts.webp" },
  { id: "hitl", label: "Persetujuan", desc: "Revisi konten penting dan pencairan komisi besar selalu menunggu izin Anda.", img: "/media/dash-approvals.webp" },
  { id: "csv", label: "Laporan Toko", desc: "Unggah laporan penjualan dari TikTok Shop, Shopee, Tokopedia, dan Lazada.", img: "/media/dash-owner-dark.webp" },
  { id: "rls", label: "Banyak Brand", desc: "Kelola banyak ruang kerja brand dengan data terpisah dan tidak pernah tercampur.", img: "/media/dash-owner.webp" },
] as const;

const CONSTELLATION_CARDS = [
  { x: "14%", y: "8%", w: "21%", tag: "CEK VIDEO", title: "Detik 00:04", tone: "light", catIdx: 0, img: "/media/dash-video.webp" },
  { x: "42%", y: "13%", w: "21%", tag: "SIMULATOR", title: "Uji Langsung", tone: "crimson", catIdx: 1, img: "/media/fe-studio.webp" },
  { x: "69%", y: "9%", w: "21%", tag: "EDIT CEPAT", title: "Panduan Klip", tone: "dark", catIdx: 2, img: "/media/be-local-engine.webp" },
  { x: "18%", y: "34%", w: "21%", tag: "KOMISI", title: "Rp 2.030.000", tone: "light", catIdx: 3, img: "/media/dash-payouts.webp" },
  { x: "56%", y: "38%", w: "22%", tag: "IZIN OWNER", title: "Persetujuan", tone: "dark", catIdx: 4, img: "/media/dash-approvals.webp" },
  { x: "2%", y: "58%", w: "21%", tag: "MODE GELAP", title: "Dasbor Brand", tone: "charcoal", catIdx: 5, img: "/media/dash-owner-dark.webp" },
  { x: "27%", y: "64%", w: "21%", tag: "DATA AMAN", title: "Banyak Brand", tone: "light", catIdx: 6, img: "/media/dash-owner.webp" },
  { x: "51%", y: "60%", w: "21%", tag: "KREATOR", title: "Kreator Hub", tone: "crimson", catIdx: 3, img: "/media/dash-kreator.webp" },
  { x: "71%", y: "64%", w: "20%", tag: "TERUJI", title: "Aturan UMKM", tone: "dark", catIdx: 0, img: "/media/be-python-docs.webp" },
] as const;

const SHOWCASE_LAYERS = [
  {
    id: "dashboard",
    label: "Dasbor Brand",
    caption: "Tampilan utama pemilik brand untuk cek video, menyetujui revisi, dan memantau komisi bersih.",
    img: "/media/dash-owner.webp",
    video: "/media/reel-dashboard.webm",
    meta: "DASBOR OWNER · MODE TERANG",
  },
  {
    id: "dark",
    label: "Mode Gelap",
    caption: "Tampilan gelap yang teduh dan nyaman di mata saat meninjau banyak draf konten kreator.",
    img: "/media/dash-owner-dark.webp",
    video: "/media/reel-dashboard.webm",
    meta: "DASBOR OWNER · MODE GELAP",
  },
  {
    id: "engine",
    label: "Sistem Pemeriksa",
    caption: "Pemeriksa otomatis untuk klaim video, panduan edit cepat, dan validasi hitungan komisi.",
    img: "/media/be-local-engine.webp",
    video: "/media/reel-engine.webm",
    meta: "MESIN PEMERIKSA & PANDUAN EDIT",
  },
  {
    id: "frontend",
    label: "Simulator",
    caption: "Coba cek draf video dan hitung potongan retur langsung di halaman ini tanpa perlu daftar.",
    img: "/media/fe-studio.webp",
    video: "/media/reel-engine.webm",
    meta: "SIMULATOR VIDEO & KOMISI",
  },
] as const;

const BG_SWATCHES = [
  {
    id: "skincare",
    label: "Skincare BPOM",
    ruleCode: "Aturan Skincare BPOM",
    bg: "#111113",
    accent: "#ffffff",
    swatchBg: "#000000",
    caption: UMKM_RULEBOOKS[0].safeReplacement,
  },
  {
    id: "fnb",
    label: "F&B Kesehatan",
    ruleCode: "Aturan F&B Kesehatan",
    bg: "#e9e4dc",
    accent: "#1d1d1f",
    swatchBg: "#e9e4dc",
    caption: UMKM_RULEBOOKS[1].safeReplacement,
  },
  {
    id: "fashion",
    label: "Fashion Lokal",
    ruleCode: "Aturan Fashion Lokal",
    bg: "linear-gradient(135deg, #27324d 0%, #151b2c 100%)",
    accent: "#ffffff",
    swatchBg: "linear-gradient(135deg, #4b5e8f, #1e2640)",
    caption: UMKM_RULEBOOKS[2].safeReplacement,
  },
  {
    id: "anomali",
    label: "Lonjakan Retur",
    ruleCode: "Batas Aman Retur 25%",
    bg: "linear-gradient(135deg, #2373F4 0%, #1451B8 100%)",
    accent: "#ffffff",
    swatchBg: "#2373F4",
    caption: "Tingkat retur 31% melewati batas aman 25%: pencairan ditahan untuk diperiksa Owner.",
  },
] as const;

const DISTORTION_OPTIONS: readonly SwitchOption[] = [
  { id: "off", label: "Aman" },
  { id: "flare", label: "Suara" },
  { id: "prism", label: "Teks" },
  { id: "bend", label: "Retur" },
];

const NLE_WAVE_BARS = [
  28, 46, 62, 40, 55, 72, 92, 98, 84, 95, 76, 88, 64, 42, 34, 52,
  68, 48, 58, 74, 44, 38, 62, 78, 54, 42, 66, 52, 36, 48, 60, 34,
] as const;

const AGENT_TURNS = [
  {
    user: "Periksa draf @nadia.glow pakai aturan BPOM.",
    thumb: "00:04",
    tool: "Memeriksa draf video",
    detail: "00:04 · klaim putih permanen 3 hari",
    reply: "Skor 55/100: ditemukan 2 kalimat berisiko",
    toast: 'AfiliOps menandai "nadia-serum-draft-v1.mp4": 2 temuan penting',
    img: "/media/dash-video.webp",
    timecode: "00:04:12",
    clipBadge: "CEK · 00:04 BPOM",
    overlayNote: 'Tandai klip 00:03-00:06: klaim "putih permanen 3 hari"',
    playheadLeft: "31%",
    box: { left: "2.5%", top: "74.5%", width: "95%", height: "8.2%" },
    cursor: { left: "63%", top: "76%" },
  },
  {
    user: "Susun panduan revisi tanpa rekam ulang.",
    thumb: "EDIT",
    tool: "Menyusun panduan edit",
    detail: "Bisu 00:03-00:06 + Subtitle aman",
    reply: "Panduan edit siap dikirim, menunggu izin Anda",
    toast: "AfiliOps menyusun panduan edit: 2 langkah potong & teks layar",
    img: "/media/be-local-engine.webp",
    timecode: "00:11:04",
    clipBadge: "EDIT · TEKS AMAN",
    overlayNote: 'Sisip teks layar 00:10-00:14: "Hasil dapat berbeda tiap kulit"',
    playheadLeft: "68%",
    box: { left: "2.5%", top: "83.6%", width: "95%", height: "8.2%" },
    cursor: { left: "40%", top: "84.5%" },
  },
  {
    user: "Hitung ulang 201 pesanan dari laporan toko.",
    thumb: "HITUNG",
    tool: "Menghitung komisi bersih",
    detail: "152 selesai · 25 batal · 24 retur",
    reply: "Selisih bayar Rp 2.450.000 berhasil dicegah",
    toast: "AfiliOps memotong 24 pesanan retur: hemat Rp 2.450.000",
    img: "/media/dash-payouts.webp",
    timecode: "00:13:20",
    clipBadge: "KOMISI · HITUNG PASTI",
    overlayNote: "24 pesanan retur & 25 batal dipotong otomatis sebelum cair",
    playheadLeft: "82%",
    box: { left: "59.8%", top: "32.5%", width: "37.9%", height: "23.5%" },
    cursor: { left: "81%", top: "45%" },
  },
  {
    user: "Ajukan slip komisi bersih ke Owner Brand.",
    thumb: "IZIN",
    tool: "Menyiapkan persetujuan",
    detail: "Komisi bersih Rp 2.030.000 · Tunggu Owner",
    reply: "Antrean persetujuan siap ditinjau Owner",
    toast: "AfiliOps menahan pencairan Rp 2.030.000 menunggu Owner",
    img: "/media/dash-approvals.webp",
    timecode: "00:14:28",
    clipBadge: "MENUNGGU IZIN OWNER",
    overlayNote: "Slip Rp 2.030.000 menunggu konfirmasi Owner sebelum dibayar",
    playheadLeft: "91%",
    box: { left: "59.5%", top: "10.6%", width: "38.5%", height: "21%" },
    cursor: { left: "81%", top: "24.5%" },
  },
] as const;

const EXPORT_PREVIEW_BY_FORMAT: Record<string, { readonly img: string; readonly label: string }> = {
  Subtitle: { img: "/media/dash-video.webp", label: "Dasbor · Teks Layar & Subtitle Aman" },
  Panduan: { img: "/media/be-local-engine.webp", label: "Panduan Edit · Potong Tanpa Rekam Ulang" },
  Laporan: { img: "/media/dash-payouts.webp", label: "Dasbor · Rekap Slip Komisi Bersih" },
  Video: { img: "/media/fe-studio.webp", label: "Simulator · Pratinjau Video Pra-Tayang" },
};

const EXPORT_RATIOS: readonly SwitchOption[] = [
  { id: "3:4", label: "3:4" },
  { id: "4:5", label: "4:5" },
  { id: "9:16", label: "9:16" },
  { id: "1:1", label: "1:1" },
  { id: "4:3", label: "4:3" },
  { id: "16:9", label: "16:9" },
];

const EXPORT_FORMATS: readonly SwitchOption[] = [
  { id: "Subtitle", label: "Subtitle" },
  { id: "Panduan", label: "Panduan" },
  { id: "Laporan", label: "Laporan" },
  { id: "Video", label: "Video" },
];

const EXPORT_PRESETS: readonly SwitchOption[] = [
  { id: "BPOM", label: "BPOM" },
  { id: "F&B", label: "F&B" },
  { id: "Fashion", label: "Fashion" },
];

const EXPORT_SCROLL_STAGES = [
  {
    ratio: "9:16",
    format: "Panduan",
    preset: "BPOM",
    channel: "TikTok Shop & Reels",
    title: "Paket Revisi & Slip Bersih",
    metricLeft: "0 Klaim Kritis",
    metricRight: "Rp 2.030.000",
  },
  {
    ratio: "3:4",
    format: "Subtitle",
    preset: "BPOM",
    channel: "Shopee Video & IG",
    title: "Teks Layar Aman Per Detik",
    metricLeft: "2 Subtitle Ditambal",
    metricRight: "Skor 55 -> 92",
  },
  {
    ratio: "4:5",
    format: "Panduan",
    preset: "F&B",
    channel: "Instagram Feed & Ads",
    title: "Panduan Potong Tanpa Reshoot",
    metricLeft: "Audio 00:03-00:06",
    metricRight: "Siap Tayang",
  },
  {
    ratio: "1:1",
    format: "Laporan",
    preset: "F&B",
    channel: "Katalog Shopee & Tokopedia",
    title: "Rekap Slip Komisi Bersih",
    metricLeft: "24 Retur Dipotong",
    metricRight: "Hemat Rp 2,45 Jt",
  },
  {
    ratio: "4:3",
    format: "Video",
    preset: "Fashion",
    channel: "Etalase Live & Presentasi",
    title: "Pratinjau Video Pra-Tayang",
    metricLeft: "Aturan Bahan Lolos",
    metricRight: "Skor 96/100",
  },
  {
    ratio: "16:9",
    format: "Video",
    preset: "Fashion",
    channel: "YouTube & Layar Lebar",
    title: "Arsip Kampanye & Bukti Audit",
    metricLeft: "Semua Kanal Sinkron",
    metricRight: "Terkunci Aman",
  },
] as const;

const DEVICE_STAGES = [
  {
    id: "desktop" as const,
    label: "Desktop",
    badge: "DESKTOP · OWNER",
    caption: "Mulai dari desktop Owner",
    footer: "Ringkasan Brand & Persetujuan",
    img: "/media/dash-owner.webp",
    imgW: 800,
    imgH: 500,
    alt: "Tampilan nyata Dasbor Owner AfiliOps di layar desktop dan laptop",
    dark: false,
    scrollTarget: 0.866,
  },
  {
    id: "tablet" as const,
    label: "Tablet",
    badge: "TABLET · ADMIN",
    caption: "Tinjau di tablet Admin",
    footer: "Tinjau Video & Hitung Komisi",
    img: "/media/dash-owner-dark.webp",
    imgW: 800,
    imgH: 500,
    alt: "Tampilan nyata Dasbor Admin AfiliOps mode gelap di layar tablet",
    dark: true,
    scrollTarget: 0.884,
  },
  {
    id: "phone" as const,
    label: "Ponsel",
    badge: "PONSEL · KREATOR",
    caption: "Unggah draf dari ponsel Kreator",
    footer: "Setujui Revisi & Pencairan",
    img: "/media/dash-mobile.webp",
    imgW: 320,
    imgH: 656,
    alt: "Tampilan nyata Dasbor Kreator AfiliOps di layar ponsel",
    dark: false,
    scrollTarget: 0.902,
  },
] as const;

function checkScriptLocally(text: string): {
  readonly risky: boolean;
  readonly ruleCode: string;
  readonly reply: string;
} {
  const lower = text.toLowerCase();
  if (/(putih permanen|instan|3 hari|semua masalah kulit|tanpa efek samping)/.test(lower)) {
    return {
      risky: true,
      ruleCode: "Klaim Skincare Berisiko",
      reply: `Klaim terlalu berlebihan. Ganti ke: "${UMKM_RULEBOOKS[0].safeReplacement}"`,
    };
  }
  if (/(sembuh|diabetes|kanker|obat|mengobati)/.test(lower)) {
    return {
      risky: true,
      ruleCode: "Klaim Medis F&B",
      reply: `Hindari klaim menyembuhkan penyakit. Ganti ke: "${UMKM_RULEBOOKS[1].safeReplacement}"`,
    };
  }
  if (/(anti sobek|tahan api|selamanya|100% asli tanpa bukti)/.test(lower)) {
    return {
      risky: true,
      ruleCode: "Klaim Bahan Berlebihan",
      reply: `Hindari klaim daya tahan mutlak. Ganti ke: "${UMKM_RULEBOOKS[2].safeReplacement}"`,
    };
  }
  return {
    risky: false,
    ruleCode: "Naskah Aman",
    reply: "Naskah aman dari klaim berisiko dasar. Siap lanjut ke proses unggah draf video.",
  };
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function sceneOpacity(p: number, start: number, peakIn: number, peakOut: number, end: number) {
  if (p <= start || p >= end) return 0;
  if (p < peakIn) return clamp01((p - start) / Math.max(0.0001, peakIn - start));
  if (p > peakOut) return clamp01((end - p) / Math.max(0.0001, end - peakOut));
  return 1;
}

export function PremotioStoryCinema() {
  const storyRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const chatBodyRef = useRef<HTMLDivElement | null>(null);

  // Direct DOM refs for 60fps scroll choreography with ZERO React re-renders per frame
  const heroSecRef = useRef<HTMLElement | null>(null);
  const librarySecRef = useRef<HTMLElement | null>(null);
  const libraryWallRef = useRef<HTMLDivElement | null>(null);
  const libraryMosaicRef = useRef<HTMLDivElement | null>(null);
  const libLine0Ref = useRef<HTMLSpanElement | null>(null);
  const libLine1Ref = useRef<HTMLSpanElement | null>(null);
  const libLine2Ref = useRef<HTMLSpanElement | null>(null);
  const catSecRef = useRef<HTMLElement | null>(null);
  const catCardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const shortcutSecRef = useRef<HTMLElement | null>(null);
  const shortcutRideRef = useRef<HTMLDivElement | null>(null);
  const customSecRef = useRef<HTMLElement | null>(null);
  const distSecRef = useRef<HTMLElement | null>(null);
  const agentsSecRef = useRef<HTMLElement | null>(null);
  const agentsWordsRef = useRef<HTMLDivElement | null>(null);
  const agentsChatRef = useRef<HTMLDivElement | null>(null);
  const agentsRightRef = useRef<HTMLDivElement | null>(null);
  const devicesSecRef = useRef<HTMLElement | null>(null);
  const devicesPhoneRef = useRef<HTMLDivElement | null>(null);
  const exportSecRef = useRef<HTMLElement | null>(null);

  // Discrete milestone states ONLY (fire ~18 times across entire 24,000px scroll vs ~700 before!)
  const [heroEntered, setHeroEntered] = useState(false);
  const [scrollCatIdx, setScrollCatIdx] = useState(0);
  const [manualCategoryIdx, setManualCategoryIdx] = useState<number | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [customShowMore, setCustomShowMore] = useState(false);
  const [agentsChatVisible, setAgentsChatVisible] = useState(false);
  const [activeAgentTurn, setActiveAgentTurn] = useState(0);
  const [activeDeviceIdx, setActiveDeviceIdx] = useState(0);

  const [activeSwatchIdx, setActiveSwatchIdx] = useState(0);
  const [activeLayerIdx, setActiveLayerIdx] = useState(0);
  const [isStageVideoPlaying, setIsStageVideoPlaying] = useState(false);
  const stageVideoRef = useRef<HTMLVideoElement | null>(null);
  const [distortionMode, setDistortionMode] = useState("flare");
  const [distortionAmount, setDistortionAmount] = useState(145);
  const [exportRatio, setExportRatio] = useState("9:16");
  const [exportFormat, setExportFormat] = useState("Panduan");
  const [exportPreset, setExportPreset] = useState("BPOM");
  const manualExportLockRef = useRef(false);

  const [customInput, setCustomInput] = useState("");
  const [customReply, setCustomReply] = useState<{
    prompt: string;
    ruleCode: string;
    reply: string;
    risky: boolean;
  } | null>(null);

  const activeCatIdx = manualCategoryIdx !== null ? manualCategoryIdx : scrollCatIdx;
  const activeCatIdxRef = useRef(activeCatIdx);
  const lastCatLocalRef = useRef(0);

  const canvasStateRef = useRef<CanvasSceneState>({
    progress: 0,
    distortionMode: "flare",
    distortionAmount: 145,
    activeCategoryIdx: 0,
    activeSwatchIdx: 0,
  });

  useEffect(() => {
    const id = window.setTimeout(() => setHeroEntered(true), 80);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    activeCatIdxRef.current = activeCatIdx;
  }, [activeCatIdx]);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const storyEl = storyRef.current;
    let scrollable = storyEl ? Math.max(1, storyEl.offsetHeight - window.innerHeight) : 1;
    let storyTop = storyEl ? storyEl.offsetTop : 0;

    const syncStoryMetrics = () => {
      const el = storyRef.current;
      if (!el) return;
      scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      storyTop = el.offsetTop;
    };

    const ro = storyEl ? new ResizeObserver(syncStoryMetrics) : null;
    if (ro && storyEl) ro.observe(storyEl);

    // Pre-collect Library stretched character spans once (zero DOM queries during scroll)
    const libLines = [
      { el: libLine0Ref.current, offset: 0 },
      { el: libLine1Ref.current, offset: 0.02 },
      { el: libLine2Ref.current, offset: 0.04 },
    ];
    const libSpans = libLines.map((line) => ({
      offset: line.offset,
      chars: line.el ? Array.from(line.el.querySelectorAll<HTMLSpanElement>(".reveal-char")) : [],
    }));

    const applySceneVisibility = (el: HTMLElement | null, op: number) => {
      if (!el) return false;
      const on = op > 0.01;
      el.classList.toggle("is-on", on);
      el.style.opacity = on ? op.toFixed(3) : "0";
      return on;
    };

    let current = 0;
    let target = 0;
    let raf = 0;
    let lastSurface = "light";
    let lastBg = "#f5f5f7";
    let wasCanvasActive = true;
    let lastScrollCat = 0;
    let lastStep = 0;
    let lastShowMore = false;
    let lastChatVis = false;
    let lastAgentTurn = 0;
    let lastDeviceIdx = 0;
    let lastExportStageIdx = -1;
    let libCharsSettled = false;

    const readTarget = () => clamp01((window.scrollY - storyTop) / scrollable);

    const tick = () => {
      target = readTarget();
      if (prefersReduced) {
        current = target;
      } else {
        current += (target - current) * 0.16;
        if (Math.abs(target - current) < 0.0004) current = target;
      }

      canvasStateRef.current.progress = current;
      const canvasNowActive =
        current < 0.092 ||
        (current >= 0.388 && current <= 0.468) ||
        (current >= 0.612 && current <= 0.698) ||
        (current >= 0.846 && current <= 0.92);
      if (canvasNowActive || wasCanvasActive) {
        window.dispatchEvent(new Event("afiliops:canvas-wake"));
      }
      wasCanvasActive = canvasNowActive;

      // Scene 1: Hero (strict non-overlapping window: 0.000 -> 0.092)
      const heroOp = current < 0.072 ? 1 : clamp01((0.092 - current) / 0.02);
      if (applySceneVisibility(heroSecRef.current, heroOp) && heroSecRef.current) {
        heroSecRef.current.style.transform = `translate3d(0, ${(-current * 180).toFixed(1)}px, 0)`;
      }

      // Scene 2: Library (strict non-overlapping window: 0.096 -> 0.214)
      const libraryOp = sceneOpacity(current, 0.096, 0.118, 0.198, 0.214);
      if (applySceneVisibility(librarySecRef.current, libraryOp)) {
        const libraryLocal = clamp01((current - 0.096) / 0.118);
        if (libraryWallRef.current) {
          libraryWallRef.current.style.opacity = clamp01(
            1 - Math.max(0, libraryLocal - 0.65) * 1.6
          ).toFixed(3);
        }
        if (libraryMosaicRef.current) {
          libraryMosaicRef.current.style.setProperty(
            "--wall-shift",
            `${(-libraryLocal * 220).toFixed(1)}px`
          );
        }
        if (libraryLocal < 0.24 || !libCharsSettled) {
          libCharsSettled = libraryLocal >= 0.24;
          for (let l = 0; l < libSpans.length; l++) {
            const { offset, chars } = libSpans[l];
            const revealFactor = clamp01((libraryLocal - offset) * 8.5);
            const len = chars.length;
            for (let idx = 0; idx < len; idx++) {
              const charT = clamp01((revealFactor * (len + 6) - idx) / 6);
              const sy = 1 + (1 - charT) * 0.35;
              const ty = (1 - charT) * 35;
              const sp = chars[idx];
              sp.style.opacity = (0.15 + charT * 0.85).toFixed(3);
              sp.style.transform = `translate3d(0, ${ty.toFixed(1)}%, 0) scale(1, ${sy.toFixed(3)})`;
            }
          }
        }
      }

      // Scene 3: Categories (strict non-overlapping window: 0.218 -> 0.384)
      const catOp = sceneOpacity(current, 0.218, 0.236, 0.368, 0.384);
      if (applySceneVisibility(catSecRef.current, catOp)) {
        const catLocal = clamp01((current - 0.222) / 0.158);
        lastCatLocalRef.current = catLocal;
        const nextCat = Math.min(
          MODULE_CATEGORIES.length - 1,
          Math.floor(catLocal * MODULE_CATEGORIES.length)
        );
        if (nextCat !== lastScrollCat) {
          lastScrollCat = nextCat;
          setScrollCatIdx(nextCat);
        }
        for (let i = 0; i < CONSTELLATION_CARDS.length; i++) {
          const node = catCardRefs.current[i];
          if (!node) continue;
          const drift = (catLocal - 0.5) * (i % 2 === 0 ? -24 : 24);
          node.style.setProperty("--cat-drift", `${drift.toFixed(1)}px`);
        }
      }

      // Scene 4: Shortcut (strict non-overlapping window: 0.388 -> 0.468)
      const shortcutOp = sceneOpacity(current, 0.388, 0.404, 0.452, 0.468);
      if (applySceneVisibility(shortcutSecRef.current, shortcutOp) && shortcutRideRef.current) {
        if (window.innerWidth <= 768) {
          shortcutRideRef.current.style.transform = "none";
        } else {
          const shortcutLocal = clamp01((current - 0.388) / 0.08);
          shortcutRideRef.current.style.transform = `translate3d(${((0.5 - shortcutLocal) * 115).toFixed(2)}vw, 0, 0)`;
        }
      }

      // Scene 5: Customization (strict non-overlapping window: 0.472 -> 0.608)
      const customOp = sceneOpacity(current, 0.472, 0.49, 0.592, 0.608);
      if (applySceneVisibility(customSecRef.current, customOp)) {
        const customLocal = clamp01((current - 0.472) / 0.136);
        const nextStep = Math.min(3, Math.floor(customLocal * 5));
        if (nextStep !== lastStep) {
          lastStep = nextStep;
          setActiveStepIdx(nextStep);
        }
        const nextMore = customLocal >= 0.8;
        if (nextMore !== lastShowMore) {
          lastShowMore = nextMore;
          setCustomShowMore(nextMore);
        }
      }

      // Scene 6: Distortion + dynamic gray stage backdrop (strict window: 0.612 -> 0.698)
      const distOp = sceneOpacity(current, 0.612, 0.628, 0.682, 0.698);
      applySceneVisibility(distSecRef.current, distOp);
      const nextBg =
        distOp > 0.05
          ? `rgb(${Math.round(245 - distOp * 155)}, ${Math.round(245 - distOp * 155)}, ${Math.round(247 - distOp * 152)})`
          : "#f5f5f7";
      if (stageRef.current && nextBg !== lastBg) {
        lastBg = nextBg;
        stageRef.current.style.backgroundColor = nextBg;
      }

      // Scene 7: Agents (strict non-overlapping window: 0.702 -> 0.842)
      const agentsOp = sceneOpacity(current, 0.702, 0.72, 0.826, 0.842);
      if (applySceneVisibility(agentsSecRef.current, agentsOp)) {
        const agentsLocal = clamp01((current - 0.702) / 0.14);
        const agentsOpen = clamp01((agentsLocal - 0.16) / 0.2);
        const openStr = agentsOpen.toFixed(3);
        if (agentsWordsRef.current) {
          agentsWordsRef.current.style.opacity = clamp01(1 - agentsOpen * 3.1).toFixed(3);
          agentsWordsRef.current.style.transform = `translate3d(0, ${(-agentsOpen * 7).toFixed(2)}rem, 0)`;
          agentsWordsRef.current.style.pointerEvents = agentsOpen > 0.32 ? "none" : "auto";
        }
        if (agentsChatRef.current) {
          agentsChatRef.current.style.top = `calc(var(--chat-top) + (var(--chat-top-late) - var(--chat-top)) * ${openStr})`;
          agentsChatRef.current.style.height = `calc(var(--chat-height) + (var(--chat-height-late) - var(--chat-height)) * ${openStr})`;
        }
        if (agentsRightRef.current) {
          agentsRightRef.current.style.opacity = openStr;
          agentsRightRef.current.style.transform = `translate3d(0, ${((1 - agentsOpen) * 2.5).toFixed(2)}rem, 0)`;
        }
        const nextChatVis = agentsOpen > 0.25;
        if (nextChatVis !== lastChatVis) {
          lastChatVis = nextChatVis;
          setAgentsChatVisible(nextChatVis);
        }
        const nextTurn = Math.min(
          AGENT_TURNS.length - 1,
          Math.floor(clamp01((agentsLocal - 0.26) / 0.68) * AGENT_TURNS.length)
        );
        if (nextTurn !== lastAgentTurn) {
          lastAgentTurn = nextTurn;
          setActiveAgentTurn(nextTurn);
        }
      }

      // Scene 8: Devices (strict non-overlapping window: 0.846 -> 0.920)
      const devicesOp = sceneOpacity(current, 0.846, 0.86, 0.906, 0.92);
      if (applySceneVisibility(devicesSecRef.current, devicesOp)) {
        const devicesLocal = clamp01((current - 0.852) / 0.06);
        const nextDeviceIdx = devicesLocal < 0.34 ? 0 : devicesLocal < 0.67 ? 1 : 2;
        if (nextDeviceIdx !== lastDeviceIdx) {
          lastDeviceIdx = nextDeviceIdx;
          setActiveDeviceIdx(nextDeviceIdx);
        }
        if (devicesPhoneRef.current) {
          const tiltY = (devicesLocal - 0.5) * 12;
          const tiltX = (0.5 - devicesLocal) * 5;
          devicesPhoneRef.current.style.setProperty("--device-tilt-y", `${tiltY.toFixed(2)}deg`);
          devicesPhoneRef.current.style.setProperty("--device-tilt-x", `${tiltX.toFixed(2)}deg`);
        }
      }

      // Scene 9: Export (strict non-overlapping window: 0.924 -> 1.05)
      const exportOp = sceneOpacity(current, 0.924, 0.94, 0.995, 1.05);
      if (applySceneVisibility(exportSecRef.current, exportOp)) {
        const exportLocal = clamp01((current - 0.93) / 0.064);
        const nextExportIdx = Math.min(
          EXPORT_SCROLL_STAGES.length - 1,
          Math.floor(exportLocal * EXPORT_SCROLL_STAGES.length)
        );
        if (nextExportIdx !== lastExportStageIdx) {
          const crossedBoundary = lastExportStageIdx !== -1;
          lastExportStageIdx = nextExportIdx;
          if (crossedBoundary) {
            manualExportLockRef.current = false;
          }
          if (!manualExportLockRef.current) {
            const stage = EXPORT_SCROLL_STAGES[nextExportIdx];
            if (stage) {
              setExportRatio(stage.ratio);
              setExportFormat(stage.format);
              setExportPreset(stage.preset);
            }
          }
        }
      } else if (lastExportStageIdx !== -1) {
        lastExportStageIdx = -1;
        manualExportLockRef.current = false;
      }

      const isGray = current >= 0.612 && current <= 0.698;
      const nextSurface = isGray ? "gray" : "light";
      if (stageRef.current && nextSurface !== lastSurface) {
        lastSurface = nextSurface;
        stageRef.current.dataset.surface = nextSurface;
        window.dispatchEvent(new Event("afiliops:stage-surface"));
      }

      if (Math.abs(target - current) > 0.0004) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const onResize = () => {
      syncStoryMetrics();
      onScroll();
    };

    tick();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    canvasStateRef.current.distortionMode = distortionMode;
    canvasStateRef.current.distortionAmount = distortionAmount;
    canvasStateRef.current.activeCategoryIdx = activeCatIdx;
    canvasStateRef.current.activeSwatchIdx = activeSwatchIdx;
  }, [distortionMode, distortionAmount, activeCatIdx, activeSwatchIdx]);

  useEffect(() => {
    if (chatBodyRef.current) {
      chatBodyRef.current.scrollTop = chatBodyRef.current.scrollHeight;
    }
  }, [activeAgentTurn, customReply, agentsChatVisible]);

  const activeSwatch = BG_SWATCHES[activeSwatchIdx] ?? BG_SWATCHES[0];
  const activeLayer = SHOWCASE_LAYERS[activeLayerIdx] ?? SHOWCASE_LAYERS[0];
  const activeExportMedia = EXPORT_PREVIEW_BY_FORMAT[exportFormat] ?? EXPORT_PREVIEW_BY_FORMAT.Panduan;
  const activeExportStage =
    EXPORT_SCROLL_STAGES.find((stage) => stage.ratio === exportRatio) ?? EXPORT_SCROLL_STAGES[0];
  const exportShapeGroup =
    exportRatio === "1:1" ? "square" : exportRatio === "4:3" || exportRatio === "16:9" ? "wide" : "portrait";

  const handleManualExportRatio = (next: string) => {
    manualExportLockRef.current = true;
    setExportRatio(next);
  };

  const handleManualExportFormat = (next: string) => {
    manualExportLockRef.current = true;
    setExportFormat(next);
  };

  const handleManualExportPreset = (next: string) => {
    manualExportLockRef.current = true;
    setExportPreset(next);
  };
  const activeCategory = MODULE_CATEGORIES[activeCatIdx] ?? MODULE_CATEGORIES[0];
  const currentAgentTurn = AGENT_TURNS[activeAgentTurn] ?? AGENT_TURNS[0];
  const activeDevice = DEVICE_STAGES[activeDeviceIdx] ?? DEVICE_STAGES[0];

  const jumpToDeviceStage = (idx: number) => {
    const stage = DEVICE_STAGES[idx];
    const story = storyRef.current;
    if (!stage || !story) return;
    setActiveDeviceIdx(idx);
    const top = story.offsetTop;
    const scrollable = Math.max(1, story.offsetHeight - window.innerHeight);
    window.scrollTo({ top: top + scrollable * stage.scrollTarget, behavior: "smooth" });
  };

  const toggleStageVideo = () => {
    setIsStageVideoPlaying((playing) => {
      const next = !playing;
      window.requestAnimationFrame(() => {
        const el = stageVideoRef.current;
        if (!el) return;
        if (next) {
          void el.play().catch(() => {});
        } else {
          el.pause();
        }
      });
      return next;
    });
  };

  const exportCardBox = useMemo(() => {
    switch (exportRatio) {
      case "16:9":
        return { width: "26.5rem", height: "15.6rem" };
      case "4:3":
        return { width: "22.5rem", height: "17.2rem" };
      case "1:1":
        return { width: "20rem", height: "20rem" };
      case "4:5":
        return { width: "18rem", height: "22rem" };
      case "3:4":
        return { width: "17.2rem", height: "22.8rem" };
      default:
        return { width: "14.5rem", height: "25.5rem" };
    }
  }, [exportRatio]);

  const handleAmountPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = clamp01((e.clientX - rect.left) / Math.max(1, rect.width));
    setDistortionAmount(Math.round(ratio * 300));
  };

  const handleCustomScriptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customInput.trim();
    if (!trimmed) return;
    const res = checkScriptLocally(trimmed);
    setCustomReply({ prompt: trimmed, ...res });
    setCustomInput("");
  };

  const jumpToCategory = (idx: number) => {
    setManualCategoryIdx(idx);
    window.setTimeout(() => setManualCategoryIdx(null), 700);
    const story = storyRef.current;
    if (!story) return;
    const scrollable = Math.max(1, story.offsetHeight - window.innerHeight);
    const targetP = 0.238 + (idx / MODULE_CATEGORIES.length) * 0.132;
    window.scrollTo({ top: story.offsetTop + scrollable * targetP, behavior: "smooth" });
  };

  const jumpToStep = (idx: number) => {
    const story = storyRef.current;
    if (!story) return;
    const scrollable = Math.max(1, story.offsetHeight - window.innerHeight);
    const targets = [0.492, 0.51, 0.538, 0.564] as const;
    const targetP = targets[idx] ?? 0.492;
    window.scrollTo({ top: story.offsetTop + scrollable * targetP, behavior: "smooth" });
  };

  const renderLibraryChars = (text: string) =>
    Array.from(text).map((ch, idx) => (
      <span key={`${text}-${idx}`} className="reveal-char">
        {ch === " " ? "\u00A0" : ch}
      </span>
    ));

  const renderStretchedText = (text: string, revealFactor: number, baseDelay = 0) => {
    const chars = Array.from(text);
    return chars.map((ch, idx) => {
      const charT = clamp01((revealFactor * (chars.length + 6) - idx - baseDelay) / 6);
      const sy = 1 + (1 - charT) * 0.35;
      const ty = (1 - charT) * 35;
      return (
        <span
          key={`${text}-${idx}`}
          className="reveal-char"
          style={{
            opacity: heroEntered ? 0.15 + charT * 0.85 : 0.01,
            transform: heroEntered
              ? `translate3d(0, ${ty.toFixed(1)}%, 0) scale(1, ${sy.toFixed(3)})`
              : "translate3d(0, 40%, 0) scale(1, 1.35)",
            transition: "opacity 0.4s ease, transform 0.55s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          {ch === " " ? "\u00A0" : ch}
        </span>
      );
    });
  };

  return (
    <div ref={storyRef} className="story">
      <div className="story__room">
        <div
          ref={stageRef}
          className="story__stage"
          data-surface="light"
          style={{ backgroundColor: "#f5f5f7" }}
        >
          <StoryCanvasEngine stateRef={canvasStateRef} />

          {/* SCENE 1: HERO */}
          <section
            ref={heroSecRef}
            className="story-scene-layer hero is-on"
            aria-label="Pembuka AfiliOps"
          >
            <div className="container hero__container">
              <h1 className="hero__title">
                <span className="hero__title-group-1">
                  <span style={{ display: "block", whiteSpace: "nowrap" }}>
                    {renderStretchedText("Konten", heroEntered ? 1.5 : 0, 0)}
                  </span>
                  <span style={{ display: "block", whiteSpace: "nowrap" }}>
                    {renderStretchedText("sudah siap", heroEntered ? 1.5 : 0, 0)}
                  </span>
                </span>

                <span className="hero__title-group-2">
                  <span style={{ display: "block", whiteSpace: "nowrap" }}>
                    {renderStretchedText("Sekarang", heroEntered ? 1.5 : 0, 0)}
                  </span>
                  <span style={{ display: "block", whiteSpace: "nowrap" }}>
                    <span>buat (</span>
                    <span className="hero__marquee">
                      <span className="hero__marquee-size" data-word="patuh" aria-hidden="true" />
                      <span className="hero__marquee-track">
                        <span className="hero__marquee-word">aman</span>
                        <span className="hero__marquee-word">patuh</span>
                        <span className="hero__marquee-word">teruji</span>
                        <span className="hero__marquee-word" aria-hidden="true">aman</span>
                      </span>
                    </span>
                    <span>)</span>
                  </span>
                </span>
              </h1>

              <div className="hero__texts">
                <p className="hero__text-1">
                  AfiliOps memeriksa draf video kreator dan menghitung komisi afiliasi tanpa selisih
                  sedikit pun.
                </p>
                <p className="hero__text-2">
                  Unggah draf video atau laporan penjualan. Pilih aturan brand. Setujui sendiri setiap keputusan.
                </p>
                <p className="hero__text-3">Uji simulator tanpa akun</p>
              </div>
            </div>
          </section>

          {/* SCENE 2: LIBRARY */}
          <section
            ref={librarySecRef}
            id="library"
            className="story-scene-layer library"
            aria-label="Preset Aturan Brand"
          >
            <div className="library__frame">
              <div
                ref={libraryWallRef}
                className="library__wall"
                aria-hidden="true"
              >
                <div
                  ref={libraryMosaicRef}
                  className="library__mosaic"
                >
                  {LIBRARY_POSTERS.map((card, i) => (
                    <div
                      key={`${card.tag}-${i}`}
                      className={`library__poster library__poster--${card.tone}`}
                    >
                      <span className="library__poster-tag">{card.tag}</span>
                      <div className="library__poster-shot">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={card.img}
                          alt=""
                          width={320}
                          height={200}
                          loading="eager"
                          decoding="async"
                          fetchPriority="low"
                          className="library__poster-media"
                        />
                      </div>
                      <div>
                        <div className="library__poster-title">{card.title}</div>
                        <div className="library__poster-meta">{card.meta}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="container">
                <div className="grid">
                  <div className="library__text">
                    <div className="library__heading">
                      <h2 className="library__title">
                        <span ref={libLine0Ref} style={{ display: "block" }}>
                          {renderLibraryChars("Mulai dari")}
                        </span>
                        <span ref={libLine1Ref} style={{ display: "block" }}>
                          {renderLibraryChars("aturan")}
                        </span>
                        <span ref={libLine2Ref} style={{ display: "block" }}>
                          {renderLibraryChars("yang pasti")}
                        </span>
                      </h2>

                      <div className="library__copy">
                        <p className="library__copy-1">
                          Preset aturan brand siap pakai untuk UMKM Indonesia, dari skincare sampai
                          fashion.
                        </p>
                        <p className="library__copy-2">
                          Pilih preset. Unggah draf video. Hindari klaim berisiko sebelum tayang.
                        </p>
                      </div>
                    </div>

                    <div className="library__action">
                      <ElasticButton
                        label="Jelajahi simulator"
                        href="/simulator"
                        variant="primary"
                        size="m"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* SCENE 3: CATEGORIES */}
          <section
            ref={catSecRef}
            className="story-scene-layer categories"
            aria-label="Kategori Modul AfiliOps"
          >
            <div className="container categories__body">
              <div className="categories__list">
                <LocalTickRuler
                  progress={activeCatIdx / Math.max(1, MODULE_CATEGORIES.length - 1)}
                  tickCount={48}
                />

                <div className="categories__rows">
                  <span
                    className="categories__arrow"
                    aria-hidden="true"
                    style={{
                      transform: `translateY(calc(${activeCatIdx} * 1.02em))`,
                    }}
                  >
                    &rarr;
                  </span>

                  <ul className="categories__items" role="list">
                    {MODULE_CATEGORIES.map((item, idx) => {
                      const dist = Math.abs(idx - activeCatIdx);
                      const itemOpacity =
                        dist === 0 ? 1 : dist === 1 ? 0.52 : dist === 2 ? 0.36 : 0.26;
                      return (
                        <li key={item.id} className="categories__item">
                          <button
                            type="button"
                            className="categories__pick"
                            aria-current={idx === activeCatIdx ? "true" : undefined}
                            style={{
                              opacity: itemOpacity,
                              transform: idx === activeCatIdx ? "translateX(1.18em)" : "translateX(0)",
                            }}
                            onClick={() => jumpToCategory(idx)}
                          >
                            {item.label}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>

              <div className="categories__mobile-card">
                <div className="categories__mobile-shot">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeCategory.img}
                    alt={activeCategory.label}
                    width={480}
                    height={300}
                    loading="eager"
                    decoding="async"
                    className="stage-media-el"
                  />
                </div>
                <div className="categories__mobile-body">
                  <strong>{activeCategory.label}</strong>
                  <p>{activeCategory.desc}</p>
                </div>
              </div>

              <div className="categories__cards" aria-hidden="true">
                <div className="categories__constellation">
                  {CONSTELLATION_CARDS.map((card, i) => {
                    const isHot = card.catIdx === activeCatIdx;
                    return (
                      <div
                        key={card.title}
                        ref={(el) => {
                          catCardRefs.current[i] = el;
                        }}
                        className={`categories__card library__poster--${card.tone} ${isHot ? "is-highlighted" : ""}`}
                        style={{
                          left: card.x,
                          top: card.y,
                          width: card.w,
                        }}
                      >
                        <span className="library__poster-tag">{card.tag}</span>
                        <div className="library__poster-shot library__poster-shot--sm">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={card.img}
                            alt=""
                            width={320}
                            height={200}
                            loading="eager"
                            decoding="async"
                            fetchPriority="low"
                            className="library__poster-media"
                          />
                        </div>
                        <div className="library__poster-title" style={{ fontSize: "1.02rem" }}>
                          {card.title}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* SCENE 4: SHORTCUT */}
          <section
            ref={shortcutSecRef}
            className="story-scene-layer shortcut"
            aria-label="Jalur Cepat Operasional"
          >
            <div ref={shortcutRideRef} className="shortcut__ride">
              <h2 className="shortcut__title">
                Ambil jalur cepat. Hentikan (selisih) komisi
              </h2>
            </div>
          </section>

          {/* SCENE 5: CUSTOMIZATION */}
          <section
            ref={customSecRef}
            id="how-it-works"
            className="story-scene-layer customization"
            aria-label="Cara Kerja AfiliOps"
          >
            <div
              className="customization__panel-stage"
              style={{ background: activeSwatch.bg }}
            >
              <div
                className="customization__preview-screen"
                style={{ color: activeSwatch.accent }}
              >
                <div className="stage-media-bar">
                  <div className="stage-media-pills" role="group" aria-label="Pilih tampilan lapisan AfiliOps">
                    {SHOWCASE_LAYERS.map((layer, lIdx) => (
                      <button
                        key={layer.id}
                        type="button"
                        className={`stage-media-pill ${lIdx === activeLayerIdx ? "is-active" : ""}`}
                        aria-pressed={lIdx === activeLayerIdx}
                        onClick={() => {
                          setActiveLayerIdx(lIdx);
                          setIsStageVideoPlaying(false);
                        }}
                      >
                        {layer.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="stage-media-play"
                    onClick={toggleStageVideo}
                    aria-pressed={isStageVideoPlaying}
                  >
                    {isStageVideoPlaying ? "Jeda Video" : "Putar Video"}
                  </button>
                </div>

                <div className="stage-media-frame">
                  {isStageVideoPlaying ? (
                    <video
                      ref={stageVideoRef}
                      key={activeLayer.video}
                      src={activeLayer.video}
                      poster={activeLayer.img}
                      width={640}
                      height={400}
                      preload="auto"
                      muted
                      playsInline
                      loop
                      autoPlay
                      className="stage-media-el"
                    />
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={activeLayer.img}
                      alt={`Tangkapan layar nyata ${activeLayer.label} AfiliOps`}
                      width={960}
                      height={600}
                      loading="eager"
                      decoding="async"
                      className="stage-media-el"
                    />
                  )}
                </div>

                <div className="stage-media-caption-row">
                  <span className="stage-media-badge mono">{activeLayer.meta}</span>
                  <span className="mono" style={{ fontSize: "0.7rem", opacity: 0.78, whiteSpace: "nowrap" }}>
                    TAHAP 0{activeStepIdx + 1} / 04
                  </span>
                </div>

                <div className="customization__preview-meta">
                  <div className="customization__preview-heading">
                    {WORKFLOW_STEPS[activeStepIdx]?.title}
                  </div>
                  <p className="customization__preview-caption">
                    {activeLayer.caption}
                  </p>
                </div>
              </div>

              <div className="customization__timeline-bar">
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.74rem", color: "#6e6e73" }}>
                  <span className="mono">nadia-serum-draft-v1.mp4 · 15.00s</span>
                  <span className="mono">{activeSwatch.label}</span>
                </div>
                <div className="customization__track-row">
                  <div
                    className="customization__clip-pill"
                    style={{
                      left: `${4 + activeStepIdx * 2}%`,
                      width: "40%",
                    }}
                  >
                    <span className="customization__clip-badge">Suara 00:03-00:06</span>
                    <span className="mono">Bisu</span>
                  </div>
                  <div
                    className="customization__clip-pill"
                    style={{
                      left: "52%",
                      width: "42%",
                      background: "#3a3a3f",
                    }}
                  >
                    <span className="customization__clip-badge">Teks 00:10-00:13</span>
                    <span className="mono">Aman</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="customization__aside">
              <div
                className="customization__steps"
                aria-hidden={customShowMore}
                style={{
                  opacity: customShowMore ? 0 : 1,
                  visibility: customShowMore ? "hidden" : "visible",
                  pointerEvents: customShowMore ? "none" : "auto",
                }}
              >
                <LocalTickRuler progress={activeStepIdx / 3} tickCount={44} />

                <div className="customization__steps-inner">
                  <div
                    className="customization__step-pills"
                    role="tablist"
                    aria-label="Pilih langkah cara kerja"
                  >
                    {WORKFLOW_STEPS.map((step, idx) => (
                      <button
                        key={`pill-${step.code}`}
                        type="button"
                        role="tab"
                        aria-selected={idx === activeStepIdx}
                        className={`customization__step-pill ${idx === activeStepIdx ? "is-active" : ""}`}
                        onClick={() => jumpToStep(idx)}
                      >
                        {step.code}
                      </button>
                    ))}
                  </div>

                  <div className="customization__view">
                    <ol
                      className="customization__list"
                      style={{
                        transform: `translate3d(0, ${(-activeStepIdx * 11.2).toFixed(2)}rem, 0)`,
                      }}
                    >
                      {WORKFLOW_STEPS.map((step, idx) => {
                        const isCurrent = idx === activeStepIdx;
                        return (
                          <li
                            key={step.code}
                            className={`customization__step ${isCurrent ? "is-active" : ""}`}
                            style={{ opacity: isCurrent ? 1 : 0.42 }}
                          >
                            <button
                              type="button"
                              className="customization__pick"
                              onClick={() => jumpToStep(idx)}
                            >
                              <span className="customization__number">{step.code}</span>
                              <span className="customization__copy">
                                <span className="customization__name">{step.title}</span>
                                <span className="customization__text">{step.description}</span>
                              </span>
                            </button>

                            {idx === 2 ? (
                              <div className="customization__colours" role="group" aria-label="Pilih preset aturan UMKM">
                                <span
                                  className="customization__ring"
                                  aria-hidden="true"
                                  style={{
                                    transform: `translateX(calc(${activeSwatchIdx} * (var(--swatch) + var(--swatch-gap))))`,
                                  }}
                                />
                                {BG_SWATCHES.map((sw, sIdx) => (
                                  <button
                                    key={sw.id}
                                    type="button"
                                    className="customization__swatch"
                                    aria-label={`Preset ${sw.label}`}
                                    aria-pressed={sIdx === activeSwatchIdx}
                                    style={{ background: sw.swatchBg }}
                                    onClick={() => setActiveSwatchIdx(sIdx)}
                                  />
                                ))}
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                </div>
              </div>

              <div
                className="customization__more"
                aria-hidden={!customShowMore}
                style={{
                  opacity: customShowMore ? 1 : 0,
                  transform: `translate3d(0, ${customShowMore ? "0" : "1.8rem"}, 0)`,
                }}
              >
                <span>Mulai dari draf kreator</span>
                <span className="customization__line--in">lalu kunci jadi</span>
                <span className="customization__line--end">sepenuhnya (aman)</span>
              </div>
            </div>
          </section>

          {/* SCENE 6: DISTORTION */}
          <section
            ref={distSecRef}
            className="story-scene-layer distortion"
            aria-label="Inspeksi Optik Setiap Detik"
          >
            <h2 className="distortion__title">
              <span style={{ display: "block" }}>Periksa</span>
              <span style={{ display: "block" }}>setiap detik</span>
            </h2>

            <div className="distortion__controls">
              <ClippedSwitch
                options={DISTORTION_OPTIONS}
                value={distortionMode}
                onChange={(mode) => {
                  setDistortionMode(mode);
                  if (mode === "off") setDistortionAmount(0);
                  else if (distortionAmount === 0) setDistortionAmount(160);
                }}
                ariaLabel="Mode inspeksi visual dan audio"
                large
              />

              <div
                className="distortion__amount"
                role="slider"
                tabIndex={0}
                aria-label="Sensitivitas inspeksi"
                aria-valuemin={0}
                aria-valuemax={300}
                aria-valuenow={distortionAmount}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handleAmountPointer(e);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1) handleAmountPointer(e);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") setDistortionAmount((v) => Math.min(300, v + 15));
                  if (e.key === "ArrowLeft") setDistortionAmount((v) => Math.max(0, v - 15));
                }}
              >
                <span
                  className="distortion__fill"
                  style={{ width: `calc((100% - 0.875rem) * ${distortionAmount / 300})` }}
                />
                <span className="distortion__label">Intensitas</span>
                <span className="distortion__value">{distortionAmount}%</span>
              </div>
            </div>
          </section>

          {/* SCENE 7: AGENTS */}
          <section
            ref={agentsSecRef}
            id="mcp"
            className="story-scene-layer agents"
            aria-label="Agen AI dan Pemeriksa Naskah"
          >
            <div className="agents__frame">
              <div ref={agentsWordsRef} className="agents__words">
                <h2 className="agents__title">
                  <span style={{ display: "block" }}>Sambungkan alur</span>
                  <span style={{ display: "block" }}>kreator lewat</span>
                  <span style={{ display: "block" }}>&rarr; AfiliOps</span>
                </h2>

                <p className="agents__text agents__text--first">
                  Asisten AI menandai detik video yang berisiko dan memotong pesanan retur sementara
                  Anda memegang kendali akhir.
                </p>
                <p className="agents__text agents__text--second">
                  Cukup unggah draf video, pilih aturan brand, dan masukkan laporan penjualan toko.
                </p>

                <div className="agents__captions" aria-hidden="true">
                  <span
                    className="agents__caption"
                    style={{ left: "8rem", top: "27.5rem", transform: "rotate(-5deg)" }}
                  >
                    <AfiliOpsMark size={18} />
                    <span>TikTok Shop</span>
                  </span>
                  <span
                    className="agents__caption"
                    style={{
                      left: "22rem",
                      top: "29.5rem",
                      transform: "rotate(3deg)",
                      animationDuration: "3.3s",
                      animationDelay: "-1.2s",
                    }}
                  >
                    <AfiliOpsMark size={18} />
                    <span>Shopee</span>
                  </span>
                  <span
                    className="agents__caption"
                    style={{
                      left: "35.5rem",
                      top: "26.5rem",
                      transform: "rotate(-2deg)",
                      animationDuration: "3s",
                      animationDelay: "-2.1s",
                    }}
                  >
                    <AfiliOpsMark size={18} />
                    <span>Editor Video</span>
                  </span>
                </div>
              </div>

              <div ref={agentsChatRef} className="agents__chat">
                <div className="agents__head">
                  <AfiliOpsMark size={18} />
                  <span className="agents__label">AfiliOps</span>
                  <span className="agents__label agents__label--times">&times;</span>
                  <span className="agents__label">Asisten AI</span>
                  <span className="agents__label agents__label--state">Aktif</span>
                </div>

                {agentsChatVisible ? (
                  <div className="nle-mobile-strip" aria-hidden="true">
                    <span className="nle-mobile-strip__tag">{currentAgentTurn.clipBadge}</span>
                    <span className="mono">Rp 2.030.000 · Tunggu Owner</span>
                  </div>
                ) : null}

                {agentsChatVisible ? (
                  <div ref={chatBodyRef} className="agents__body">
                    <div className="agents__history-bars" aria-hidden="true">
                      <span className="agents__line" />
                      <span className="agents__line agents__line--short" />
                    </div>

                    {AGENT_TURNS.slice(0, activeAgentTurn + 1).map((turn, idx) => (
                      <div
                        key={turn.tool}
                        className={`agents__turn-block ${idx < activeAgentTurn ? "is-older" : ""}`}
                      >
                        <div className="agents__message">{turn.user}</div>
                        <div className="agents__tool-row">
                          <span className="agents__thumb">{turn.thumb}</span>
                          <div>
                            <div className="agents__call">{turn.tool}</div>
                            <div className="agents__detail">{turn.detail}</div>
                          </div>
                        </div>
                        <div className="agents__answer">{turn.reply}</div>
                      </div>
                    ))}

                    {customReply ? (
                      <div className="agents__turn-block">
                        <div className="agents__message">{customReply.prompt}</div>
                        <div className="agents__tool-row">
                          <span className="agents__thumb">{customReply.risky ? "CEK" : "AMAN"}</span>
                          <div>
                            <div className="agents__call">Memeriksa naskah</div>
                            <div className="agents__detail">{customReply.ruleCode}</div>
                          </div>
                        </div>
                        <div className="agents__answer">{customReply.reply}</div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <form className="agents__input-form" onSubmit={handleCustomScriptSubmit}>
                  <div className="agents__input-box">
                    <input
                      type="text"
                      className="agents__input-field"
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder="Uji naskah: putih permanen 3 hari..."
                      aria-label="Uji naskah promosi langsung dengan aturan AfiliOps"
                    />
                    <button
                      type="submit"
                      className="agents__send"
                      aria-label="Periksa naskah sekarang"
                    >
                      &crarr;
                    </button>
                  </div>
                </form>
              </div>

              <div ref={agentsRightRef} className="agents__right-stage">
                <div className="nle-editor">
                  {/* Editor Top Chrome + Floating Toast */}
                  <div className="nle-topbar">
                    <div className="nle-file-meta">
                      <span className="nle-rec-dot" aria-hidden="true" />
                      <strong className="mono">nadia-serum-draft-v1.mp4</strong>
                      <span className="mono muted">15 detik</span>
                    </div>
                    <div className="nle-toast-inline">
                      <span>{currentAgentTurn.toast}</span>
                      <span className="agents__undo">Tinjau</span>
                    </div>
                  </div>

                  {/* Middle Split: Video Preview Monitor + Compact Inspector */}
                  <div className="nle-workspace">
                    <div className="nle-preview">
                      <div className="nle-preview__canvas">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={currentAgentTurn.img}
                          alt="Pratinjau klip editor AfiliOps"
                          width={480}
                          height={300}
                          loading="eager"
                          decoding="async"
                          className="nle-preview__img"
                        />
                        <div className="nle-preview__hud-top">
                          <span className="nle-timecode mono">{currentAgentTurn.timecode} / 00:15:00</span>
                          <span className="nle-clip-tag mono">{currentAgentTurn.clipBadge}</span>
                        </div>
                        <div className="nle-preview__caption">
                          <span>{currentAgentTurn.overlayNote}</span>
                        </div>
                      </div>

                      <div className="nle-transport" aria-hidden="true">
                        <div className="nle-transport__btns mono">
                          <span>|&lt;</span>
                          <span className="nle-play-dot">&#9654;</span>
                          <span>&gt;|</span>
                        </div>
                        <span className="mono muted">{currentAgentTurn.timecode}</span>
                        <span className="mono muted">Aturan BPOM</span>
                      </div>
                    </div>

                    <div className="nle-inspector">
                      <div className="nle-kpi nle-kpi--dark">
                        <span className="mono nle-kpi__kicker">MENUNGGU PERSETUJUAN</span>
                        <div className="nle-kpi__val mono">Rp 2.030.000</div>
                        <div className="nle-kpi__sub">Menunggu persetujuan Owner</div>
                      </div>

                      <div className="nle-kpi nle-kpi--light">
                        <span className="mono nle-kpi__kicker muted">SELISIH DICEGAH</span>
                        <div className="nle-kpi__val mono">Rp 2.450.000</div>
                        <div className="nle-kpi__sub muted">24 retur &middot; 25 batal</div>
                      </div>

                      <div className="nle-prop-bar mono">
                        <span>Panduan Edit Siap</span>
                        <span>Skor 55 &rarr; 92</span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Multi-Track Video Editor Clip Timeline */}
                  <div className="nle-timeline">
                    <div className="nle-ruler">
                      <span className="nle-ruler__gutter mono">LINIMASA</span>
                      <div className="nle-ruler__ticks mono">
                        <span>00:00</span>
                        <span>00:03</span>
                        <span>00:06</span>
                        <span>00:09</span>
                        <span>00:12</span>
                        <span>00:15</span>
                      </div>
                    </div>

                    <div className="nle-tracks">
                      {/* Animated Playhead Needle across Video, Teks, Suara */}
                      <div
                        className="nle-playhead"
                        style={{ left: `calc(2.8rem + (100% - 2.8rem) * ${parseFloat(currentAgentTurn.playheadLeft) / 100})` }}
                        aria-hidden="true"
                      >
                        <span className="nle-playhead__cap" />
                      </div>

                      {/* Track Video: Video Clip with Filmstrip + Trim Handles + Red Cut Zone */}
                      <div className="nle-track">
                        <span className="nle-track__label mono">Video</span>
                        <div className="nle-track__lane">
                          <div className="nle-clip nle-clip--video">
                            <span className="nle-handle nle-handle--l" aria-hidden="true" />
                            <div className="nle-filmstrip" aria-hidden="true">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src="/media/dash-video.webp" alt="" width={120} height={75} loading="eager" decoding="async" fetchPriority="low" />
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src="/media/dash-owner.webp" alt="" width={120} height={75} loading="eager" decoding="async" fetchPriority="low" />
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src="/media/be-local-engine.webp" alt="" width={120} height={75} loading="eager" decoding="async" fetchPriority="low" />
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src="/media/dash-payouts.webp" alt="" width={120} height={75} loading="eager" decoding="async" fetchPriority="low" />
                            </div>
                            <span className="nle-cut-marker">00:04 Klaim Berlebihan</span>
                            <span className="nle-clip__name mono">nadia-serum-draft-v1.mp4</span>
                            <span className="nle-handle nle-handle--r" aria-hidden="true" />
                          </div>
                        </div>
                      </div>

                      {/* Track Teks: Subtitle & Overlay Caption Clips */}
                      <div className="nle-track">
                        <span className="nle-track__label mono">Teks</span>
                        <div className="nle-track__lane">
                          <div className="nle-clip nle-clip--mute" style={{ left: "19%", width: "22%" }}>
                            <span className="nle-handle nle-handle--l" aria-hidden="true" />
                            <span className="mono">Bisu 00:03-00:06</span>
                            <span className="nle-handle nle-handle--r" aria-hidden="true" />
                          </div>
                          <div className="nle-clip nle-clip--sub" style={{ left: "58%", width: "33%" }}>
                            <span className="nle-handle nle-handle--l" aria-hidden="true" />
                            <span>00:11 Tambah Penafian</span>
                            <span className="nle-handle nle-handle--r" aria-hidden="true" />
                          </div>
                        </div>
                      </div>

                      {/* Track Suara: Pure-CSS Lightweight Audio Waveform Clip */}
                      <div className="nle-track">
                        <span className="nle-track__label mono">Suara</span>
                        <div className="nle-track__lane">
                          <div className="nle-clip nle-clip--audio">
                            <span className="nle-handle nle-handle--l" aria-hidden="true" />
                            <div className="nle-waveform" aria-hidden="true">
                              {NLE_WAVE_BARS.map((barH, idx) => (
                                <span
                                  key={idx}
                                  className={idx >= 6 && idx <= 12 ? "is-muted" : ""}
                                  style={{ height: `${barH}%` }}
                                />
                              ))}
                            </div>
                            <span className="nle-handle nle-handle--r" aria-hidden="true" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className="agents__outline"
                    style={{
                      left: currentAgentTurn.box.left,
                      top: currentAgentTurn.box.top,
                      width: currentAgentTurn.box.width,
                      height: currentAgentTurn.box.height,
                    }}
                  />

                  <div
                    className="agents__hand"
                    style={{
                      left: currentAgentTurn.cursor.left,
                      top: currentAgentTurn.cursor.top,
                    }}
                  >
                    <svg width="16" height="20" viewBox="0 0 16 20" fill="none" aria-hidden="true">
                      <path
                        d="M1 1L14.5 10.5L8.2 11.4L5.2 18.5L1 1Z"
                        fill="#1d1d1f"
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                    </svg>
                    <div className="agents__tag">
                      <AfiliOpsMark size={13} inverted />
                      <span>Asisten AI</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* SCENE 8: DEVICES (Scroll-Morphing Desktop -> Tablet -> Ponsel) */}
          <section
            ref={devicesSecRef}
            className="story-scene-layer devices"
            aria-label="Akses Lintas Perangkat"
          >
            <h2 className="devices__title">
              <span style={{ display: "block" }}>Di semua</span>
              <span style={{ display: "block" }}>perangkat</span>
            </h2>

            <div
              ref={devicesPhoneRef}
              className="devices__rig"
              data-device={activeDevice.id}
              aria-hidden="true"
            >
              <div className="devices__chassis">
                {/* Hardware cues that crossfade smoothly per form-factor */}
                <span className="devices__cam-dot" />
                <span className="devices__phone-island" />

                <div className="devices__screen-stack">
                  {DEVICE_STAGES.map((stage, idx) => (
                    <div
                      key={stage.id}
                      className={`devices__screen-pane ${idx === activeDeviceIdx ? "is-active" : ""} ${stage.dark ? "is-dark" : ""}`}
                    >
                      <div className="devices__phone-bar">
                        <span className="devices__brand-mini">
                          <AfiliOpsMark size={15} />
                          <span>AfiliOps</span>
                        </span>
                        <span className="devices__role-chip mono">{stage.badge}</span>
                      </div>

                      <div className="devices__phone-shot">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={stage.img}
                          alt={stage.alt}
                          width={stage.imgW}
                          height={stage.imgH}
                          loading="eager"
                          decoding="async"
                          className="devices__phone-img"
                        />
                      </div>

                      <div className="devices__screen-foot">
                        <span>{stage.footer}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Retractable metallic laptop base lip (visible only in Desktop mode) */}
              <div className="devices__laptop-base">
                <span className="devices__laptop-notch" />
              </div>
            </div>

            <div className="devices__copy">
              <div className="devices__switcher" role="tablist" aria-label="Pilih pratinjau perangkat">
                {DEVICE_STAGES.map((stage, idx) => (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeDeviceIdx}
                    className={`devices__tab ${idx === activeDeviceIdx ? "is-active" : ""}`}
                    onClick={() => jumpToDeviceStage(idx)}
                  >
                    {stage.label}
                  </button>
                ))}
              </div>
              <p className="devices__text">
                Mulai dari desktop Owner. Tinjau di tablet Admin. Unggah draf dari ponsel Kreator.
              </p>
              <p className="devices__text muted" style={{ fontWeight: 500 }}>
                Satu akun pintar untuk semua peran dengan data tiap brand yang terpisah aman.
              </p>
            </div>
          </section>

          {/* SCENE 9: EXPORT */}
          <section
            ref={exportSecRef}
            id="export"
            className="story-scene-layer export"
            aria-label="Format Ekspor dan Kanal Jualan"
          >
            <div className="export__words">
              <h2 className="export__title">
                <span style={{ display: "block" }}>Audit sekali.</span>
                <span style={{ display: "block" }}>&rarr; Siap tayang</span>
              </h2>

              <div className="export__controls">
                <div className="export__row">
                  <ClippedSwitch
                    options={EXPORT_RATIOS}
                    value={exportRatio}
                    onChange={handleManualExportRatio}
                    ariaLabel="Rasio format video"
                  />
                </div>

                <div className="export__row">
                  <ClippedSwitch
                    options={EXPORT_FORMATS}
                    value={exportFormat}
                    onChange={handleManualExportFormat}
                    ariaLabel="Format keluaran AfiliOps"
                  />
                  <ClippedSwitch
                    options={EXPORT_PRESETS}
                    value={exportPreset}
                    onChange={handleManualExportPreset}
                    ariaLabel="Preset industri UMKM"
                  />
                  <span className="export__kinds">{activeExportStage.channel}</span>
                </div>
              </div>

              <div className="export__mobile-card" data-ratio-group={exportShapeGroup}>
                <div className="export__mobile-shot" data-ratio-group={exportShapeGroup}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeExportMedia.img}
                    alt={activeExportMedia.label}
                    width={480}
                    height={300}
                    loading="eager"
                    decoding="async"
                    className="export__preview-img"
                  />
                </div>
                <div className="export__mobile-meta">
                  <span className="mono">{exportRatio} · {exportFormat} · {exportPreset}</span>
                  <strong>{activeExportStage.title}</strong>
                </div>
              </div>

              <div className="export__copy">
                <p className="export__text">
                  Dirancang untuk seluruh kanal jualan UMKM: TikTok Shop, Shopee, Tokopedia, dan
                  Reels.
                </p>
                <p className="export__text">
                  Unduh panduan edit video, teks layar aman, dan slip komisi bersih tanpa salah
                  hitung.
                </p>
              </div>
            </div>

            <div className="export__formats" aria-hidden="true">
              <span
                className={`export__shape export__shape--portrait ${exportShapeGroup === "portrait" ? "is-active" : ""}`}
              />
              <span
                className={`export__shape export__shape--square ${exportShapeGroup === "square" ? "is-active" : ""}`}
              />
              <span
                className={`export__shape export__shape--wide ${exportShapeGroup === "wide" ? "is-active" : ""}`}
              />

              <div className="export__active-card" style={exportCardBox} data-ratio={exportRatio}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.74rem", opacity: 0.78, flexShrink: 0 }}>
                  <span className="mono">{exportRatio}</span>
                  <span className="mono">{exportFormat}</span>
                </div>

                <div className="export__preview-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeExportMedia.img}
                    alt={activeExportMedia.label}
                    width={640}
                    height={400}
                    loading="eager"
                    decoding="async"
                    className="export__preview-img"
                  />
                </div>

                <div style={{ flexShrink: 0 }}>
                  <div className="mono" style={{ fontSize: "0.66rem", opacity: 0.7, marginBottom: "0.18rem" }}>
                    ATURAN {exportPreset} · {activeExportMedia.label}
                  </div>
                  <div style={{ fontSize: "1.12rem", fontWeight: 500, lineHeight: 1.08 }}>
                    {activeExportStage.title}
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.74rem", opacity: 0.78, flexShrink: 0 }}>
                  <span>{activeExportStage.metricLeft}</span>
                  <span className="mono">{activeExportStage.metricRight}</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

