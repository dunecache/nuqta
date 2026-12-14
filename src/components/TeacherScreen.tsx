"use client";

import { useCallback, useEffect, useState } from "react";
import { fmt } from "@/lib/calc";
import { t, type Lang } from "@/lib/i18n";
import type { Assess, Cls, Mod, SessionUserInfo } from "@/lib/types";
import { Chip, STATUS_META, TopBar, subscribeToPush, toast } from "@/components/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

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

  if (!boot)
    return (
      <Card className="mt-10 text-center">
        <CardContent>…</CardContent>
      </Card>
    );

  if (!boot.class) {
    return (
      <div>
        <TopBar lang={lang} setLang={setLang} who={user.name} onOut={signOut} />
        <h1 className="text-[22px] font-extrabold">Create your class</h1>
        <form onSubmit={create} className="mt-3">
          <Card>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="cc">Class code</FieldLabel>
                  <Input id="cc" className="tabular tracking-[1px]" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required />
                </Field>
                <Field>
                  <FieldLabel htmlFor="cn">Class name</FieldLabel>
                  <Input id="cn" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Computer Science" />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field>
                    <FieldLabel htmlFor="cl">Level</FieldLabel>
                    <Input id="cl" value={level} onChange={(e) => setLevel(e.target.value)} required />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="cg">Group</FieldLabel>
                    <Input id="cg" value={groupName} onChange={(e) => setGroupName(e.target.value)} required placeholder="G3" />
                  </Field>
                </div>
              </FieldGroup>
              <Button type="submit" className="mt-4 w-full" disabled={busy}>
                {busy ? "…" : "Create class"}
              </Button>
            </CardContent>
          </Card>
        </form>
      </div>
    );
  }

  if (boot.class.ownerUserId !== user.id) {
    return (
      <div>
        <TopBar lang={lang} setLang={setLang} who={user.name} onOut={signOut} />
        <Card className="mt-10 text-center">
          <CardContent>
            <b>Teacher registration is closed</b>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">
              A class already exists and is owned by another teacher account.
            </p>
          </CardContent>
        </Card>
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

  if (!data)
    return (
      <Card className="mt-10 text-center">
        <CardContent>Loading live board…</CardContent>
      </Card>
    );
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
        <Button variant="outline" onClick={() => void subscribeToPush()}>
          🔔 Enable push
        </Button>
      </div>

      <div className="nq-toolbar">
        <Button disabled={!totalPending} onClick={() => setReviewId(data.pendingQueue[0]?.id)}>
          ✓ {t(lang, "review")} ({totalPending})
        </Button>
        <Button variant="outline" disabled={!totalMissing || nudging} onClick={nudge}>
          🔔 {t(lang, "nudge")} ({totalMissing})
        </Button>
        <Button variant="outline" onClick={copyReminder}>
          📋 {t(lang, "copyReminder")}
        </Button>
        <Button variant="outline" asChild>
          <a href="/api/teacher/export">📥 Download XLSX</a>
        </Button>
        <Button variant="outline" onClick={() => setShowNew(true)}>
          + {t(lang, "newAssess")}
        </Button>
        <span className="hidden text-[12px] text-[var(--text-muted)] md:inline">
          Auto reminders after 2 and 5 days · absent students are skipped · backup: copy-paste text for the group chat.
        </span>
      </div>

      {data.pendingEnrollments.length > 0 && (
        <Card className="mt-3">
          <CardContent>
            <b>⏳ Pending join requests ({data.pendingEnrollments.length})</b>
            {data.pendingEnrollments.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-2 border-t border-[var(--border)] py-[10px]">
                <span className="text-[14px]">
                  {e.name} <span className="text-[var(--text-muted)]">{e.email}</span>
                </span>
                <span className="flex gap-2">
                  <Button size="sm" onClick={() => decideEnrollment(e.id, "approve")}>
                    ✓ Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => decideEnrollment(e.id, "reject")}>
                    ✕ Reject
                  </Button>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <ModuleManager modules={data.modules} onChanged={load} />

      <Tabs value={modTab ?? undefined} onValueChange={(v) => setModTab(v)} className="mb-1.5 mt-[18px]">
        <TabsList className="flex w-full justify-start overflow-x-auto">
          {data.modules.map((m) => (
            <TabsTrigger key={m.id} value={m.id} className="min-h-11 shrink-0 px-4">
              {m.name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {modAssess.map((a) => {
          const st = data.stats.find((s) => s.id === a.id)!;
          return (
            <Card key={a.id}>
              <CardContent>
                <b>{a.name}</b> <span className="text-[13px] text-[var(--text-muted)]">/ {Number(a.maxScore)}</span>
                {st.autoDue && st.missing > 0 && (
                  <Badge variant="pending" className="ms-2 font-bold">
                    ⏰ {st.ageDays}d · auto-due
                  </Badge>
                )}
                <div className="font-display text-[26px] font-bold tabular">
                  {st.done}/{st.expected}
                </div>
                <div className="text-[12px] text-[var(--text-muted)]">
                  {t(lang, "submitted")} · {t(lang, "verifiedAvg")} {fmt(st.avg)}
                </div>
                <Progress value={st.expected ? (st.done / st.expected) * 100 : 0} className="mt-2.5" />
              </CardContent>
            </Card>
          );
        })}
      </div>

      <h2 className="mb-2 mt-4 text-[16px] font-bold">
        {data.modules.find((m) => m.id === modTab)?.name} marks
      </h2>
      <Table className="nq-table">
        <TableHeader>
          <TableRow>
            <TableHead>Student</TableHead>
            {modAssess.map((a) => (
              <TableHead key={a.id}>{a.name}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.students.map((s) => (
            <TableRow key={s.id}>
              <TableCell>{s.name}</TableCell>
              {modAssess.map((a) => {
                const c = data.grid[`${a.id}:${s.id}`];
                const st = c?.status ?? "missing";
                const meta = STATUS_META[st] ?? STATUS_META.missing;
                return (
                  <TableCell key={a.id}>
                    <button
                      className={`nq-cell ${st === "verified" ? "v" : st === "pending" ? "p" : st === "absent" ? "a" : st === "disputed" ? "d" : "m"}`}
                      aria-label={`${s.name}, ${a.name}: ${meta.label}`}
                      onClick={() => c && setReviewId(c.id)}
                    >
                      {meta.icon} {c?.value != null ? fmt(c.value) : st === "absent" ? "Abs" : ""}
                    </button>
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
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
    <Card className="mt-3">
      <CardContent>
        <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <b>Modules</b> {open ? "▾" : "▸"}
        </Button>
        {open && (
          <>
            <p className="mt-1 text-[12px] text-[var(--text-muted)]">Create, rename, and set coefficients. Exam weight = % of the exam in the module average.</p>
            {modules.map((m) => (
              <ModuleRow key={`${m.id}-${m.name}-${m.coef}-${m.examWeight}`} mod={m} onChanged={onChanged} />
            ))}
            <form onSubmit={create} className="mt-3 grid grid-cols-1 items-end gap-2 min-[640px]:grid-cols-2 lg:grid-cols-5">
              <Field>
                <FieldLabel htmlFor="mod-name" title="Name shown to students and on the board (e.g. Algorithms)">
                  <span aria-hidden="true">📚</span> Module name
                </FieldLabel>
                <Input id="mod-name" placeholder="New module name" value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field>
                <FieldLabel htmlFor="mod-name-ar" title="Optional Arabic translation shown next to the module name">
                  <span aria-hidden="true">ع</span> Arabic name (optional)
                </FieldLabel>
                <Input id="mod-name-ar" placeholder="الاسم بالعربية (اختياري)" value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
              </Field>
              <Field>
                <FieldLabel htmlFor="mod-coef" title="How much this module counts in the general average (e.g. 3)">
                  <span aria-hidden="true">⚖️</span> Coefficient
                </FieldLabel>
                <Input id="mod-coef" type="number" min={1} max={20} value={coef} onChange={(e) => setCoef(Number(e.target.value))} />
              </Field>
              <Field>
                <FieldLabel htmlFor="mod-exam-weight" title="Share of the exam in the module average; the rest is TD + interro (default 60%)">
                  <span aria-hidden="true">🎯</span> Exam weight %
                </FieldLabel>
                <Input id="mod-exam-weight" type="number" min={0} max={100} value={examWeight} onChange={(e) => setExamWeight(Number(e.target.value))} />
              </Field>
              <Button type="submit" disabled={busy}>
                {busy ? "…" : "+ Add module"}
              </Button>
            </form>
          </>
        )}
      </CardContent>
    </Card>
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
    <div className="mt-2 flex flex-wrap items-end gap-2 border-t border-[var(--border)] py-2">
      <Field>
        <FieldLabel htmlFor={`mod-${mod.id}-name`}>Module name</FieldLabel>
        <Input id={`mod-${mod.id}-name`} style={{ width: 180 }} placeholder="Module name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`mod-${mod.id}-name-ar`}>Arabic name</FieldLabel>
        <Input id={`mod-${mod.id}-name-ar`} style={{ width: 150 }} placeholder="Arabic name" value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`mod-${mod.id}-coef`}>Coefficient</FieldLabel>
        <Input id={`mod-${mod.id}-coef`} style={{ width: 84 }} type="number" min={1} max={20} value={coef} onChange={(e) => setCoef(Number(e.target.value))} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`mod-${mod.id}-exam`}>Exam weight %</FieldLabel>
        <Input id={`mod-${mod.id}-exam`} style={{ width: 92 }} type="number" min={0} max={100} value={examWeight} onChange={(e) => setExamWeight(Number(e.target.value))} />
      </Field>
      <Button size="sm" variant="outline" onClick={save}>
        Save
      </Button>
      <Button size="sm" variant="outline" onClick={remove}>
        Delete
      </Button>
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
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[560px]">
        <p className="text-[13px] text-[var(--text-muted)]">
          {assess ? `${modules.find((m) => m.id === assess.moduleId)?.name} · ${assess.name}` : ""}{" "}
          {queue.length > 1 ? `· ${idx + 1}/${queue.length}` : ""}
        </p>
        <DialogTitle className="flex items-center gap-2 text-[18px] font-extrabold">
          {studentName} <Chip s={status} />
        </DialogTitle>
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
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button onClick={() => onDecide(submissionId, "verify")}>✓ Approve</Button>
            <Button variant="outline" onClick={() => onDecide(submissionId, "dispute")}>
              ✕ Reject + ask again
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            className="mt-2 w-full"
            onClick={() => onDecide(submissionId, status === "absent" ? "clear" : "absent")}
          >
            {status === "absent" ? "Remove absence" : "Mark as absent"}
          </Button>
        )}
        <div className="mt-2 flex gap-2">
          {value != null && (
            <Button variant="outline" className="flex-1" onClick={() => onDecide(submissionId, "absent")}>
              Mark absent
            </Button>
          )}
          <Button
            variant="outline"
            className="flex-1"
            disabled={queue.length < 2}
            onClick={() => {
              const n = queue[(idx + 1) % queue.length];
              if (n) onNext(n.id);
            }}
          >
            Next →
          </Button>
        </div>
        <Button variant="outline" className="mt-2 w-full" onClick={onClose}>
          Close
        </Button>
      </DialogContent>
    </Dialog>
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
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogTitle className="text-lg font-extrabold">+ New assessment</DialogTitle>
        <form onSubmit={create}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="na-module">Module</FieldLabel>
              <Select value={mod} onValueChange={setMod}>
                <SelectTrigger id="na-module" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {modules.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="na-kind">Type</FieldLabel>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger id="na-kind" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="TD">TD</SelectItem>
                    <SelectItem value="Interro">Interro</SelectItem>
                    <SelectItem value="Exam">Exam</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="na-name">Name</FieldLabel>
              <Input id="na-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={24} />
            </Field>
            <Field>
              <FieldLabel htmlFor="na-max">Out of</FieldLabel>
              <Input id="na-max" type="number" min={1} max={100} value={max} onChange={(e) => setMax(Number(e.target.value))} required />
            </Field>
          </FieldGroup>
          <Button type="submit" className="mt-4 w-full" disabled={busy}>
            {busy ? "…" : "Create and notify class"}
          </Button>
        </form>
        <Button variant="outline" type="button" className="mt-2 w-full" onClick={onClose}>
          Cancel
        </Button>
      </DialogContent>
    </Dialog>
  );
}
