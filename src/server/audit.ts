import { queryOne } from "@/lib/db";
import type { PoolClient } from "pg";

export async function writeAudit(
  client: PoolClient,
  actorId: number | null,
  action: string,
  targetType: string,
  targetId: string | number | null,
  detail: Record<string, unknown> = {},
): Promise<void> {
  await client.query(
    `INSERT INTO audit_log (actor_id, action, target_type, target_id, detail)
     VALUES ($1,$2,$3,$4,$5)`,
    [actorId, action, targetType, targetId == null ? null : String(targetId), JSON.stringify(detail)],
  );
}

export interface AuditEntry {
  id: number;
  action: string;
  target_type: string;
  target_id: string | null;
  detail: Record<string, unknown>;
  created_at: string;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
}

export async function recentAudit(limit = 50): Promise<AuditEntry[]> {
  const { query } = await import("@/lib/db");
  return query<AuditEntry>(
    `SELECT a.id, a.action, a.target_type, a.target_id, a.detail, a.created_at,
            u.full_name AS actor_name, u.email AS actor_email, u.role AS actor_role
       FROM audit_log a
       LEFT JOIN users u ON u.id = a.actor_id
      ORDER BY a.created_at DESC
      LIMIT $1`,
    [Math.min(Math.max(limit, 1), 200)],
  );
}

export async function countAudit(): Promise<number> {
  const row = await queryOne<{ count: number }>(`SELECT count(*)::int AS count FROM audit_log`);
  return row?.count ?? 0;
}
