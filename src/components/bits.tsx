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

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Request notification permission and store a real Web Push subscription. */
export async function subscribeToPush(): Promise<boolean> {
  try {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      toast("Notifications not supported here");
      return false;
    }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      toast("Notifications blocked in browser settings");
      return false;
    }
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      toast("Push is not configured on the server");
      return false;
    }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
    });
    const r = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub.toJSON()),
    });
    if (!r.ok) throw new Error("subscribe failed");
    toast("Notifications on ✓");
    return true;
  } catch {
    toast("Could not enable notifications");
    return false;
  }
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
      <span className="font-display text-[22px] font-bold tracking-tight">
        Nuqta<span style={{ color: "var(--accent)" }}>●</span>
        <span className="ms-2 text-[12px] font-semibold text-[var(--text-muted)]">نقطة</span>
      </span>
      <div className="flex items-center gap-2">
        <div className="flex rounded-full p-[3px]" style={{ background: "var(--surface-track)" }}>
          {(["fr", "ar", "en"] as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              aria-pressed={lang === l}
              className="rounded-full px-3 py-1 text-[12px] font-bold"
              style={lang === l ? { background: "var(--surface)" } : { opacity: 0.7 }}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <span className="hidden text-[13px] text-[var(--text-muted)] sm:inline">{who}</span>
        <button className="nq-btn" style={{ minHeight: 36, padding: "6px 10px" }} onClick={onOut}>
          Sign out
        </button>
      </div>
    </header>
  );
}
