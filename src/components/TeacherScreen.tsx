"use client";

import { useCallback, useEffect, useState } from "react";
import { fmt } from "@/lib/calc";
import { t, type Lang } from "@/lib/i18n";
import type { Assess, Cls, Mod, SessionUserInfo } from "@/lib/types";
import { Chip, STATUS_META, TopBar, subscribeToPush, toast } from "@/components/bits";

interface BoardData {
  class: Cls;
  modules: Mod[];
  students: { id: string; name: string }[];
  pendingEnrollments: { id: string; name: string; email: string; createdAt: string }[];
  assessments: Assess[];
  grid: Record<string, { status: string; value: number | null; hasPhoto: boolean; id: string }>;
  stats: { id: string; done: number; expected: number; avg: number | null; pending: number; missing: number; ageDays: number; autoDue: boolean }[];
  pendingQueue: { id: string; assessmentId: string; studentId: string; value: number | null; photo: string | null; studentName: string; assessment: Assess }[];
}

export default function TeacherScreen({
  lang,
  setLang,
  user,
  signOut,
}: {
  lang: Lang;
  setLang: (l: Lang) => void;
  user: SessionUserInfo;
  signOut: () => void;
}) {
  const [boot, setBoot] = useState<{ class: Cls | null } | null>(null);
  const [code, setCode] = useState("DB-01");
  const [name, setName] = useState("");
  const [level, setLevel] = useState("L2");
  const [groupName, setGroupName] = useState("");
  const [busy, setBusy] = useState(false);

  const loadBoot = useCallback(async () => {
    try {
      const r = await fetch("/api/classes");
      if (!r.ok) return;
      setBoot(await r.json());
    } catch {}
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch on mount is intentional
    loadBoot();
  }, [loadBoot]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, name, level, groupName }),
      });
      const j = await r.json();
      if (!r.ok) return toast(j.error || "Could not create class");
      toast("Class created ✓");
      loadBoot();
    } catch {
      toast("Network error — try again");
    } finally {
      setBusy(false);
    }
  };

  if (!boot) return <div className="nq-card mt-10 text-center">…</div>;

  if (!boot.class) {
    return (
      <div>
        <TopBar lang={lang} setLang={setLang} who={user.name} onOut={signOut} />
        <h1 className="text-[22px] font-extrabold">Create your class</h1>
        <form className="nq-card mt-3" onSubmit={create}>
          <label className="mb-1 block text-[13px] text-[var(--text-muted)]" htmlFor="cc">
            Class code
          </label>
          <input id="cc" className="nq-input tabular" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required style={{ letterSpacing: 1 }} />
          <label className="mb-1 mt-3 block text-[13px] text-[var(--text-muted)]" htmlFor="cn">
            Class name
          </label>
          <input id="cn" className="nq-input" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Computer Science" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[13px] text-[var(--text-muted)]" htmlFor="cl">
                Level
              </label>
              <input id="cl" className="nq-input" value={level} onChange={(e) => setLevel(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-[13px] text-[var(--text-muted)]" htmlFor="cg">
                Group
              </label>
              <input id="cg" className="nq-input" value={groupName} onChange={(e) => setGroupName(e.target.value)} required placeholder="G3" />
            </div>
          </div>
          <button className="nq-btn primary w-full" style={{ marginTop: 14 }} disabled={busy}>
            {busy ? "…" : "Create class"}
          </button>
        </form>
      </div>
    );
  }

  if (boot.class.ownerUserId !== user.id) {
    return (
      <div>
        <TopBar lang={lang} setLang={setLang} who={user.name} onOut={signOut} />
        <div className="nq-card mt-10 text-center">
          <b>Teacher registration is closed</b>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            A class already exists and is owned by another teacher account.
          </p>
        </div>
      </div>
    );
  }

  return <Board lang={lang} setLang={setLang} user={user} signOut={signOut} />;
}

function Board({
  lang,
  setLang,
  user,
  signOut,
}: {
  lang: Lang;
  setLang: (l: Lang) => void;
  user: SessionUserInfo;
  signOut: () => void;
}) {
  const [data, setData] = useState<BoardData | null>(null);
  const [modTab, setModTab] = useState<string | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [nudging, setNudging] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/teacher/board", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as BoardData;
      setData(j);
      setModTab((cur) => cur ?? j.modules[0]?.id ?? null);
    } catch {}
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial poll fetch is intentional
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  const decide = async (id: string, action: "verify" | "dispute" | "absent" | "clear") => {
    const r = await fetch("/api/submissions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      toast(j.error || "Action failed — mark was NOT updated");
      return;
    }
    await load();
    if (data && (action === "verify" || action === "dispute")) {
      const q = data.pendingQueue.filter((x) => x.id !== id);
      if (q.length) setReviewId(q[0].id);
      else {
        setReviewId(null);
        toast("Review queue is empty ✓");
      }
    }
  };

  const decideEnrollment = async (enrollmentId: string, decision: "approve" | "reject") => {
    const r = await fetch("/api/teacher/enrollments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enrollmentId, decision }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return toast(j.error || "Could not update enrollment");
    toast(decision === "approve" ? "Student approved ✓" : "Request declined");
    load();
  };

  const nudge = async () => {
    setNudging(true);
    try {
      const r = await fetch("/api/nudge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId: modTab }),
      });
      const j = await r.json();
      if (!r.ok) return toast(j.error || "Nudge failed — no reminders sent");
      toast(`🔔 Reminder sent to ${j.studentsNotified} students`);
      if ("Notification" in window && Notification.permission === "granted") {
        try {
          new Notification("Nuqta · reminder sent", { body: `${j.studentsNotified} students nudged` });
        } catch {}
      }
    } catch {
      toast("Nudge failed");
    } finally {
      setNudging(false);
      load();
    }
  };

  const copyReminder = async () => {
    const mod = data?.modules.find((m) => m.id === modTab);
    const text = `Nuqta · ${data?.class.code} — Please add your ${mod?.name ?? ""} marks with photo proof. Open Nuqta → scan → type the mark.`;
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied — paste it in the class group ✓");
    } catch {
      toast(text);
    }
  };

  if (!data) return <div className="nq-card mt-10 text-center">Loading live board…</div>;
  const modAssess = data.assessments.filter((a) => a.moduleId === modTab);
  const totalPending = data.pendingQueue.length;
  const totalMissing = data.stats
    .filter((s) => modAssess.some((a) => a.id === s.id))
    .reduce((x, s) => x + s.missing, 0);

  return (
    <div>
      <TopBar lang={lang} setLang={setLang} who={user.name} onOut={signOut} />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-[22px] font-bold">
            {data.class.level} {data.class.name} · {data.class.groupName}
          </h1>
          <p className="text-[13px] text-[var(--text-muted)]">
            <span style={{ color: "var(--verified)" }}>●</span> Live · class code{" "}
            <b className="tabular">{data.class.code}</b> · {data.students.length} students
          </p>
        </div>
        <button className="nq-btn" onClick={() => void subscribeToPush()}>
          🔔 Enable push
        </button>
      </div>

      <div className="nq-toolbar">
        <button
          className="nq-btn primary"
          disabled={!totalPending}
          onClick={() => setReviewId(data.pendingQueue[0]?.id)}
        >
          ✓ {t(lang, "review")} ({totalPending})
        </button>
        <button className="nq-btn" disabled={!totalMissing || nudging} onClick={nudge}>
          🔔 {t(lang, "nudge")} ({totalMissing})
        </button>
        <button className="nq-btn" onClick={copyReminder}>
          📋 {t(lang, "copyReminder")}
        </button>
        <a className="nq-btn" href="/api/teacher/export" style={{ textDecoration: "none" }}>
          📥 Download XLSX
        </a>
        <button className="nq-btn" onClick={() => setShowNew(true)}>
          + {t(lang, "newAssess")}
        </button>
        <span className="hidden text-[12px] text-[var(--text-muted)] md:inline">
          Auto reminders after 2 and 5 days · absent students are skipped · backup: copy-paste text for the group chat.
        </span>
      </div>

      {data.pendingEnrollments.length > 0 && (
        <div className="nq-card mt-3">
          <b>⏳ Pending join requests ({data.pendingEnrollments.length})</b>
          {data.pendingEnrollments.map((e) => (
            <div
              key={e.id}
              className="flex items-center justify-between gap-2 border-t py-[10px]"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="text-[14px]">
                {e.name} <span className="text-[var(--text-muted)]">{e.email}</span>
              </span>
              <span className="flex gap-2">
                <button className="nq-btn primary" style={{ minHeight: 36 }} onClick={() => decideEnrollment(e.id, "approve")}>
                  ✓ Approve
                </button>
                <button className="nq-btn" style={{ minHeight: 36 }} onClick={() => decideEnrollment(e.id, "reject")}>
                  ✕ Reject
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      <ModuleManager modules={data.modules} onChanged={load} />

      <div className="nq-seg" style={{ flexWrap: "wrap" }}>
        {data.modules.map((m) => (
          <button
            key={m.id}
            className={m.id === modTab ? "on" : ""}
            aria-pressed={m.id === modTab}
            onClick={() => setModTab(m.id)}
          >
            {m.name}
          </button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 10 }}>
        {modAssess.map((a) => {
          const st = data.stats.find((s) => s.id === a.id)!;
          return (
            <div key={a.id} className="nq-card" style={{ margin: 0 }}>
              <b>{a.name}</b> <span className="text-[13px] text-[var(--text-muted)]">/ {Number(a.maxScore)}</span>
              {st.autoDue && st.missing > 0 && (
                <span className="nq-chip p ms-2">⏰ {st.ageDays}d · auto-due</span>
              )}
              <div className="font-display text-[26px] font-bold tabular">
                {st.done}/{st.expected}
              </div>
              <div className="text-[12px] text-[var(--text-muted)]">
                {t(lang, "submitted")} · {t(lang, "verifiedAvg")} {fmt(st.avg)}
              </div>
              <div className="nq-bar">
                <i style={{ width: `${st.expected ? (st.done / st.expected) * 100 : 0}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="mb-2 mt-4 text-[16px] font-bold">
        {data.modules.find((m) => m.id === modTab)?.name} marks
      </h2>
      <div className="nq-scroll">
        <table className="nq-table">
          <thead>
            <tr>
              <th>Student</th>
              {modAssess.map((a) => (
                <th key={a.id}>{a.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.students.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                {modAssess.map((a) => {
                  const c = data.grid[`${a.id}:${s.id}`];
                  const st = c?.status ?? "missing";
                  const meta = STATUS_META[st] ?? STATUS_META.missing;
                  return (
                    <td key={a.id}>
                      <button
                        className={`nq-cell ${st === "verified" ? "v" : st === "pending" ? "p" : st === "absent" ? "a" : st === "disputed" ? "d" : "m"}`}
                        aria-label={`${s.name}, ${a.name}: ${meta.label}`}
                        onClick={() => c && setReviewId(c.id)}
                      >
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
      <p className="mt-2 text-[13px] text-[var(--text-muted)]">
        ✓ verified · ◔ pending · ! missing · ✕ rejected · – absent. Tap a cell for proof.
      </p>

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
      {showNew && (
        <NewAssessModal
          modules={data.modules}
          current={modTab}
          onClose={() => setShowNew(false)}
          onDone={() => {
            setShowNew(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function ModuleManager({ modules, onChanged }: { modules: Mod[]; onChanged: () => void }) {
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [coef, setCoef] = useState(1);
  const [examWeight, setExamWeight] = useState(60);
  const [busy, setBusy] = useState(false);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/modules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, nameAr, coef, examWeight }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return toast(j.error || "Could not create module");
      toast("Module created ✓");
      setName("");
      setNameAr("");
      onChanged();
    } catch {
      toast("Network error");
    } finally {
      setBusy(false);
    }
  };

  const [open, setOpen] = useState(true);
  return (
    <div className="nq-card mt-3">
      <button
        className="nq-btn"
        style={{ minHeight: 36, padding: "6px 10px" }}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <b>Modules</b> {open ? "▾" : "▸"}
      </button>
      {open && (
        <>
      <p className="mt-1 text-[12px] text-[var(--text-muted)]">Create, rename, and set coefficients. Exam weight = % of the exam in the module average.</p>
      {modules.map((m) => (
        <ModuleRow key={`${m.id}-${m.name}-${m.coef}-${m.examWeight}`} mod={m} onChanged={onChanged} />
      ))}
      <form onSubmit={create} className="mt-3 grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))" }}>
        <div>
          <label className="mb-1 block text-[13px] text-[var(--text-muted)]" htmlFor="mod-name" title="Name shown to students and on the board (e.g. Algorithms)">
            <span aria-hidden="true">📚</span> Module name
          </label>
          <input id="mod-name" className="nq-input" placeholder="New module name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label className="mb-1 block text-[13px] text-[var(--text-muted)]" htmlFor="mod-name-ar" title="Optional Arabic translation shown next to the module name">
            <span aria-hidden="true">ع</span> Arabic name (optional)
          </label>
          <input id="mod-name-ar" className="nq-input" placeholder="الاسم بالعربية (اختياري)" value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-[13px] text-[var(--text-muted)]" htmlFor="mod-coef" title="How much this module counts in the general average (e.g. 3)">
            <span aria-hidden="true">⚖️</span> Coefficient
          </label>
          <input id="mod-coef" className="nq-input" type="number" min={1} max={20} value={coef} onChange={(e) => setCoef(Number(e.target.value))} />
        </div>
        <div>
          <label className="mb-1 block text-[13px] text-[var(--text-muted)]" htmlFor="mod-exam-weight" title="Share of the exam in the module average; the rest is TD + interro (default 60%)">
            <span aria-hidden="true">🎯</span> Exam weight %
          </label>
          <input id="mod-exam-weight" className="nq-input" type="number" min={0} max={100} value={examWeight} onChange={(e) => setExamWeight(Number(e.target.value))} />
        </div>
        <button className="nq-btn primary" disabled={busy}>
          {busy ? "…" : "+ Add module"}
        </button>
      </form>
        </>
      )}
    </div>
  );
}

function ModuleRow({ mod, onChanged }: { mod: Mod; onChanged: () => void }) {
  const [name, setName] = useState(mod.name);
  const [nameAr, setNameAr] = useState(mod.nameAr);
  const [coef, setCoef] = useState(mod.coef);
  const [examWeight, setExamWeight] = useState(mod.examWeight);

  const save = async () => {
    const r = await fetch("/api/modules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: mod.id, name, nameAr, coef, examWeight }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return toast(j.error || "Could not save module");
    toast("Module saved ✓");
    onChanged();
  };

  const remove = async () => {
    const r = await fetch("/api/modules", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: mod.id }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return toast(j.error || "Could not delete module");
    toast("Module deleted");
    onChanged();
  };

  return (
    <div className="mt-2 flex flex-wrap items-end gap-2 border-t py-2" style={{ borderColor: "var(--border)" }}>
      <div>
        <label className="nq-field-label" htmlFor={`mod-${mod.id}-name`}>Module name</label>
        <input id={`mod-${mod.id}-name`} className="nq-input" style={{ width: 180 }} placeholder="Module name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="nq-field-label" htmlFor={`mod-${mod.id}-name-ar`}>Arabic name</label>
        <input id={`mod-${mod.id}-name-ar`} className="nq-input" style={{ width: 150 }} placeholder="Arabic name" value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
      </div>
      <div>
        <label className="nq-field-label" htmlFor={`mod-${mod.id}-coef`}>Coefficient</label>
        <input id={`mod-${mod.id}-coef`} className="nq-input" style={{ width: 84 }} type="number" min={1} max={20} value={coef} onChange={(e) => setCoef(Number(e.target.value))} />
      </div>
      <div>
        <label className="nq-field-label" htmlFor={`mod-${mod.id}-exam`}>Exam weight %</label>
        <input id={`mod-${mod.id}-exam`} className="nq-input" style={{ width: 92 }} type="number" min={0} max={100} value={examWeight} onChange={(e) => setExamWeight(Number(e.target.value))} />
      </div>
      <button className="nq-btn" style={{ minHeight: 36 }} onClick={save}>
        Save
      </button>
      <button className="nq-btn" style={{ minHeight: 36 }} onClick={remove}>
        Delete
      </button>
    </div>
  );
}

function ReviewModal({
  submissionId,
  queue,
  students,
  assessments,
  modules,
  onClose,
  onDecide,
  onNext,
}: {
  submissionId: string;
  queue: BoardData["pendingQueue"];
  students: BoardData["students"];
  assessments: Assess[];
  modules: Mod[];
  onClose: () => void;
  onDecide: (id: string, a: "verify" | "dispute" | "absent" | "clear") => void;
  onNext: (id: string) => void;
}) {
  const [detail, setDetail] = useState<{ status: string; typedValue: string | null; photoData: string | null; assessmentId?: string; studentId?: string } | null>(null);
  useEffect(() => {
    fetch(`/api/submissions?id=${submissionId}`)
      .then((r) => r.json())
      .then((j) =>
        setDetail({
          status: j.submission.status,
          typedValue: j.submission.typedValue,
          photoData: j.submission.photoData,
          assessmentId: j.submission.assessmentId,
          studentId: j.submission.studentId,
        })
      )
      .catch(() => {});
  }, [submissionId]);

  const qItem = queue.find((x) => x.id === submissionId);
  const effAssessId = qItem?.assessmentId ?? detail?.assessmentId;
  const effStudentId = qItem?.studentId ?? detail?.studentId;
  const studentName = students.find((s) => s.id === effStudentId)?.name ?? "Student";
  const assess = assessments.find((a) => a.id === effAssessId) ?? assessments[0];
  const value = qItem?.value ?? (detail?.typedValue != null ? Number(detail.typedValue) : null);
  const photo = qItem?.photo ?? detail?.photoData ?? null;
  const status = detail?.status ?? "pending";
  const idx = queue.findIndex((x) => x.id === submissionId);

  return (
    <div className="nq-modal-back" onClick={onClose}>
      <div className="nq-modal" style={{ width: "min(560px,100%)" }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <p className="text-[13px] text-[var(--text-muted)]">
          {assess ? `${modules.find((m) => m.id === assess.moduleId)?.name} · ${assess.name}` : ""}{" "}
          {queue.length > 1 ? `· ${idx + 1}/${queue.length}` : ""}
        </p>
        <h2 className="mt-1 flex items-center gap-2 text-[18px] font-extrabold">
          {studentName} <Chip s={status} />
        </h2>
        <div className="mt-2">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={`Paper of ${studentName}`} className="w-full rounded-[14px]" style={{ maxHeight: "46vh", objectFit: "contain", background: "#111" }} />
          ) : (
            <p className="text-[13px] text-[var(--text-muted)]">No photo attached.</p>
          )}
        </div>
        {value != null && (
          <p className="mt-2">
            Student typed: <b className="text-[26px] tabular">{fmt(value)}</b> / {assess ? Number(assess.maxScore) : 20}
          </p>
        )}
        {value == null && !photo && <p className="mt-2 text-[13px] text-[var(--text-muted)]">No paper submitted yet.</p>}
        {value != null ? (
          <div className="mt-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button className="nq-btn primary" onClick={() => onDecide(submissionId, "verify")}>
              ✓ Approve
            </button>
            <button className="nq-btn" onClick={() => onDecide(submissionId, "dispute")}>
              ✕ Reject + ask again
            </button>
          </div>
        ) : (
          <button
            className="nq-btn w-full"
            style={{ marginTop: 8 }}
            onClick={() => onDecide(submissionId, status === "absent" ? "clear" : "absent")}
          >
            {status === "absent" ? "Remove absence" : "Mark as absent"}
          </button>
        )}
        <div className="mt-2 flex gap-2">
          {value != null && (
            <button className="nq-btn flex-1" onClick={() => onDecide(submissionId, "absent")}>
              Mark absent
            </button>
          )}
          <button
            className="nq-btn flex-1"
            disabled={queue.length < 2}
            onClick={() => {
              const n = queue[(idx + 1) % queue.length];
              if (n) onNext(n.id);
            }}
          >
            Next →
          </button>
        </div>
        <button className="nq-btn w-full" style={{ marginTop: 8 }} onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

function NewAssessModal({
  modules,
  current,
  onClose,
  onDone,
}: {
  modules: Mod[];
  current: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [mod, setMod] = useState(current ?? modules[0]?.id);
  const [kind, setKind] = useState("Interro");
  const [name, setName] = useState("Interro 2");
  const [max, setMax] = useState(20);
  const [busy, setBusy] = useState(false);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/assessments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId: mod, kind, name, maxScore: max }),
      });
      const j = await r.json();
      if (!r.ok) return toast(j.error || "Failed");
      toast(`Created ✓ Class notified (${j.notified})`);
      onDone();
    } catch {
      toast("Network error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="nq-modal-back" onClick={onClose}>
      <div className="nq-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h2 className="text-[18px] font-extrabold">+ New assessment</h2>
        <form onSubmit={create}>
          <label className="mb-1 mt-3 block text-[13px] text-[var(--text-muted)]" htmlFor="na-module">Module</label>
          <select id="na-module" className="nq-select" value={mod} onChange={(e) => setMod(e.target.value)}>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <label className="mb-1 mt-3 block text-[13px] text-[var(--text-muted)]" htmlFor="na-kind">Type</label>
          <select id="na-kind" className="nq-select" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option>TD</option>
            <option>Interro</option>
            <option>Exam</option>
          </select>
          <label className="mb-1 mt-3 block text-[13px] text-[var(--text-muted)]" htmlFor="na-name">Name</label>
          <input id="na-name" className="nq-input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={24} />
          <label className="mb-1 mt-3 block text-[13px] text-[var(--text-muted)]" htmlFor="na-max">Out of</label>
          <input id="na-max" className="nq-input" type="number" min={1} max={100} value={max} onChange={(e) => setMax(Number(e.target.value))} required />
          <button className="nq-btn primary w-full" style={{ marginTop: 12 }} disabled={busy}>
            {busy ? "…" : "Create and notify class"}
          </button>
        </form>
        <button className="nq-btn w-full" style={{ marginTop: 8 }} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
