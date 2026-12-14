"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmt, moduleStats, weightedGeneral } from "@/lib/calc";
import { t, type Lang } from "@/lib/i18n";
import { isIOS, isStandalone } from "@/lib/outbox";
import type { Assess, Cls, Mod, MySub, Notif, SessionUserInfo } from "@/lib/types";
import SubmitWizard from "@/components/SubmitWizard";
import { Chip, TopBar, toast } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

interface Overview {
  class: Cls;
  student: { id: string; name: string };
  modules: Mod[];
  assessments: Assess[];
  mySubs: Record<string, MySub>;
  averages: Record<string, { avg: number | null; verified: number; total: number }>;
  notifications: Notif[];
}

interface Bootstrap {
  class: Cls | null;
  myEnrollment: { id: string; approvalStatus: string } | null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export default function StudentScreen({
  lang,
  setLang,
  user,
  signOut,
  onQueue,
  queueCount,
}: {
  lang: Lang;
  setLang: (l: Lang) => void;
  user: SessionUserInfo;
  signOut: () => void;
  onQueue: (n: number) => void;
  queueCount: number;
}) {
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [code, setCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [wizardFor, setWizardFor] = useState<string | null>(null);
  const [showInbox, setShowInbox] = useState(false);
  const [showInstall, setShowInstall] = useState(false);
  const [simVals, setSimVals] = useState<Record<string, number>>({});
  const seenRef = useRef<string>("");

  const load = useCallback(async () => {
    try {
      const rb = await fetch("/api/classes");
      if (!rb.ok) return;
      const b = (await rb.json()) as Bootstrap;
      setBoot(b);
      if (b.myEnrollment?.approvalStatus === "approved") {
        const r = await fetch("/api/student/overview");
        if (!r.ok) return;
        const j = (await r.json()) as Overview;
        setData(j);
        const ids = j.notifications.map((n) => n.id).join(",");
        if (seenRef.current && ids !== seenRef.current) {
          const fresh = j.notifications.filter((n) => !seenRef.current.includes(n.id)).slice(0, 1);
          if (fresh[0] && "Notification" in window && Notification.permission === "granted") {
            try {
              new Notification(fresh[0].title, { body: fresh[0].body });
            } catch {}
          }
        }
        seenRef.current = ids;
      } else {
        setData(null);
      }
    } catch {}
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial poll fetch is intentional
    load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, [load]);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoining(true);
    try {
      const r = await fetch("/api/classes/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim().toUpperCase() }),
      });
      const j = await r.json();
      if (!r.ok) return toast(j.error || "Could not join");
      toast("Request sent — waiting for your teacher to approve");
      load();
    } catch {
      toast("Network error — try again");
    } finally {
      setJoining(false);
    }
  };

  const enablePush = async () => {
    try {
      if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        return toast("Notifications not supported here");
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return toast("Notifications blocked in browser settings");
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) return toast("Push is not configured on the server");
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
      try {
        new Notification("Nuqta ✓", { body: "You'll get class reminders here." });
      } catch {}
    } catch {
      toast("Could not enable notifications");
    }
  };

  const who = `${user.name}${boot?.class ? ` · ${boot.class.level} ${boot.class.groupName}` : ""}`;

  if (!boot)
    return (
      <Card className="mt-10 text-center">
        <CardContent>…</CardContent>
      </Card>
    );

  const status = boot.myEnrollment?.approvalStatus;

  if (!boot.class) {
    return (
      <div>
        <TopBar lang={lang} setLang={setLang} who={who} onOut={signOut} />
        <Card className="mt-10 text-center">
          <CardContent>
            <b>No class yet</b>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">Your teacher has not created the class yet. Check back soon.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!boot.myEnrollment || status === "rejected") {
    return (
      <div>
        <TopBar lang={lang} setLang={setLang} who={who} onOut={signOut} />
        <h1 className="text-[22px] font-extrabold">{t(lang, "join")}</h1>
        <p className="mt-1 text-[13px] text-[var(--text-muted)]">
          {status === "rejected"
            ? "Your last join request was declined. You can request again with the class code."
            : `Enter the class code from your teacher to request access to ${boot.class.name} · ${boot.class.level} ${boot.class.groupName}.`}
        </p>
        <form onSubmit={join} className="mt-3">
          <Card>
            <CardContent>
              <Field>
                <FieldLabel htmlFor="jc">{t(lang, "classCode")}</FieldLabel>
                <Input
                  id="jc"
                  className="tabular tracking-[1px]"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  required
                  placeholder={boot.class.code}
                />
              </Field>
              <Button type="submit" className="mt-4 w-full" disabled={joining}>
                {joining ? "…" : t(lang, "join")}
              </Button>
            </CardContent>
          </Card>
        </form>
      </div>
    );
  }

  if (status === "pending") {
    return (
      <div>
        <TopBar lang={lang} setLang={setLang} who={who} onOut={signOut} />
        <Card className="mt-10 text-center">
          <CardContent>
            <div className="text-[32px]">⏳</div>
            <b>Waiting for teacher approval</b>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">
              Your teacher needs to approve your request to join {boot.class.code}. You&apos;ll get a notification here once approved.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data)
    return (
      <Card className="mt-10 text-center">
        <CardContent>…</CardContent>
      </Card>
    );

  return (
    <ApprovedStudent
      lang={lang}
      setLang={setLang}
      user={user}
      signOut={signOut}
      data={data}
      queueCount={queueCount}
      onQueue={onQueue}
      reload={load}
      enablePush={enablePush}
      wizardFor={wizardFor}
      setWizardFor={setWizardFor}
      showInbox={showInbox}
      setShowInbox={setShowInbox}
      showInstall={showInstall}
      setShowInstall={setShowInstall}
      simVals={simVals}
      setSimVals={setSimVals}
    />
  );
}

function modName(mods: Mod[], id: string) {
  return mods.find((m) => m.id === id)?.name ?? "";
}

function Simulator({
  lang,
  m,
  st,
  sim,
  onChange,
}: {
  lang: Lang;
  m: Mod;
  st: ReturnType<typeof moduleStats>;
  sim: number;
  onChange: (v: number) => void;
}) {
  const simAvg = st.cc != null ? st.cc * st.wCC + sim * st.wExam : null;
  return (
    <div className="rounded-xl p-3" style={{ background: "var(--surface-2)" }}>
      <b className="text-[13px]">
        🧪 {m.name} · {t(lang, "simulator")}
      </b>
      <FieldLabel className="mt-1" htmlFor={`r-${m.id}`}>
        {t(lang, "drag")}
      </FieldLabel>
      <input
        id={`r-${m.id}`}
        type="range"
        min={0}
        max={20}
        step={0.5}
        value={sim}
        disabled={st.cc == null}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
        style={{ accentColor: "var(--accent)" }}
      />
      <p className="text-[13px] tabular">
        Exam {sim} → {t(lang, "avg")} <b>{fmt(simAvg)}</b> {simAvg != null && (simAvg >= 10 ? "✓" : "· <10")}
      </p>
    </div>
  );
}

function ApprovedStudent(p: {
  lang: Lang;
  setLang: (l: Lang) => void;
  user: SessionUserInfo;
  signOut: () => void;
  data: Overview;
  queueCount: number;
  onQueue: (n: number) => void;
  reload: () => void;
  enablePush: () => void;
  wizardFor: string | null;
  setWizardFor: (v: string | null) => void;
  showInbox: boolean;
  setShowInbox: (v: boolean) => void;
  showInstall: boolean;
  setShowInstall: (v: boolean) => void;
  simVals: Record<string, number>;
  setSimVals: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}) {
  const { lang, data } = p;
  const todo = useMemo(
    () =>
      data.assessments
        .filter((a) => {
          const m = data.mySubs[a.id];
          return !m || m.status === "missing" || m.status === "disputed";
        })
        .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)),
    [data]
  );

  const modCards = data.modules.map((m) => {
    const ass = data.assessments.filter((a) => a.moduleId === m.id);
    const myMap: Record<string, { status: never; value: number | null }> = {};
    for (const a of ass) {
      const s = data.mySubs[a.id];
      myMap[a.id] = { status: (s?.status as never) ?? ("missing" as never), value: s?.value ?? null };
    }
    const st = moduleStats(
      {
        assessments: ass.map((a) => ({ id: a.id, kind: a.kind, maxScore: Number(a.maxScore) })),
        mySubs: myMap as never,
      },
      m.examWeight
    );
    const shown = st.avg ?? st.cc;
    let hint = t(lang, "addTd");
    if (st.avg != null) hint = st.avg >= 10 ? t(lang, "passing") : t(lang, "below");
    else if (st.cc != null) {
      const need = st.need!;
      hint =
        need > 20
          ? t(lang, "outOfReach")
          : need <= 0
            ? t(lang, "already10")
            : `You need <b>${Math.ceil(need * 4) / 4}</b>/20 in the exam ${t(lang, "needPass")}.`;
    }
    return { m, ass, st, shown, hint };
  });

  const general = weightedGeneral(
    modCards.map((c) => ({ id: c.m.id, coef: c.m.coef, avg: c.st.avg, cc: c.st.cc }))
  );

  const next = todo[0];

  return (
    <div>
      <TopBar
        lang={lang}
        setLang={p.setLang}
        who={`${data.student.name} · ${data.class.level} ${data.class.groupName}`}
        onOut={p.signOut}
      />

      <div className="student-grid">
      <section className="student-hero">
      {todo.length ? (
        <div className="paper-slip">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-display text-[34px] font-bold leading-none tabular lg:text-[40px]">
                {todo.length} {todo.length === 1 ? t(lang, "toSubmit1") : t(lang, "toSubmit")}
              </div>
              <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                Next: {modName(data.modules, next.moduleId)} · {next.name}
              </p>
            </div>
            <span className="nq-stamp red font-display" aria-hidden="true">
              {todo.length}
            </span>
          </div>
          <Button type="button" className="mt-3.5 w-full" onClick={() => p.setWizardFor(next.id)}>
            📷 {t(lang, "scan")}
          </Button>
          {p.queueCount > 0 && (
            <p className="mt-2 text-[13px] text-[var(--text-muted)]">⏳ {p.queueCount} queued — {t(lang, "offlineQueue")}</p>
          )}
        </div>
      ) : (
        <div className="paper-slip">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-display text-[30px] font-bold">✓ {t(lang, "caughtUp")}</div>
              <p className="text-[13px] text-[var(--text-muted)]">{t(lang, "caughtUpSub")}</p>
            </div>
            <span className="nq-stamp green font-display" aria-hidden="true">
              ✓
            </span>
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={() => p.setShowInbox(true)}>
          🔔 {t(lang, "notifications")} ({data.notifications.length})
        </Button>
        <Button type="button" variant="outline" className="flex-1" onClick={() => p.setShowInstall(true)}>
          📲 {t(lang, "homescreen")}
          {isIOS() && !isStandalone() ? " •" : ""}
        </Button>
      </div>
      <div className="mt-2 flex gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={p.enablePush}>
          🔔 Enable push
        </Button>
      </div>
      </section>

      <aside className="student-rail">
        <Card className="py-2.5">
          <CardContent className="px-3.5">
            <span className="text-[12px] text-[var(--text-muted)]">{t(lang, "general")}</span>
            <div className="font-display text-[30px] font-bold tabular lg:text-[40px]">{fmt(general)}</div>
          </CardContent>
        </Card>
        {modCards
          .filter((c) => c.st.exam == null)
          .map((c) => (
            <Simulator
              key={c.m.id}
              lang={lang}
              m={c.m}
              st={c.st}
              sim={p.simVals[c.m.id] ?? 10}
              onChange={(v) => p.setSimVals((prev) => ({ ...prev, [c.m.id]: v }))}
            />
          ))}
      </aside>

      <main className="student-main">
      <h2 className="mb-2 mt-5 text-[16px] font-bold" style={{ marginTop: 0 }}>{t(lang, "modules")}</h2>
      {modCards.map(({ m, ass, st, shown, hint }) => (
        <Card key={m.id} className="mb-2.5">
          <CardContent>
            <div className="flex items-center justify-between gap-2">
              <div>
                <b>{m.name}</b> <span className="text-[13px] text-[var(--text-muted)]">{m.nameAr}</span>
                <div className="text-[12px] text-[var(--text-muted)]">
                  {t(lang, "coef")} {m.coef} · {st.avg != null ? t(lang, "avg") : t(lang, "cc")}
                </div>
              </div>
              <div className="font-display text-[30px] font-bold tabular">{fmt(shown)}</div>
            </div>
            <div className="relative">
              <Progress value={Math.min(100, (shown || 0) * 5)} className="mt-2.5" />
              <span className="absolute top-2.5 left-1/2 h-2 w-0.5 bg-[var(--text)] opacity-70" aria-hidden="true" />
            </div>
            <p className="my-2 text-[13px] text-[var(--text-muted)]" dangerouslySetInnerHTML={{ __html: hint }} />
            {ass.map((a) => {
              const s = data.mySubs[a.id];
              const status = s?.status ?? "missing";
              const avg = data.averages[a.id];
              return (
                <div key={a.id} className="flex items-center justify-between gap-2 border-t border-[var(--border)] py-[10px]">
                  <span className="text-[14px]">
                    {a.name}{" "}
                    {s?.value != null ? <b className="tabular">{fmt(s.value)}</b> : ""}
                    <span className="text-[var(--text-muted)]">/{Number(a.maxScore)}</span>
                    {avg?.avg != null && <span className="ms-2 text-[12px] text-[var(--text-muted)]">· class {fmt(avg.avg)}</span>}
                  </span>
                  {status === "missing" || status === "disputed" ? (
                    <Button size="sm" variant="outline" type="button" onClick={() => p.setWizardFor(a.id)}>
                      {t(lang, "add")}
                    </Button>
                  ) : (
                    <Chip s={status} />
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}
      <p className="mt-2 text-[13px] text-[var(--text-muted)]">{t(lang, "weighting")}</p>
      <p className="mt-1 text-[12px] text-[var(--text-muted)]">
        🔒{" "}
        {lang === "ar"
          ? "ترى نقاطك فقط + متوسط القسم."
          : lang === "fr"
            ? "Vous ne voyez que vos notes + la moyenne anonyme de la classe."
            : "You see only your marks + the anonymous class average."}
      </p>

      </main>
      </div>

      {p.wizardFor && (
        <SubmitWizard
          lang={lang}
          assessment={data.assessments.find((a) => a.id === p.wizardFor)!}
          moduleLabel={modName(data.modules, data.assessments.find((a) => a.id === p.wizardFor)!.moduleId)}
          studentId={data.student.id}
          userId={p.user.id}
          onClose={() => p.setWizardFor(null)}
          onDone={(remaining: number) => {
            p.setWizardFor(null);
            p.reload();
            p.onQueue(remaining);
          }}
        />
      )}
      {p.showInbox && (
        <InboxModal
          notifs={data.notifications}
          onClose={() => {
            p.setShowInbox(false);
            p.reload();
          }}
        />
      )}
      {p.showInstall && <InstallModal lang={lang} onClose={() => p.setShowInstall(false)} />}
    </div>
  );
}

function InboxModal({ notifs, onClose }: { notifs: Notif[]; onClose: () => void }) {
  useEffect(() => {
    const ids = notifs.filter((n) => !n.read).map((n) => n.id);
    if (ids.length)
      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      }).catch(() => {});
  }, [notifs]);
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogTitle className="text-lg font-extrabold">🔔 Notifications</DialogTitle>
        {notifs.length === 0 && <p className="mt-2 text-[14px]">Nothing yet.</p>}
        {notifs.map((n) => (
          <div key={n.id} className="border-t border-[var(--border)] py-2">
            <b className="text-[14px]">{n.title}</b>
            <p className="text-[13px] text-[var(--text-muted)]">{n.body}</p>
          </div>
        ))}
        <Button variant="outline" type="button" className="mt-2.5 w-full" onClick={onClose}>
          Close
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function InstallModal({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const ios = isIOS();
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogTitle className="text-lg font-extrabold">📲 {t(lang, "homescreen")}</DialogTitle>
        {ios ? (
          <ol className="mt-2 list-decimal ps-5 text-[14px]">
            <li>Tap <b>Share</b> ⎙ in Safari.</li>
            <li>Tap <b>Add to Home Screen</b>.</li>
            <li>Open <b>Nuqta</b> from the new icon (iOS 16.4+).</li>
            <li>Allow <b>notifications</b> when asked.</li>
          </ol>
        ) : (
          <ol className="mt-2 list-decimal ps-5 text-[14px]">
            <li>Open the browser menu ⋮.</li>
            <li>Tap <b>Install app / Add to Home screen</b>.</li>
            <li>Allow <b>notifications</b> when asked.</li>
          </ol>
        )}
        <p className="mt-2 text-[13px] text-[var(--text-muted)]">
          {lang === "ar"
            ? "بدون التثبيت، لن تصل تنبيهات iPhone. سنرسل أيضًا تذكيرًا في مجموعة القسم."
            : lang === "fr"
              ? "Sans installation, l'iPhone ne reçoit pas les push. Un texte de rappel pour le groupe de classe est prévu en secours."
              : "Without installing, iPhone gets no push. A copy-paste reminder for the class group chat is the backup."}
        </p>
        <Button type="button" className="mt-2.5 w-full" onClick={onClose}>
          Got it
        </Button>
      </DialogContent>
    </Dialog>
  );
}
