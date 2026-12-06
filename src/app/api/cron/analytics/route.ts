import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { refreshAnalyticsRollups } from "@/server/analytics-rollup";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

function authorized(request: Request): boolean {
  const expected = process.env.CRON_SECRET ?? "";
  const header = request.headers.get("authorization") ?? "";
  const supplied = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return Boolean(expected && supplied && a.length === b.length && timingSafeEqual(a, b));
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result = await refreshAnalyticsRollups();
    return NextResponse.json({ status: "ok", ...result });
  } catch {
    return NextResponse.json({ error: "Analytics rollup refresh failed." }, { status: 500 });
  }
}
