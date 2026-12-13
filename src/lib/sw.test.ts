import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

interface SwEnv {
  listeners: Record<string, (e: unknown) => void>;
  puts: string[];
}

function loadSw(): SwEnv {
  const src = readFileSync(path.join(process.cwd(), "public/sw.js"), "utf8");
  const listeners: Record<string, (e: unknown) => void> = {};
  const puts: string[] = [];
  const cacheObj = {
    addAll: async () => {},
    put: async (req: Request) => {
      puts.push(typeof req === "string" ? req : req.url);
    },
    match: async () => undefined,
  };
  const sandbox: Record<string, unknown> = {
    self: {
      addEventListener: (t: string, f: (e: unknown) => void) => {
        listeners[t] = f;
      },
      skipWaiting: () => {},
      registration: { showNotification: async () => {} },
    },
    caches: {
      open: async () => cacheObj,
      match: async () => undefined,
      keys: async () => [],
      delete: async () => true,
    },
    clients: {
      claim: async () => {},
      openWindow: async () => {},
      matchAll: async () => [],
    },
    fetch: vi.fn(async () => new Response("net", { status: 200 })),
    Request,
    Response,
    URL,
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return { listeners, puts };
}

async function dispatchFetch(env: SwEnv, url: string): Promise<Response> {
  let result: Promise<Response> | undefined;
  const handler = env.listeners["fetch"];
  if (!handler) throw new Error("no fetch handler registered");
  handler({
    request: new Request(url),
    respondWith: (p: Promise<Response>) => {
      result = p;
    },
  });
  if (!result) throw new Error("handler did not respondWith");
  return result;
}

describe("service worker fetch handling", () => {
  it("never caches authenticated API responses", async () => {
    const env = loadSw();
    const res = await dispatchFetch(env, "https://app.test/api/teacher/board");
    expect(res.status).toBe(200);
    expect(env.puts.filter((u) => u.includes("/api/"))).toHaveLength(0);
    expect(env.puts).toHaveLength(0);
  });

  it("still caches page requests", async () => {
    const env = loadSw();
    const res = await dispatchFetch(env, "https://app.test/");
    expect(res.status).toBe(200);
    expect(env.puts.length).toBeGreaterThan(0);
  });

  it("uses a cache version newer than the demo v1", () => {
    const src = readFileSync(path.join(process.cwd(), "public/sw.js"), "utf8");
    const m = /nuqta-(v\d+)/.exec(src);
    expect(m).not.toBeNull();
    expect(m![1]).not.toBe("v1");
  });
});
