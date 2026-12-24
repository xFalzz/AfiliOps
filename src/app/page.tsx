export default function HomePage() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: 720 }}>
      <h1>AfiliOps Backend &amp; Local Engine Service</h1>
      <p>
        Service API aktif pada branch <code>BE-Local-Engine</code>. Gunakan endpoint{' '}
        <code>/api/health</code> atau <code>/api/local-engine/status</code> untuk verifikasi.
      </p>
    </main>
  );
}
