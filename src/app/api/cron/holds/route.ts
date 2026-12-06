import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";
import type { Actor } from "@/lib/authz";
import { runExpirySweep } from "@/server/holds";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

function hasValidSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";

  if (!expected || !supplied) return false;

  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return (
    expectedBytes.length === suppliedBytes.length &&
    timingSafeEqual(expectedBytes, suppliedBytes)
  );
}

export async function POST(request: Request) {
  if (!hasValidSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const librarian = await queryOne<Actor>(
      `SELECT id, role, full_name AS name, email
         FROM users
        WHERE role = 'LIBRARIAN' AND status = 'ACTIVE'
        ORDER BY id
        LIMIT 1`,
    );

    if (!librarian) {
      return NextResponse.json(
        { error: "No active librarian account is available for the audit record." },
        { status: 503 },
      );
    }

    const result = await runExpirySweep(librarian);
    return NextResponse.json({ status: "ok", ...result });
  } catch {
    return NextResponse.json({ error: "Hold expiry sweep failed." }, { status: 500 });
  }
}
