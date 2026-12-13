"use client";

import type { Lang } from "@/lib/i18n";

export const STATUS_META: Record<string, { icon: string; label: string }> = {
  verified: { icon: "✓", label: "Verified" },
  pending: { icon: "◔", label: "Pending" },
  missing: { icon: "!", label: "Missing" },
  disputed: { icon: "✕", label: "Rejected" },
  absent: { icon: "–", label: "Absent" },
};

export function toast(msg: string) {
  const el = document.getElementById("nq-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  window.clearTimeout((toast as unknown as { _t: number })._t);
  (toast as unknown as { _t: number })._t = window.setTimeout(() => el.classList.remove("show"), 2600);
}

export function Chip({ s }: { s: string }) {
  const m = STATUS_META[s] ?? STATUS_META.missing;
  const cls = s === "verified" ? "v" : s === "pending" ? "p" : s === "absent" ? "a" : "d";
  return (
    <span className={`nq-chip ${cls}`}>
      {m.icon} {m.label}
    </span>
  );
}

export function TopBar({
  lang,
  setLang,
  who,
  onOut,
}: {
  lang: Lang;
  setLang: (l: Lang) => void;
  who: string;
  onOut: () => void;
}) {
  return (
    <header className="mb-4 flex items-center justify-between gap-2">
      <span className="text-[22px] font-extrabold tracking-tight">
        Nuqta<span style={{ color: "var(--accent)" }}>●</span>
        <span className="ms-2 text-[12px] font-semibold text-[var(--mute)]">نقطة</span>
      </span>
      <div className="flex items-center gap-2">
        <div className="flex rounded-full p-[3px]" style={{ background: "var(--ab)" }}>
          {(["fr", "ar", "en"] as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              aria-pressed={lang === l}
              className="rounded-full px-3 py-1 text-[12px] font-bold"
              style={lang === l ? { background: "var(--card)" } : { opacity: 0.7 }}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <span className="hidden text-[13px] text-[var(--mute)] sm:inline">{who}</span>
        <button className="nq-btn" style={{ minHeight: 36, padding: "6px 10px" }} onClick={onOut}>
          Sign out
        </button>
      </div>
    </header>
  );
}
