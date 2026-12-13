"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmt, moduleStats } from "@/lib/calc";
import { STR, t, type Lang } from "@/lib/i18n";
import { compressImage, enqueue, flushQueue, isIOS, isStandalone, loadQueue, type QueuedSubmit } from "@/lib/outbox";

/* ---------- types ---------- */
interface Cls { id: string; code: string; name: string; level: string; groupName: string; teacherName: string; }
interface Mod { id: string; classId: string; name: string; nameAr: string; coef: number; examWeight: number; }
interface Assess { id: string; classId: string; moduleId: string; kind: string; name: string; maxScore: string; createdAt: string; }
interface MySub { status: string; value: number | null; photo: boolean; updatedAt: string; }
interface Notif { id: string; title: string; body: string; kind: string; read: boolean; createdAt: string; }

const STATUS_META: Record<string, { icon: string; label: string }> = {
  verified: { icon: "✓", label: "Verified" },
  pending: { icon: "◔", label: "Pending" },
  missing: { icon: "!", label: "Missing" },
  disputed: { icon: "✕", label: "Rejected" },
  absent: { icon: "–", label: "Absent" },
};

function toast(msg: string) {
  const el = document.getElementById("nq-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  window.clearTimeout((toast as unknown as { _t: number })._t);
  (toast as unknown as { _t: number })._t = window.setTimeout(() => el.classList.remove("show"), 2600);
}

function Chip({ s }: { s: string }) {
  const m = STATUS_META[s] ?? STATUS_META.missing;
  const cls = s === "verified" ? "v" : s === "pending" ? "p" : s === "absent" ? "a" : s === "disputed" ? "d" : "m";
  return <span className={`nq-chip ${cls}`}>{m.icon} {m.label}</span>;
}

/* ---------- main ---------- */
export default function NuqtaApp() {
  const [lang, setLang] = useState<Lang>("fr");
  const [roleTab, setRoleTab] = useState<"student" | "teacher">("student");
  const [session, setSession] = useState<{ studentId: string; classId: string } | null>(null);
  const [teacherClassId, setTeacherClassId] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [queueCount, setQueueCount] = useState(0);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => {
    try {
      const s = localStorage.getItem("nuqta-session");
      if (s) setSession(JSON.parse(s));
      const tc = localStorage.getItem("nuqta-teacher");
      if (tc) setTeacherClassId(tc);
      setQueueCount(loadQueue().length);
    } catch {}
    setOnline(navigator.onLine);
    const on = () => {
      setOnline(true);
      flushQueue().then((r) => {
        setQueueCount(r.length);
        if (loadQueue().length === 0 && r.length === 0) { /* flushed */ }
      });
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    // service worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", (e) => {
        if ((e.data as { type: string })?.type === "NUQTA_FLUSH") flushQueue().then((r) => setQueueCount(r.length));
      });
      // background sync registration (best effort)
      if (navigator.serviceWorker.ready.then) {
        navigator.serviceWorker.ready.then((reg) => {
          (reg as unknown as { sync?: { register: (t: string) => Promise<void> } }).sync?.register("nuqta-outbox").catch(() => {});
        }).catch(() => {});
      }
    }
    const flushSoon = setTimeout(() => flushQueue().then((r) => setQueueCount(r.length)), 1500);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); clearTimeout(flushSoon); };
  }, []);

  const signOut = () => {
    localStorage.removeItem("nuqta-session");
    localStorage.removeItem("nuqta-teacher");
    setSession(null);
    setTeacherClassId(null);
  };

  return (
    <main className="mx-auto w-full max-w-[460px] px-4 pb-16 pt-4 md:max-w-[980px]" style={{ maxWidth: session || teacherClassId ? undefined : 460 }}>
      <div id="nq-toast" className="nq-toast" role="status" aria-live="polite" />
      {!online && (
        <div className="nq-card" style={{ borderColor: "var(--p)", background: "var(--pb)", color: "var(--p)", fontWeight: 700 }}>
          ● Offline — scans are queued and will send automatically.
        </div>
      )}
      {session ? (
        <StudentScreen lang={lang} setLang={setLang} session={session} signOut={signOut} onQueue={(n) => setQueueCount(n)} queueCount={queueCount} />
      ) : teacherClassId ? (
        <TeacherScreen lang={lang} setLang={setLang} classId={teacherClassId} signOut={signOut} />
      ) : (
        <AuthScreen lang={lang} setLang={setLang} roleTab={roleTab} setRoleTab={setRoleTab} onStudent={(s) => setSession(s)} onTeacher={(id) => setTeacherClassId(id)} />
      )}
    </main>
  );
}

/* ---------- header ---------- */
function TopBar({ lang, setLang, who, onOut }: { lang: Lang; setLang: (l: Lang) => void; who: string; onOut: () => void }) {
  return (
    <header className="mb-4 flex items-center justify-between gap-2">
      <span className="text-[22px] font-extrabold tracking-tight">Nuqta<span style={{ color: "var(--accent)" }}>●</span><span className="ms-2 text-[12px] font-semibold text-[var(--mute)]">نقطة</span></span>
      <div className="flex items-center gap-2">
        <div className="flex rounded-full p-[3px]" style={{ background: "var(--ab)" }}>
          {(["fr", "ar", "en"] as Lang[]).map((l) => (
            <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} className="rounded-full px-3 py-1 text-[12px] font-bold" style={lang === l ? { background: "var(--card)" } : { opacity: 0.7 }}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <span className="hidden text-[13px] text-[var(--mute)] sm:inline">{who}</span>
        <button className="nq-btn" style={{ minHeight: 36, padding: "6px 10px" }} onClick={onOut}>Sign out</button>
      </div>
    </header>
  );
}

/* ---------- auth ---------- */
function AuthScreen({ lang, setLang, roleTab, setRoleTab, onStudent, onTeacher }: {
  lang: Lang; setLang: (l: Lang) => void; roleTab: "student" | "teacher";
  setRoleTab: (r: "student" | "teacher") => void;
  onStudent: (s: { studentId: string; classId: string }) => void;
  onTeacher: (id: string) => void;
}) {
  const [code, setCode] = useState("NQ-L2G3");
  const [name, setName] = useState("Yacine Brahimi");
  const [email, setEmail] = useState("yacine@example.com");
  const [busy, setBusy] = useState(false);
  const [showJoin, setShowJoin] = useState(true);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (roleTab === "student") {
        const r = await fetch("/api/classes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, name, email }) });
        const j = await r.json();
        if (!r.ok) return toast(j.error || "Could not join");
        const s = { studentId: j.student.id, classId: j.class.id };
        localStorage.setItem("nuqta-session", JSON.stringify(s));
        onStudent(s);
      } else {
        const r = await fetch(`/api/classes?code=${encodeURIComponent(code)}`);
        const j = await r.json();
        if (!r.ok) return toast(j.error || "Class not found");
        localStorage.setItem("nuqta-teacher", j.class.id);
        onTeacher(j.class.id);
      }
    } catch { toast("Network error — try again"); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <TopBar lang={lang} setLang={setLang} who="Demo · L2 G3" onOut={() => { setCode("NQ-L2G3"); }} />
      <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">{t(lang, "tagline")}</h1>
      <p className="mt-1 text-[13px] text-[var(--mute)]">{t(lang, "sub")}</p>

      <div className="nq-seg" role="tablist">
        {(["student", "teacher"] as const).map((r) => (
          <button key={r} className={roleTab === r ? "on" : ""} aria-pressed={roleTab === r} onClick={() => setRoleTab(r)}>
            {r === "student" ? `🎒 ${t(lang, "student")}` : `🧑‍🏫 ${t(lang, "teacher")}`}
          </button>
        ))}
      </div>

      <form className="nq-card" onSubmit={submit}>
        {roleTab === "student" && showJoin && (
          <>
            <label className="mb-1 block text-[13px] text-[var(--mute)]" htmlFor="n">{t(lang, "name")}</label>
            <input id="n" className="nq-input" value={name} onChange={(e) => setName(e.target.value)} required />
          </>
        )}
        <label className="mb-1 mt-3 block text-[13px] text-[var(--mute)]" htmlFor="c">{t(lang, "classCode")}</label>
        <input id="c" className="nq-input tabular" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required style={{ letterSpacing: 1 }} />
        <label className="mb-1 mt-3 block text-[13px] text-[var(--mute)]" htmlFor="e">{t(lang, "email")}</label>
        <input id="e" className="nq-input" type="email" value={roleTab === "student" ? email : "benali@example.com"} onChange={(e) => setEmail(e.target.value)} required />
        <button className="nq-btn primary w-full" style={{ marginTop: 14 }} disabled={busy}>{busy ? "…" : roleTab === "student" ? t(lang, "join") : t(lang, "signin")}</button>
      </form>
      {roleTab === "student" && (
        <button className="nq-btn w-full" onClick={() => setShowJoin(!showJoin)}>{showJoin ? "I already have an account" : "New here? Join with a class code"}</button>
      )}

      <div className="nq-card mt-3">
        <b>Live demo</b>
        <p className="mt-1 text-[13px] text-[var(--mute)]">Submit a mark as a student, sign out, then open the teacher board to verify it — photo proof included.</p>
        <div className="mt-2 flex gap-2">
          <button className="nq-btn flex-1" onClick={() => { setRoleTab("student"); setShowJoin(true); }}>🎒 Student demo</button>
          <button className="nq-btn flex-1" onClick={() => setRoleTab("teacher")}>🧑‍🏫 Teacher demo</button>
        </div>
      </div>

      <div className="nq-card">
        <b>📲 {lang === "ar" ? "تنبيهات iPhone" : lang === "fr" ? "Notifications iPhone" : "iPhone notifications"}</b>
        <p className="mt-1 text-[13px] text-[var(--mute)]">
          {lang === "ar" ? "على iOS ‏16.4+‎: شارك ← أضف إلى الشاشة الرئيسية، ثم افتح نقطة من الأيقونة وفعّل التنبيهات."
            : lang === "fr" ? "Sur iOS 16.4+ : Partager → Sur l'écran d'accueil, ouvrez Nuqta depuis l'icône, puis autorisez les notifications."
            : "On iOS 16.4+: Share → Add to Home Screen, open Nuqta from the icon, then allow notifications."}
        </p>
      </div>
      <p className="mt-2 text-center text-[12px] text-[var(--mute)]">PWA · offline queue · photo proof · FR / AR (RTL) / EN</p>
    </div>
  );
}

/* ---------- student ---------- */
function StudentScreen({ lang, setLang, session, signOut, onQueue, queueCount }: {
  lang: Lang; setLang: (l: Lang) => void; session: { studentId: string; classId: string };
  signOut: () => void; onQueue: (n: number) => void; queueCount: number;
}) {
  const [data, setData] = useState<{ class: Cls; student: { name: string }; modules: Mod[]; assessments: Assess[]; mySubs: Record<string, MySub>; averages: Record<string, { avg: number | null; verified: number; total: number }>; notifications: Notif[] } | null>(null);
  const [wizardFor, setWizardFor] = useState<string | null>(null);
  const [showInbox, setShowInbox] = useState(false);
  const [showInstall, setShowInstall] = useState(false);
  const [simVals, setSimVals] = useState<Record<string, number>>({});
  const [lastSeen, setLastSeen] = useState<string | null>(null);
  const seenRef = useRef<string>("");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/student/overview?studentId=${session.studentId}`);
      if (!r.ok) return;
      const j = await r.json();
      setData(j);
      // local notification for brand-new inbox items
      const ids = (j.notifications as Notif[]).map((n) => n.id).join(",");
      if (seenRef.current && ids !== seenRef.current) {
        const fresh = (j.notifications as Notif[]).filter((n) => !seenRef.current.includes(n.id)).slice(0, 1);
        if (fresh[0] && "Notification" in window && Notification.permission === "granted") {
          try { new Notification(fresh[0].title, { body: fresh[0].body }); } catch {}
        }
      }
      seenRef.current = ids;
      setLastSeen(ids);
      void lastSeen;
    } catch {}
  }, [session.studentId]);

  useEffect(() => { load(); const id = setInterval(load, 8000); return () => clearInterval(id); }, [load]);
  useEffect(() => { onQueue(loadQueueSafe()); }, []);

  function loadQueueSafe() { try { return JSON.parse(localStorage.getItem("nuqta-outbox-v1") || "[]").length; } catch { return 0; } }

  const todo = useMemo(() => {
    if (!data) return [];
    return data.assessments.filter((a) => {
      const m = data.mySubs[a.id];
      return !m || m.status === "missing" || m.status === "disputed";
    }).sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
  }, [data]);

  const unread = data?.notifications.filter((n) => !n.read).length ?? 0;

  const enablePush = async () => {
    try {
      if (!("Notification" in window)) return toast("Notifications not supported here");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return toast("Notifications blocked in browser settings");
      // store a local subscription (server push activates with VAPID keys)
      await fetch("/api/push/subscribe", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: `local-${session.studentId}-${Date.now()}`, studentId: session.studentId }),
      });
      toast("Notifications on ✓");
      // confirm with a local ping
      try { new Notification("Nuqta ✓", { body: "You'll get class reminders here." }); } catch {}
    } catch { toast("Could not enable notifications"); }
  };

  if (!data) return <div className="nq-card mt-10 text-center">…</div>;

  const modCards = data.modules.map((m) => {
    const ass = data.assessments.filter((a) => a.moduleId === m.id);
    const myMap: Record<string, { status: string; value: number | null }> = {};
    for (const a of ass) {
      const s = data.mySubs[a.id];
      myMap[a.id] = { status: (s?.status as string) ?? "missing", value: s?.value ?? null };
    }
    const st = moduleStats({ assessments: ass.map((a) => ({ id: a.id, kind: a.kind, maxScore: Number(a.maxScore) })), mySubs: myMap as never }, m.examWeight);
    const shown = st.avg ?? st.cc;
    let hint = t(lang, "addTd");
    if (st.avg != null) hint = st.avg >= 10 ? t(lang, "passing") : t(lang, "below");
    else if (st.cc != null) {
      const need = st.need!;
      hint = need > 20 ? t(lang, "outOfReach") : need <= 0 ? t(lang, "already10") : `You need <b>${Math.ceil(need * 4) / 4}</b>/20 in the exam ${t(lang, "needPass")}.`;
    }
    const sim = simVals[m.id] ?? 10;
    const simAvg = st.cc != null ? st.cc * st.wCC + sim * st.wExam : null;
    return { m, ass, st, shown, hint, sim, simAvg };
  });

  const general = (() => {
    let num = 0, den = 0;
    for (const c of modCards) {
      const v = c.st.avg ?? c.st.cc;
      if (v == null) continue;
      num += v * c.m.coef; den += c.m.coef;
    }
    return den ? num / den : null;
  })();

  const next = todo[0];

  return (
    <div>
      <TopBar lang={lang} setLang={setLang} who={`${data.student.name} · ${data.class.level} ${data.class.groupName}`} onOut={signOut} />

      {todo.length ? (
        <div className="nq-card nq-hero">
          <div className="text-[30px] font-extrabold leading-none tabular">{todo.length} {todo.length === 1 ? t(lang, "toSubmit1") : t(lang, "toSubmit")}</div>
          <p className="sub mt-1 text-[13px]">Next: {modName(data.modules, next.moduleId)} · {next.name}</p>
          <button className="nq-btn w-full" style={{ marginTop: 12, color: "var(--ink)" }} onClick={() => setWizardFor(next.id)}>📷 {t(lang, "scan")}</button>
          {queueCount > 0 && <p className="sub mt-2 text-[13px]">⏳ {queueCount} queued — {t(lang, "offlineQueue")}</p>}
        </div>
      ) : (
        <div className="nq-card nq-hero">
          <div className="text-[30px] font-extrabold">✓ {t(lang, "caughtUp")}</div>
          <p className="sub text-[13px]">{t(lang, "caughtUpSub")}</p>
        </div>
      )}

      <div className="flex gap-2">
        <button className="nq-btn flex-1" onClick={() => setShowInbox(true)}>🔔 {t(lang, "notifications")} ({data.notifications.length})</button>
        <button className="nq-btn flex-1" onClick={() => setShowInstall(true)}>📲 {t(lang, "homescreen")}{isIOS() && !isStandalone() ? " •" : ""}</button>
      </div>
      <div className="mt-2 flex gap-2">
        <button className="nq-btn flex-1" onClick={enablePush}>🔔 Enable push</button>
        <div className="nq-card flex-1" style={{ margin: 0, padding: "10px 14px" }}>
          <span className="text-[12px] text-[var(--mute)]">{t(lang, "general")}</span>
          <div className="text-[22px] font-extrabold tabular">{fmt(general)}</div>
        </div>
      </div>

      <h2 className="mb-2 mt-5 text-[16px] font-bold">{t(lang, "modules")}</h2>
      {modCards.map(({ m, ass, st, shown, hint, sim, simAvg }) => (
        <div key={m.id} className="nq-card">
          <div className="flex items-center justify-between gap-2">
            <div><b>{m.name}</b> <span className="text-[13px] text-[var(--mute)]">{m.nameAr}</span>
              <div className="text-[12px] text-[var(--mute)]">{t(lang, "coef")} {m.coef} · {st.avg != null ? t(lang, "avg") : t(lang, "cc")}</div>
            </div>
            <div className="text-[30px] font-extrabold tabular">{fmt(shown)}</div>
          </div>
          <div className="nq-bar pass"><i style={{ width: `${Math.min(100, (shown || 0) * 5)}%` }} /></div>
          <p className="my-2 text-[13px] text-[var(--mute)]" dangerouslySetInnerHTML={{ __html: hint }} />
          {ass.map((a) => {
            const s = data.mySubs[a.id];
            const status = s?.status ?? "missing";
            const avg = data.averages[a.id];
            return (
              <div key={a.id} className="flex items-center justify-between gap-2 border-t py-[10px]" style={{ borderColor: "var(--line)" }}>
                <span className="text-[14px]">{a.name} {s?.value != null ? <b className="tabular">{fmt(s.value)}</b> : ""}<span className="text-[var(--mute)]">/{Number(a.maxScore)}</span>
                  {avg?.avg != null && <span className="ms-2 text-[12px] text-[var(--mute)]">· class {fmt(avg.avg)}</span>}
                </span>
                {status === "missing" || status === "disputed" ? (
                  <button className="nq-btn" style={{ minHeight: 36 }} onClick={() => setWizardFor(a.id)}>{t(lang, "add")}</button>
                ) : <Chip s={status} />}
              </div>
            );
          })}
          {st.exam == null && (
            <div className="mt-2 rounded-xl p-3" style={{ background: "var(--soft)" }}>
              <b className="text-[13px]">🧪 {t(lang, "simulator")}</b>
              <label className="mt-1 block text-[12px] text-[var(--mute)]" htmlFor={`r-${m.id}`}>{t(lang, "drag")}</label>
              <input id={`r-${m.id}`} type="range" min={0} max={20} step={0.5} value={sim} disabled={st.cc == null}
                onChange={(e) => setSimVals((p) => ({ ...p, [m.id]: Number(e.target.value) }))} className="w-full" style={{ accentColor: "var(--accent)" }} />
              <p className="text-[13px] tabular">Exam {sim} → {t(lang, "avg")} <b>{fmt(simAvg)}</b> {simAvg != null && (simAvg >= 10 ? "✓" : "· <10")}</p>
            </div>
          )}
        </div>
      ))}
      <p className="mt-2 text-[13px] text-[var(--mute)]">{t(lang, "weighting")}</p>
      <p className="mt-1 text-[12px] text-[var(--mute)]">🔒 {lang === "ar" ? "ترى نقاطك فقط + متوسط القسم." : lang === "fr" ? "Vous ne voyez que vos notes + la moyenne anonyme de la classe." : "You see only your marks + the anonymous class average."}</p>

      {wizardFor && (
        <SubmitWizard
          lang={lang}
          assessment={data.assessments.find((a) => a.id === wizardFor)!}
          moduleLabel={modName(data.modules, data.assessments.find((a) => a.id === wizardFor)!.moduleId)}
          studentName={data.student.name}
          onClose={() => setWizardFor(null)}
          onDone={(remaining: number) => { setWizardFor(null); load(); onQueue(remaining); }}
        />
      )}
      {showInbox && <InboxModal notifs={data.notifications} onClose={() => { setShowInbox(false); load(); }} />}
      {showInstall && <InstallModal lang={lang} onClose={() => setShowInstall(false)} />}
    </div>
  );
}

function modName(mods: Mod[], id: string) { return mods.find((m) => m.id === id)?.name ?? ""; }

/* ---------- submit wizard ---------- */
function SubmitWizard({ lang, assessment, moduleLabel, studentName, onClose, onDone }: {
  lang: Lang; assessment: Assess; moduleLabel: string; studentName: string;
  onClose: () => void; onDone: (queueLeft: number) => void;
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
    try { setImg(await compressImage(f)); } catch { toast("Could not read photo"); }
    setStep(2);
  };

  const key = (k: string) => {
    let v = val;
    if (k === "⌫") v = v.slice(0, -1);
    else if (k === ".") { if (!v.includes(".")) v = (v || "0") + "."; }
    else if (v.length < 5 && !/\.\d\d$/.test(v)) v = v === "0" ? k : v + k;
    setVal(v);
  };

  const send = async () => {
    setSending(true);
    const studentId = JSON.parse(localStorage.getItem("nuqta-session") || "{}").studentId;
    const payload = { assessmentId: assessment.id, studentId, value: n, photoData: img };
    try {
      const r = await fetch("/api/submissions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!r.ok) throw new Error((await r.json()).error || "send failed");
      toast("Sent ✓ Waiting for verification");
      onDone(loadQueue().length);
    } catch {
      const q: QueuedSubmit = { assessmentId: assessment.id, studentId, value: n, photoData: img, ts: Date.now() };
      enqueue(q);
      try {
        const reg = await navigator.serviceWorker?.ready;
        // @ts-expect-error bg sync
        reg?.sync?.register("nuqta-outbox").catch(() => {});
      } catch {}
      toast("⏳ Queued — will send when online");
      onDone(loadQueue().length);
    } finally { setSending(false); }
  };

  return (
    <div className="nq-modal-back" onClick={onClose}>
      <div className="nq-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <p className="text-[13px] text-[var(--mute)]">Step {step} of 3 · {moduleLabel} {assessment.name}</p>
        {step === 1 && (
          <>
            <h2 className="mt-1 text-[18px] font-extrabold">📷 {lang === "ar" ? "صوّر ورقتك" : lang === "fr" ? "Photographiez votre copie" : "Photograph your paper"}</h2>
            <label className="nq-drop mt-3">📷<br />{lang === "ar" ? "اضغط لفتح الكاميرا" : lang === "fr" ? "Touchez pour ouvrir l'appareil photo" : "Tap to open camera"}
              <input type="file" accept="image/*" capture="environment" onChange={(e) => pick(e.target.files?.[0])} />
            </label>
            <button className="nq-btn w-full" style={{ marginTop: 10 }} onClick={() => setStep(2)}>Use sample paper (demo)</button>
            <button className="nq-btn w-full" style={{ marginTop: 8 }} onClick={onClose}>{t(lang, "cancel")}</button>
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="mt-1 text-[18px] font-extrabold">{lang === "ar" ? "ما هي النقطة المكتوبة؟" : lang === "fr" ? "Quelle note figure dessus ?" : "What mark is on it?"}</h2>
            <div className="my-2 text-center text-[52px] font-extrabold tabular">{val || "0"}<span className="text-[16px] font-semibold text-[var(--mute)]"> / {max}</span></div>
            {val && !ok && <p className="nq-chip m">Must be 0–{max}</p>}
            <div className="nq-pad">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((k) => (
                <button key={k} className="nq-btn" onClick={() => key(k)}>{k}</button>
              ))}
            </div>
            <button className="nq-btn primary w-full" style={{ marginTop: 12 }} disabled={!ok} onClick={() => setStep(3)}>{t(lang, "continue")}</button>
            <button className="nq-btn w-full" style={{ marginTop: 8 }} onClick={() => setStep(1)}>{t(lang, "back")}</button>
          </>
        )}
        {step === 3 && (
          <>
            <h2 className="mt-1 text-[18px] font-extrabold">{lang === "ar" ? "تحقق قبل الإرسال" : lang === "fr" ? "Vérifiez avant d'envoyer" : "Check before sending"}</h2>
            <div className="mt-2">
              {img ? <img src={img} alt="Scanned paper" className="w-full rounded-[14px]" style={{ maxHeight: 300, objectFit: "contain", background: "var(--ab)" }} />
                : <div className="nq-paper" role="img" aria-label={`Sample paper ${n}`}><b>{n}</b>{studentName}<br />Exercise 1 …<br />SELECT * FROM …<br />Exercise 2 …</div>}
            </div>
            <p className="mt-3">Your mark: <b className="text-[26px] tabular">{n}</b> / {max}</p>
            <p className="text-[12px] text-[var(--mute)]">🔒 {lang === "ar" ? "الصورة دليل إلزامي." : lang === "fr" ? "La photo est la preuve obligatoire." : "Photo proof is required."}</p>
            <button className="nq-btn primary w-full" style={{ marginTop: 10 }} disabled={sending} onClick={send}>{sending ? "…" : `✓ ${t(lang, "send")}`}</button>
            <button className="nq-btn w-full" style={{ marginTop: 8 }} onClick={() => setStep(2)}>{t(lang, "back")}</button>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- inbox + install ---------- */
function InboxModal({ notifs, onClose }: { notifs: Notif[]; onClose: () => void }) {
  useEffect(() => {
    const ids = notifs.filter((n) => !n.read).map((n) => n.id);
    if (ids.length) fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) }).catch(() => {});
  }, [notifs]);
  return (
    <div className="nq-modal-back" onClick={onClose}>
      <div className="nq-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h2 className="text-[18px] font-extrabold">🔔 Notifications</h2>
        {notifs.length === 0 && <p className="mt-2 text-[14px]">Nothing yet.</p>}
        {notifs.map((n) => (
          <div key={n.id} className="border-t py-2" style={{ borderColor: "var(--line)" }}>
            <b className="text-[14px]">{n.title}</b>
            <p className="text-[13px] text-[var(--mute)]">{n.body}</p>
          </div>
        ))}
        <button className="nq-btn w-full" style={{ marginTop: 10 }} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function InstallModal({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const ios = isIOS();
  return (
    <div className="nq-modal-back" onClick={onClose}>
      <div className="nq-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h2 className="text-[18px] font-extrabold">📲 {t(lang, "homescreen")}</h2>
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
        <p className="mt-2 text-[13px] text-[var(--mute)]">
          {lang === "ar" ? "بدون التثبيت، لن تصل تنبيهات iPhone. سنرسل أيضًا تذكيرًا في مجموعة القسم." : lang === "fr" ? "Sans installation, l'iPhone ne reçoit pas les push. Un texte de rappel pour le groupe de classe est prévu en secours." : "Without installing, iPhone gets no push. A copy-paste reminder for the class group chat is the backup."}
        </p>
        <button className="nq-btn primary w-full" style={{ marginTop: 10 }} onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}

/* ---------- teacher ---------- */
function TeacherScreen({ lang, setLang, classId, signOut }: { lang: Lang; setLang: (l: Lang) => void; classId: string; signOut: () => void }) {
  const [data, setData] = useState<{
    class: Cls; modules: Mod[]; students: { id: string; name: string }[];
    assessments: Assess[];
    grid: Record<string, { status: string; value: number | null; hasPhoto: boolean; id: string }>;
    stats: { id: string; done: number; expected: number; avg: number | null; pending: number; missing: number; ageDays: number; autoDue: boolean }[];
    pendingQueue: { id: string; assessmentId: string; studentId: string; value: number | null; photo: string | null; studentName: string; assessment: Assess }[];
  } | null>(null);
  const [modTab, setModTab] = useState<string | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [nudging, setNudging] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/teacher/board?classId=${classId}`, { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setData(j);
      if (!modTab && j.modules?.[0]) setModTab(j.modules[1]?.id ?? j.modules[0].id);
    } catch {}
  }, [classId, modTab]);

  useEffect(() => { load(); const id = setInterval(load, 5000); return () => clearInterval(id); }, [load]);

  const decide = async (id: string, action: "verify" | "dispute" | "absent" | "clear") => {
    await fetch("/api/submissions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) });
    await load();
    // advance to next pending
    if (data && (action === "verify" || action === "dispute")) {
      const q = data.pendingQueue.filter((x) => x.id !== id);
      if (q.length) setReviewId(q[0].id);
      else { setReviewId(null); toast("Review queue is empty ✓"); }
    }
  };

  const nudge = async () => {
    setNudging(true);
    try {
      const r = await fetch("/api/nudge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classId, moduleId: modTab }) });
      const j = await r.json();
      toast(`🔔 Reminder sent to ${j.studentsNotified} students`);
      // try local push ping if allowed
      if ("Notification" in window && Notification.permission === "granted") {
        try { new Notification("Nuqta · reminder sent", { body: `${j.studentsNotified} students nudged` }); } catch {}
      }
    } catch { toast("Nudge failed"); }
    finally { setNudging(false); load(); }
  };

  const copyReminder = async () => {
    const mod = data?.modules.find((m) => m.id === modTab);
    const text = `Nuqta · ${data?.class.code} — Please add your ${mod?.name ?? ""} marks with photo proof. Open Nuqta → scan → type the mark.`;
    try { await navigator.clipboard.writeText(text); toast("Copied — paste it in the class group ✓"); }
    catch { toast(text); }
  };

  if (!data) return <div className="nq-card mt-10 text-center">Loading live board…</div>;
  const modAssess = data.assessments.filter((a) => a.moduleId === modTab);
  const totalPending = data.pendingQueue.length;
  const totalMissing = data.stats.filter((s) => modAssess.some((a) => a.id === s.id)).reduce((x, s) => x + s.missing, 0);

  return (
    <div style={{ maxWidth: 980, margin: "0 auto" }}>
      <TopBar lang={lang} setLang={setLang} who={`${data.class.teacherName}`} onOut={signOut} />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-extrabold">{data.class.level} {data.class.name} · {data.class.groupName}</h1>
          <p className="text-[13px] text-[var(--mute)]"><span style={{ color: "var(--v)" }}>●</span> Live · class code <b className="tabular">{data.class.code}</b> · {data.students.length} students</p>
        </div>
        <button className="nq-btn primary" onClick={() => setShowNew(true)}>+ {t(lang, "newAssess")}</button>
      </div>

      <div className="nq-seg" style={{ flexWrap: "wrap" }}>
        {data.modules.map((m) => (
          <button key={m.id} className={m.id === modTab ? "on" : ""} aria-pressed={m.id === modTab} onClick={() => setModTab(m.id)}>{m.name}</button>
        ))}
      </div>

      <div className="grid gap-2 md:grid-cols-3" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 10 }}>
        {modAssess.map((a) => {
          const st = data.stats.find((s) => s.id === a.id)!;
          return (
            <div key={a.id} className="nq-card" style={{ margin: 0 }}>
              <b>{a.name}</b> <span className="text-[13px] text-[var(--mute)]">/ {Number(a.maxScore)}</span>
              {st.autoDue && st.missing > 0 && <span className="nq-chip p ms-2">⏰ {st.ageDays}d · auto-due</span>}
              <div className="text-[26px] font-extrabold tabular">{st.done}/{st.expected}</div>
              <div className="text-[12px] text-[var(--mute)]">{t(lang, "submitted")} · {t(lang, "verifiedAvg")} {fmt(st.avg)}</div>
              <div className="nq-bar"><i style={{ width: `${st.expected ? (st.done / st.expected) * 100 : 0}%` }} /></div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button className="nq-btn primary" disabled={!totalPending} onClick={() => setReviewId(data.pendingQueue[0]?.id)}>✓ {t(lang, "review")} ({totalPending})</button>
        <button className="nq-btn" disabled={!totalMissing || nudging} onClick={nudge}>🔔 {t(lang, "nudge")} ({totalMissing})</button>
        <button className="nq-btn" onClick={copyReminder}>📋 {t(lang, "copyReminder")}</button>
      </div>
      <p className="mt-1 text-[12px] text-[var(--mute)]">Auto reminders after 2 and 5 days · absent students are skipped · backup: copy-paste text for the group chat.</p>

      <h2 className="mb-2 mt-4 text-[16px] font-bold">{data.modules.find((m) => m.id === modTab)?.name} marks</h2>
      <div className="nq-scroll">
        <table className="nq-table">
          <thead><tr><th>Student</th>{modAssess.map((a) => <th key={a.id}>{a.name}</th>)}</tr></thead>
          <tbody>
            {data.students.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                {modAssess.map((a) => {
                  const c = data.grid[`${a.id}:${s.id}`];
                  const st = c?.status ?? "missing";
                  const meta = STATUS_META[st] ?? STATUS_META.missing;
                  const cls = st === "verified" ? "v" : st === "pending" ? "p" : st === "absent" ? "a" : "d";
                  return (
                    <td key={a.id}>
                      <button className={`nq-cell ${st === "verified" ? "v" : st === "pending" ? "p" : st === "absent" ? "a" : st === "disputed" ? "d" : "m"}`}
                        aria-label={`${s.name}, ${a.name}: ${meta.label}`}
                        onClick={() => c && setReviewId(c.id)}>
                        {meta.icon} {c?.value != null ? fmt(c.value) : st === "absent" ? "Abs" : ""}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[13px] text-[var(--mute)]">✓ verified · ◔ pending · ! missing · ✕ rejected · – absent. Tap a cell for proof.</p>

      {reviewId && (
        <ReviewModal
          key={reviewId}
          submissionId={reviewId}
          queue={data.pendingQueue}
          students={data.students}
          assessments={data.assessments}
          modules={data.modules}
          onClose={() => setReviewId(null)}
          onDecide={decide}
          onNext={(id) => setReviewId(id)}
        />
      )}
      {showNew && <NewAssessModal classId={classId} modules={data.modules} current={modTab} onClose={() => setShowNew(false)} onDone={() => { setShowNew(false); load(); }} />}
    </div>
  );
}

/* ---------- review ---------- */
function ReviewModal({ submissionId, queue, students, assessments, modules, onClose, onDecide, onNext }: {
  submissionId: string;
  queue: { id: string; assessmentId: string; studentId: string; value: number | null; photo: string | null }[];
  students: { id: string; name: string }[];
  assessments: Assess[];
  modules: Mod[];
  onClose: () => void; onDecide: (id: string, a: "verify" | "dispute" | "absent" | "clear") => void;
  onNext: (id: string) => void;
}) {
  const [detail, setDetail] = useState<{ status: string; typedValue: string | null; photoData: string | null; assessmentId?: string; studentId?: string } | null>(null);
  useEffect(() => {
    fetch(`/api/submissions?id=${submissionId}`).then((r) => r.json()).then((j) => setDetail({
      status: j.submission.status, typedValue: j.submission.typedValue, photoData: j.submission.photoData,
      assessmentId: j.submission.assessmentId, studentId: j.submission.studentId,
    })).catch(() => {});
  }, [submissionId]);

  const qItem = queue.find((x) => x.id === submissionId);
  const subId = submissionId;

  const effAssessId = qItem?.assessmentId ?? detail?.assessmentId;
  const effStudentId = qItem ? (qItem as { studentId: string }).studentId : detail?.studentId;
  const studentName = students.find((s) => s.id === effStudentId)?.name ?? (qItem ? "?" : "Student");
  const assess = assessments.find((a) => a.id === effAssessId) ?? assessments[0];
  const value = qItem?.value ?? (detail?.typedValue != null ? Number(detail.typedValue) : null);
  const photo = qItem?.photo ?? detail?.photoData ?? null;
  const status = detail?.status ?? "pending";
  const idx = queue.findIndex((x) => x.id === submissionId);

  return (
    <div className="nq-modal-back" onClick={onClose}>
      <div className="nq-modal" style={{ width: "min(560px,100%)" }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <p className="text-[13px] text-[var(--mute)]">{assess ? `${modules.find((m) => m.id === assess.moduleId)?.name} · ${assess.name}` : ""} {queue.length > 1 ? `· ${idx + 1}/${queue.length}` : ""}</p>
        <h2 className="mt-1 flex items-center gap-2 text-[18px] font-extrabold">{studentName} <Chip s={status} /></h2>
        <div className="mt-2">
          {photo ? <img src={photo} alt={`Paper of ${studentName}`} className="w-full rounded-[14px]" style={{ maxHeight: "46vh", objectFit: "contain", background: "#111" }} />
            : <div className="nq-paper"><b>{value ?? "?"}</b>{studentName}<br />Exercise 1 …<br />photo missing (demo paper)</div>}
        </div>
        {value != null && <p className="mt-2">Student typed: <b className="text-[26px] tabular">{fmt(value)}</b> / {assess ? Number(assess.maxScore) : 20}</p>}
        {value == null && !photo && <p className="mt-2 text-[13px] text-[var(--mute)]">No paper submitted yet.</p>}
        {value != null ? (
          <div className="mt-2 grid grid-cols-2 gap-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button className="nq-btn primary" onClick={() => onDecide(subId, "verify")}>✓ Approve</button>
            <button className="nq-btn" onClick={() => onDecide(subId, "dispute")}>✕ Reject + ask again</button>
          </div>
        ) : (
          <button className="nq-btn w-full" style={{ marginTop: 8 }} onClick={() => onDecide(subId, status === "absent" ? "clear" : "absent")}>
            {status === "absent" ? "Remove absence" : "Mark as absent"}
          </button>
        )}
        <div className="mt-2 flex gap-2">
          {value != null && <button className="nq-btn flex-1" onClick={() => onDecide(subId, "absent")}>Mark absent</button>}
          <button className="nq-btn flex-1" disabled={queue.length < 2} onClick={() => { const n = queue[(idx + 1) % queue.length]; if (n) onNext(n.id); }}>Next →</button>
        </div>
        <button className="nq-btn w-full" style={{ marginTop: 8 }} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function NewAssessModal({ classId, modules, current, onClose, onDone }: { classId: string; modules: Mod[]; current: string | null; onClose: () => void; onDone: () => void }) {
  const [mod, setMod] = useState(current ?? modules[0]?.id);
  const [kind, setKind] = useState("Interro");
  const [name, setName] = useState("Interro 2");
  const [max, setMax] = useState(20);
  const [busy, setBusy] = useState(false);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/assessments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classId, moduleId: mod, kind, name, maxScore: max }) });
      const j = await r.json();
      if (!r.ok) return toast(j.error || "Failed");
      toast(`Created ✓ Class notified (${j.notified})`);
      onDone();
    } catch { toast("Network error"); }
    finally { setBusy(false); }
  };
  return (
    <div className="nq-modal-back" onClick={onClose}>
      <div className="nq-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h2 className="text-[18px] font-extrabold">+ New assessment</h2>
        <form onSubmit={create}>
          <label className="mb-1 mt-3 block text-[13px] text-[var(--mute)]">Module</label>
          <select className="nq-select" value={mod} onChange={(e) => setMod(e.target.value)}>{modules.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          <label className="mb-1 mt-3 block text-[13px] text-[var(--mute)]">Type</label>
          <select className="nq-select" value={kind} onChange={(e) => setKind(e.target.value)}><option>TD</option><option>Interro</option><option>Exam</option></select>
          <label className="mb-1 mt-3 block text-[13px] text-[var(--mute)]">Name</label>
          <input className="nq-input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={24} />
          <label className="mb-1 mt-3 block text-[13px] text-[var(--mute)]">Out of</label>
          <input className="nq-input" type="number" min={1} max={100} value={max} onChange={(e) => setMax(Number(e.target.value))} required />
          <button className="nq-btn primary w-full" style={{ marginTop: 12 }} disabled={busy}>{busy ? "…" : "Create and notify class"}</button>
        </form>
        <button className="nq-btn w-full" style={{ marginTop: 8 }} onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

export function LangSwitchNote() { return null; }
void STR;
