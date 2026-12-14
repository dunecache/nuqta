"use client";

import { useEffect, useRef, useState } from "react";
import { signOut, useSession } from "@/lib/auth-client";
import type { Lang } from "@/lib/i18n";
import { flushQueue, loadQueue } from "@/lib/outbox";
import type { SessionUserInfo } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Toaster } from "@/components/ui/sonner";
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
  const userIdRef = useRef<string | null>(null);
  const sessionUserId = session?.user?.id ?? null;
  useEffect(() => {
    userIdRef.current = sessionUserId;
  }, [sessionUserId]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => {
    const on = () => {
      setOnline(true);
      flushQueue(userIdRef.current).then((r) => setQueueCount(r.length));
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", (e) => {
        if ((e.data as { type: string })?.type === "NUQTA_FLUSH")
          flushQueue(userIdRef.current).then((r) => setQueueCount(r.length));
      });
      navigator.serviceWorker.ready
        .then((reg) => {
          (reg as unknown as { sync?: { register: (t: string) => Promise<void> } }).sync
            ?.register("nuqta-outbox")
            .catch(() => {});
        })
        .catch(() => {});
    }
    const flushSoon = setTimeout(() => flushQueue(userIdRef.current).then((r) => setQueueCount(r.length)), 1500);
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
    // Clear cached pages/assets so the next user on this device cannot
    // see the previous session's data offline.
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {}
    userIdRef.current = null;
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
      className={`mx-auto w-full px-4 pb-16 pt-4 sm:px-6 ${
        user
          ? "max-w-[480px] sm:max-w-[720px] lg:max-w-[1180px] xl:max-w-[1280px]"
          : "max-w-[480px]"
      }`}
    >
      <Toaster position="bottom-center" theme="system" toastOptions={{ duration: 2600 }} />
      {!online && (
        <Card className="mb-2.5 border-[var(--pending)] bg-[var(--pending-bg)] text-[var(--pending)]">
          <CardContent className="font-bold">● Offline — scans are queued and will send automatically.</CardContent>
        </Card>
      )}
      {isPending || (session && !user) ? (
        <Card className="mt-10 text-center">
          <CardContent>…</CardContent>
        </Card>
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
