import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const row = await queryOne<{ ok: number; books: number }>(
      `SELECT 1 AS ok, (SELECT count(*)::int FROM books) AS books`,
    );
    return NextResponse.json({
      status: "ok",
      database: "connected",
      books: row?.books ?? 0,
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "degraded",
        database: "unavailable",
        error: process.env.NODE_ENV === "production" ? "database error" : (error as Error).message,
      },
      { status: 503 },
    );
  }
}
