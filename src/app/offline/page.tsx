import Link from "next/link";

export default function Offline() {
  return (
    <main style={{ maxWidth: 460, margin: "0 auto", padding: 24 }}>
      <div className="nq-card" style={{ textAlign: "center", marginTop: 60 }}>
        <div style={{ fontSize: 40 }}>●</div>
        <h1 style={{ fontSize: 22, fontWeight: 800 }}>Nuqta works offline</h1>
        <p className="sub" style={{ color: "var(--text-muted)" }}>
          Your queued scans will send when the connection returns.
        </p>
        <Link href="/" className="nq-btn primary" style={{ marginTop: 12, textDecoration: "none" }}>
          Back to Nuqta
        </Link>
      </div>
    </main>
  );
}
