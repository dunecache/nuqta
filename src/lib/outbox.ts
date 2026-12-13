"use client";

export interface QueuedSubmit {
  assessmentId: string;
  studentId: string;
  value: number;
  photoData: string | null;
  ts: number;
}

const KEY = "nuqta-outbox-v1";

export function loadQueue(): QueuedSubmit[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveQueue(q: QueuedSubmit[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(q));
  } catch {}
}

export function enqueue(item: QueuedSubmit) {
  const q = loadQueue();
  // replace same assessment
  const next = [...q.filter((x) => x.assessmentId !== item.assessmentId), item];
  saveQueue(next);
  return next;
}

export async function flushQueue(onOne?: (item: QueuedSubmit) => Promise<boolean>) {
  const q = loadQueue();
  if (!q.length) return [];
  const remaining: QueuedSubmit[] = [];
  for (const item of q) {
    try {
      let ok = false;
      if (onOne) ok = await onOne(item);
      else {
        const r = await fetch("/api/submissions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
        // 409 = mark locked server-side (e.g. already verified) — drop, don't retry forever
        ok = r.ok || r.status === 409;
      }
      if (!ok) remaining.push(item);
    } catch {
      remaining.push(item);
    }
  }
  saveQueue(remaining);
  return remaining;
}

export function compressImage(file: File, maxDim = 1280, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(url);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = reject;
    img.src = url;
  });
}

export function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && (navigator as unknown as { maxTouchPoints: number }).maxTouchPoints > 1);
}

export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (window.navigator as unknown as { standalone?: boolean }).standalone === true;
}
