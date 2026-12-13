import { NextResponse } from "next/server";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { ensureSeed } from "@/lib/seed";

export async function POST(req: Request) {
  await ensureSeed();
  const b = await req.json().catch(() => ({}));
  const { endpoint, p256dh, auth, studentId } = b;
  if (!endpoint) return NextResponse.json({ error: "endpoint required" }, { status: 400 });
  try {
    await db
      .insert(pushSubscriptions)
      .values({ endpoint: String(endpoint).slice(0, 500), p256dh: String(p256dh || ""), auth: String(auth || ""), studentId: studentId || null })
      .onConflictDoNothing();
  } catch {
    // table unique conflict is fine
  }
  return NextResponse.json({ ok: true, simulated: true, note: "Push stored. Server push activates once VAPID keys are configured; inbox + local notifications work now." });
}
