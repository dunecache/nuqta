"use client";

import { toast as sonnerToast } from "sonner";
import type { Lang } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export const STATUS_META: Record<string, { icon: string; label: string }> = {
  verified: { icon: "✓", label: "Verified" },
  pending: { icon: "◔", label: "Pending" },
  missing: { icon: "!", label: "Missing" },
  disputed: { icon: "✕", label: "Rejected" },
  absent: { icon: "–", label: "Absent" },
};

export function toast(msg: string) {
  sonnerToast(msg);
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
  const variant =
    s === "verified" ? "verified" : s === "pending" ? "pending" : s === "absent" ? "absent" : "missing";
  return (
    <Badge variant={variant} className="font-bold">
      {m.icon} {m.label}
    </Badge>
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
        <ToggleGroup
          type="single"
          value={lang}
          onValueChange={(v) => {
            if (v) setLang(v as Lang);
          }}
          size="sm"
          aria-label="Language"
          className="rounded-full bg-muted p-[3px]"
        >
          {(["fr", "ar", "en"] as Lang[]).map((l) => (
            <ToggleGroupItem key={l} value={l} className="rounded-full px-2.5 text-[12px] font-bold">
              {l.toUpperCase()}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span className="hidden text-[13px] text-[var(--text-muted)] sm:inline">{who}</span>
        <Button size="sm" variant="outline" onClick={onOut}>
          Sign out
        </Button>
      </div>
    </header>
  );
}
