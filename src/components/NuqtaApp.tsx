"use client";

import { useEffect, useState } from "react";
import { signOut, useSession } from "@/lib/auth-client";
import type { Lang } from "@/lib/i18n";
import { flushQueue, loadQueue } from "@/lib/outbox";
import type { SessionUserInfo } from "@/lib/types";
import AuthScreen from "@/components/AuthScreen";
import StudentScreen from "@/components/StudentScreen";
import TeacherScreen from "@/components/TeacherScreen";

export default function NuqtaApp() {
  const { data: session, isPending } = useSession();
  const [lang, setLang] = useState<Lang>("fr");
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );
  const [queueCount, setQueueCount] = useState(() => {
    try {
      return loadQueue().length;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => {
    const on = () => {
      setOnline(true);
      flushQueue().then((r) => setQueueCount(r.length));
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", (e) => {
        if ((e.data as { type: string })?.type === "NUQTA_FLUSH")
          flushQueue().then((r) => setQueueCount(r.length));
      });
      navigator.serviceWorker.ready
        .then((reg) => {
          (reg as unknown as { sync?: { register: (t: string) => Promise<void> } }).sync
            ?.register("nuqta-outbox")
            .catch(() => {});
        })
        .catch(() => {});
    }
    const flushSoon = setTimeout(() => flushQueue().then((r) => setQueueCount(r.length)), 1500);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      clearTimeout(flushSoon);
    };
  }, []);

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {}
  };

  const rawUser = session?.user as
    | (SessionUserInfo & Record<string, unknown>)
    | undefined;
  const user: SessionUserInfo | null = rawUser
    ? {
        id: rawUser.id,
        email: rawUser.email,
        name: rawUser.name,
        role: rawUser.role === "teacher" ? "teacher" : "student",
      }
    : null;

  return (
    <main
      className="mx-auto w-full max-w-[460px] px-4 pb-16 pt-4 md:max-w-[980px]"
      style={{ maxWidth: user ? undefined : 460 }}
    >
      <div id="nq-toast" className="nq-toast" role="status" aria-live="polite" />
      {!online && (
        <div
          className="nq-card"
          style={{ borderColor: "var(--p)", background: "var(--pb)", color: "var(--p)", fontWeight: 700 }}
        >
          ● Offline — scans are queued and will send automatically.
        </div>
      )}
      {isPending || (session && !user) ? (
        <div className="nq-card mt-10 text-center">…</div>
      ) : !user ? (
        <AuthScreen lang={lang} setLang={setLang} />
      ) : user.role === "teacher" ? (
        <TeacherScreen lang={lang} setLang={setLang} user={user} signOut={handleSignOut} />
      ) : (
        <StudentScreen
          lang={lang}
          setLang={setLang}
          user={user}
          signOut={handleSignOut}
          onQueue={(n) => setQueueCount(n)}
          queueCount={queueCount}
        />
      )}
    </main>
  );
}
