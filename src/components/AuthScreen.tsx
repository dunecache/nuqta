"use client";

import { useEffect, useState } from "react";
import { signIn, signUp } from "@/lib/auth-client";
import { t, type Lang } from "@/lib/i18n";
import { TopBar, toast } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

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

      <Tabs value={mode} onValueChange={(v) => setMode(v as "signin" | "signup")} className="mb-1.5 mt-4">
        <TabsList className="flex h-auto w-full">
          <TabsTrigger value="signup" className="min-h-11 flex-1">
            {t(lang, "join")}
          </TabsTrigger>
          <TabsTrigger value="signin" className="min-h-11 flex-1">
            {t(lang, "signin")}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <form onSubmit={submit}>
        <Card>
          <CardContent>
            <FieldGroup>
              {mode === "signup" && (
                <>
                  <ToggleGroup
                    type="single"
                    value={role}
                    onValueChange={(v) => {
                      if (v) setRole(v as "student" | "teacher");
                    }}
                    className="flex w-full rounded-2xl bg-muted p-1"
                  >
                    <ToggleGroupItem type="button" value="student" className="min-h-11 flex-1 rounded-xl">
                      🎒 {t(lang, "student")}
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      type="button"
                      value="teacher"
                      disabled={teacherClosed}
                      title={teacherClosed ? "A teacher account already exists for this class" : ""}
                      className="min-h-11 flex-1 rounded-xl"
                    >
                      🧑‍🏫 {t(lang, "teacher")}
                    </ToggleGroupItem>
                  </ToggleGroup>
                  {teacherClosed && role === "teacher" && (
                    <p className="text-[13px] text-[var(--text-muted)]">
                      A teacher account already owns this class. Teacher registration is closed.
                    </p>
                  )}
                  <Field>
                    <FieldLabel htmlFor="n">{t(lang, "name")}</FieldLabel>
                    <Input id="n" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
                  </Field>
                </>
              )}
              <Field>
                <FieldLabel htmlFor="e">{t(lang, "email")}</FieldLabel>
                <Input id="e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
              </Field>
              <Field>
                <FieldLabel htmlFor="p">Password</FieldLabel>
                <Input
                  id="p"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                />
              </Field>
            </FieldGroup>
            <Button type="submit" className="mt-4 w-full" disabled={busy}>
              {busy ? "…" : mode === "signin" ? t(lang, "signin") : t(lang, "join")}
            </Button>
          </CardContent>
        </Card>
      </form>

      <Card className="mt-2.5">
        <CardContent>
          <b>📲 {lang === "ar" ? "تنبيهات iPhone" : lang === "fr" ? "Notifications iPhone" : "iPhone notifications"}</b>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            {lang === "ar"
              ? "على iOS ‏16.4+‎: شارك ← أضف إلى الشاشة الرئيسية، ثم افتح نقطة من الأيقونة وفعّل التنبيهات."
              : lang === "fr"
                ? "Sur iOS 16.4+ : Partager → Sur l'écran d'accueil, ouvrez Nuqta depuis l'icône, puis autorisez les notifications."
                : "On iOS 16.4+: Share → Add to Home Screen, open Nuqta from the icon, then allow notifications."}
          </p>
        </CardContent>
      </Card>
      <p className="mt-2 text-center text-[12px] text-[var(--text-muted)]">PWA · offline queue · photo proof · FR / AR (RTL) / EN</p>
    </div>
  );
}
