import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushQueue, loadQueue, saveQueue, type QueuedSubmit } from "./outbox";

function item(userId: string, assessmentId: string): QueuedSubmit {
  return { assessmentId, studentId: "enr-1", userId, value: 12, photoData: "data:image/jpeg;base64,x", ts: 1 };
}

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fetchStatus(status: number) {
  return vi.fn(async () => ({ ok: status >= 200 && status < 300, status }) as Response);
}

describe("flushQueue user scoping", () => {
  it("flushes only the matching user's items", async () => {
    saveQueue([item("user-a", "a1"), item("user-b", "b1")]);
    vi.stubGlobal("fetch", fetchStatus(200));
    await flushQueue("user-a");
    const left = loadQueue();
    expect(left.map((i) => i.assessmentId)).toEqual(["b1"]);
  });

  it("sends nothing when no user is signed in", async () => {
    saveQueue([item("user-a", "a1")]);
    const f = fetchStatus(200);
    vi.stubGlobal("fetch", f);
    await flushQueue(null);
    expect(f).not.toHaveBeenCalled();
    expect(loadQueue()).toHaveLength(1);
  });
});

describe("flushQueue failure handling", () => {
  it("drops items on 400 and 409 (permanent failures)", async () => {
    saveQueue([item("u", "bad"), item("u", "locked")]);
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        n++;
        return { ok: false, status: n === 1 ? 400 : 409 } as Response;
      })
    );
    await flushQueue("u");
    expect(loadQueue()).toHaveLength(0);
  });

  it("keeps items on 500 and on network errors", async () => {
    saveQueue([item("u", "s500"), item("u", "net")]);
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        n++;
        if (n === 2) throw new Error("network down");
        return { ok: false, status: 500 } as Response;
      })
    );
    await flushQueue("u");
    expect(loadQueue().map((i) => i.assessmentId).sort()).toEqual(["net", "s500"]);
  });
});
