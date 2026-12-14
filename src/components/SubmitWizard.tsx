"use client";

import { useState } from "react";
import type { Assess } from "@/lib/types";
import { t, type Lang } from "@/lib/i18n";
import {
  compressImage,
  enqueue,
  loadQueue,
  type QueuedSubmit,
} from "@/lib/outbox";
import { toast } from "@/components/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export default function SubmitWizard({
  lang,
  assessment,
  moduleLabel,
  studentId,
  userId,
  onClose,
  onDone,
}: {
  lang: Lang;
  assessment: Assess;
  moduleLabel: string;
  studentId: string;
  userId: string;
  onClose: () => void;
  onDone: (queueLeft: number) => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [img, setImg] = useState<string | null>(null);
  const [val, setVal] = useState("");
  const [sending, setSending] = useState(false);
  const max = Number(assessment.maxScore);
  const n = parseFloat(val);
  const ok = !Number.isNaN(n) && n >= 0 && n <= max;

  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      setImg(await compressImage(f));
    } catch {
      toast("Could not read photo");
    }
  };

  const key = (k: string) => {
    let v = val;
    if (k === "⌫") v = v.slice(0, -1);
    else if (k === ".") {
      if (!v.includes(".")) v = (v || "0") + ".";
    } else if (v.length < 5 && !/\.\d\d$/.test(v)) v = v === "0" ? k : v + k;
    setVal(v);
  };

  const send = async () => {
    if (!img || !ok) return;
    setSending(true);
    const payload = { assessmentId: assessment.id, value: n, photoData: img };
    try {
      const r = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (r.ok) {
        toast("Sent ✓ Waiting for verification");
        onDone(loadQueue().length);
        return;
      }
      // Permanent rejections are shown, not queued (queueing would retry forever).
      if (r.status === 400 || r.status === 403 || r.status === 409) {
        const j = await r.json().catch(() => ({}));
        toast(j.error || "Could not send this mark");
        onDone(loadQueue().length);
        return;
      }
      throw new Error("server error — queue it");
    } catch {
      const q: QueuedSubmit = {
        assessmentId: assessment.id,
        studentId,
        userId,
        value: n,
        photoData: img,
        ts: Date.now(),
      };
      enqueue(q);
      try {
        const reg = await navigator.serviceWorker?.ready;
        (reg as unknown as { sync?: { register: (t: string) => Promise<void> } })?.sync
          ?.register("nuqta-outbox")
          .catch(() => {});
      } catch {}
      toast("⏳ Queued — will send when online");
      onDone(loadQueue().length);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogTitle className="sr-only">
          Submit mark — {moduleLabel} {assessment.name}, step {step} of 3
        </DialogTitle>
        <p className="text-[13px] text-[var(--text-muted)]">
          Step {step} of 3 · {moduleLabel} {assessment.name}
        </p>
        {step === 1 && (
          <>
            <h2 className="mt-1 text-[18px] font-extrabold">
              📷 {lang === "ar" ? "صوّر ورقتك" : lang === "fr" ? "Photographiez votre copie" : "Photograph your paper"}
            </h2>
            <label className="nq-drop mt-3">
              📷<br />
              {lang === "ar" ? "اضغط لفتح الكاميرا" : lang === "fr" ? "Touchez pour ouvrir l'appareil photo" : "Tap to open camera"}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => pick(e.target.files?.[0])}
              />
            </label>
            {img && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img} alt="Scanned paper" className="mt-3 w-full rounded-[14px]" style={{ maxHeight: 220, objectFit: "contain", background: "var(--surface-track)" }} />
            )}
            <Button type="button" className="mt-2.5 w-full" disabled={!img} onClick={() => setStep(2)}>
              {t(lang, "continue")}
            </Button>
            {!img && (
              <p className="mt-2 text-[13px] text-[var(--text-muted)]">
                🔒 {lang === "ar" ? "الصورة دليل إلزامي." : lang === "fr" ? "La photo est la preuve obligatoire." : "Photo proof is required."}
              </p>
            )}
            <Button type="button" variant="outline" className="mt-2 w-full" onClick={onClose}>
              {t(lang, "cancel")}
            </Button>
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="mt-1 text-[18px] font-extrabold">
              {lang === "ar" ? "ما هي النقطة المكتوبة؟" : lang === "fr" ? "Quelle note figure dessus ?" : "What mark is on it?"}
            </h2>
            <div className="my-2 text-center text-[52px] font-extrabold tabular">
              {val || "0"}
              <span className="text-[16px] font-semibold text-[var(--text-muted)]"> / {max}</span>
            </div>
            {val && !ok && <Badge variant="missing">Must be 0–{max}</Badge>}
            <div className="nq-pad">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((k) => (
                <Button key={k} type="button" variant="outline" onClick={() => key(k)}>
                  {k}
                </Button>
              ))}
            </div>
            <Button type="button" className="mt-3 w-full" disabled={!ok} onClick={() => setStep(3)}>
              {t(lang, "continue")}
            </Button>
            <Button type="button" variant="outline" className="mt-2 w-full" onClick={() => setStep(1)}>
              {t(lang, "back")}
            </Button>
          </>
        )}
        {step === 3 && (
          <>
            <h2 className="mt-1 text-[18px] font-extrabold">
              {lang === "ar" ? "تحقق قبل الإرسال" : lang === "fr" ? "Vérifiez avant d'envoyer" : "Check before sending"}
            </h2>
            <div className="mt-2">
              {img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img} alt="Scanned paper" className="w-full rounded-[14px]" style={{ maxHeight: 300, objectFit: "contain", background: "var(--surface-track)" }} />
              ) : (
                <p className="text-[13px] text-[var(--text-muted)]">No photo — go back and scan your paper.</p>
              )}
            </div>
            <p className="mt-3">
              Your mark:{" "}
              <b className="text-[26px] tabular">{n}</b> / {max}
            </p>
            <p className="text-[12px] text-[var(--text-muted)]">
              🔒 {lang === "ar" ? "الصورة دليل إلزامي." : lang === "fr" ? "La photo est la preuve obligatoire." : "Photo proof is required."}
            </p>
            <Button type="button" className="mt-2.5 w-full" disabled={sending || !img} onClick={send}>
              {sending ? "…" : `✓ ${t(lang, "send")}`}
            </Button>
            <Button type="button" variant="outline" className="mt-2 w-full" onClick={() => setStep(2)}>
              {t(lang, "back")}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
