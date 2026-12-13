"use client";

import { useCallback, useEffect, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { SessionUserInfo } from "@/lib/types";
import { TopBar, toast } from "@/components/bits";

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
  const [hasClass, setHasClass] = useState<boolean | null>(null);
  const [code, setCode] = useState("DB-01");
  const [name, setName] = useState("");
  const [level, setLevel] = useState("L2");
  const [groupName, setGroupName] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/classes");
      if (!r.ok) return;
      const j = await r.json();
      setHasClass(!!j.class && j.class.ownerUserId === user.id ? true : j.class ? "other" as never : false);
    } catch {}
  }, [user.id]);

  useEffect(() => {
    load();
  }, [load]);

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
      load();
    } catch {
      toast("Network error — try again");
    } finally {
      setBusy(false);
    }
  };

  if (hasClass === null) return <div className="nq-card mt-10 text-center">…</div>;

  if ((hasClass as unknown) === "other") {
    return (
      <div>
        <TopBar lang={lang} setLang={setLang} who={user.name} onOut={signOut} />
        <div className="nq-card mt-10 text-center">
          <b>Teacher registration is closed</b>
          <p className="mt-1 text-[13px] text-[var(--mute)]">
            A class already exists and is owned by another teacher account.
          </p>
        </div>
      </div>
    );
  }

  if (hasClass === false) {
    return (
      <div>
        <TopBar lang={lang} setLang={setLang} who={user.name} onOut={signOut} />
        <h1 className="text-[22px] font-extrabold">Create your class</h1>
        <form className="nq-card mt-3" onSubmit={create}>
          <label className="mb-1 block text-[13px] text-[var(--mute)]" htmlFor="cc">
            Class code
          </label>
          <input id="cc" className="nq-input tabular" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required style={{ letterSpacing: 1 }} />
          <label className="mb-1 mt-3 block text-[13px] text-[var(--mute)]" htmlFor="cn">
            Class name
          </label>
          <input id="cn" className="nq-input" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Computer Science" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[13px] text-[var(--mute)]" htmlFor="cl">
                Level
              </label>
              <input id="cl" className="nq-input" value={level} onChange={(e) => setLevel(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-[13px] text-[var(--mute)]" htmlFor="cg">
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

  return (
    <div>
      <TopBar lang={lang} setLang={setLang} who={user.name} onOut={signOut} />
      <div className="nq-card mt-10 text-center">
        <b>Class ready</b>
        <p className="mt-1 text-[13px] text-[var(--mute)]">The teacher board is loading…</p>
      </div>
    </div>
  );
}
