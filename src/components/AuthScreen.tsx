"use client";

import { useEffect, useState } from "react";
import { signIn, signUp } from "@/lib/auth-client";
import { t, type Lang } from "@/lib/i18n";
import { TopBar, toast } from "@/components/bits";

export default function AuthScreen({
  lang,
  setLang,
}: {
  lang: Lang;
  setLang: (l: Lang) => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [teacherClosed, setTeacherClosed] = useState(false);

  useEffect(() => {
    fetch("/api/classes")
      .then((r) => r.json())
      .then((j) => {
        if (j.class) setTeacherClosed(true);
      })
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await signIn.email({ email: email.trim(), password });
        if (error) return toast(error.message || "Could not sign in");
      } else {
        const { error } = await signUp.email({
          email: email.trim(),
          password,
          name: name.trim(),
          role,
        });
        if (error) return toast(error.message || "Could not create account");
      }
    } catch {
      toast("Network error — try again");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ruled-bg" style={{ borderRadius: 18, padding: "10px 6px" }}>
      <TopBar lang={lang} setLang={setLang} who="" onOut={() => {}} />
      <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">{t(lang, "tagline")}</h1>
      <p className="mt-1 text-[13px] text-[var(--text-muted)]">{t(lang, "sub")}</p>

      <div className="nq-seg" role="tablist">
        <button className={mode === "signup" ? "on" : ""} aria-pressed={mode === "signup"} onClick={() => setMode("signup")}>
          {t(lang, "join")}
        </button>
        <button className={mode === "signin" ? "on" : ""} aria-pressed={mode === "signin"} onClick={() => setMode("signin")}>
          {t(lang, "signin")}
        </button>
      </div>

      <form className="nq-card" onSubmit={submit}>
        {mode === "signup" && (
          <>
            <div className="nq-seg" role="tablist" style={{ marginTop: 0 }}>
              <button
                type="button"
                className={role === "student" ? "on" : ""}
                aria-pressed={role === "student"}
                onClick={() => setRole("student")}
              >
                🎒 {t(lang, "student")}
              </button>
              <button
                type="button"
                className={role === "teacher" ? "on" : ""}
                aria-pressed={role === "teacher"}
                disabled={teacherClosed}
                onClick={() => setRole("teacher")}
                title={teacherClosed ? "A teacher account already exists for this class" : ""}
              >
                🧑‍🏫 {t(lang, "teacher")}
              </button>
            </div>
            {teacherClosed && role === "teacher" && (
              <p className="mb-2 text-[13px] text-[var(--text-muted)]">
                A teacher account already owns this class. Teacher registration is closed.
              </p>
            )}
            <label className="mb-1 block text-[13px] text-[var(--text-muted)]" htmlFor="n">
              {t(lang, "name")}
            </label>
            <input id="n" className="nq-input" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          </>
        )}
        <label className="mb-1 mt-3 block text-[13px] text-[var(--text-muted)]" htmlFor="e">
          {t(lang, "email")}
        </label>
        <input id="e" className="nq-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <label className="mb-1 mt-3 block text-[13px] text-[var(--text-muted)]" htmlFor="p">
          Password
        </label>
        <input
          id="p"
          className="nq-input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
        />
        <button className="nq-btn primary w-full" style={{ marginTop: 14 }} disabled={busy}>
          {busy ? "…" : mode === "signin" ? t(lang, "signin") : t(lang, "join")}
        </button>
      </form>

      <div className="nq-card">
        <b>📲 {lang === "ar" ? "تنبيهات iPhone" : lang === "fr" ? "Notifications iPhone" : "iPhone notifications"}</b>
        <p className="mt-1 text-[13px] text-[var(--text-muted)]">
          {lang === "ar"
            ? "على iOS ‏16.4+‎: شارك ← أضف إلى الشاشة الرئيسية، ثم افتح نقطة من الأيقونة وفعّل التنبيهات."
            : lang === "fr"
              ? "Sur iOS 16.4+ : Partager → Sur l'écran d'accueil, ouvrez Nuqta depuis l'icône, puis autorisez les notifications."
              : "On iOS 16.4+: Share → Add to Home Screen, open Nuqta from the icon, then allow notifications."}
        </p>
      </div>
      <p className="mt-2 text-center text-[12px] text-[var(--text-muted)]">PWA · offline queue · photo proof · FR / AR (RTL) / EN</p>
    </div>
  );
}
