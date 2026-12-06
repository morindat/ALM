import { q, q1, query, withTransaction } from "@/lib/db";
import {
  evaluateListAccess,
  type Actor,
  type CollaboratorPermission,
  type ListAccess,
  type Visibility,
} from "@/lib/authz";
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from "@/lib/errors";
import { writeAudit } from "@/server/audit";
import type { PoolClient } from "pg";

export type ListKind = "PERSONAL" | "COURSE" | "THEMATIC";

export interface ListSummary {
  id: number;
  title: string;
  description: string | null;
  list_kind: ListKind;
  visibility: Visibility;
  course_code: string | null;
  term: string | null;
  is_authoritative: boolean;
  owner_id: number;
  owner_name: string;
  item_count: number;
  collaborator_count: number;
  updated_at: string;
  previews: Array<string | null>;
  my_role?: "OWNER" | "EDITOR" | "VIEWER";
}

export interface ListItemRow {
  id: number;
  book_id: number;
  position: number;
  note: string | null;
  added_at: string;
  added_by_name: string;
  title: string;
  cover_url: string | null;
  pub_year: number | null;
  available_count: number;
  copy_count: number;
  queue_length: number;
  authors: string | null;
}

export interface CollaboratorRow {
  user_id: number;
  permission: CollaboratorPermission;
  accepted_at: string | null;
  full_name: string;
  email: string;
}

export interface ListDetail {
  id: number;
  title: string;
  description: string | null;
  list_kind: ListKind;
  visibility: Visibility;
  course_code: string | null;
  term: string | null;
  is_authoritative: boolean;
  owner_id: number;
  owner_name: string;
  owner_email: string;
  created_at: string;
  updated_at: string;
  item_count: number;
  access: ListAccess;
  items: ListItemRow[];
  collaborators: CollaboratorRow[];
}

const LIST_SUMMARY_FIELDS = `
  l.id, l.title, l.description, l.list_kind, l.visibility, l.course_code, l.term,
  l.is_authoritative, l.owner_id, l.updated_at,
  u.full_name AS owner_name,
  (SELECT count(*)::int FROM list_items i WHERE i.list_id = l.id) AS item_count,
  (SELECT count(*)::int FROM list_collaborators c WHERE c.list_id = l.id) AS collaborator_count,
  ARRAY(
    SELECT b2.cover_url
      FROM list_items i2 JOIN books b2 ON b2.id = i2.book_id
     WHERE i2.list_id = l.id
     ORDER BY i2.position
     LIMIT 3
  ) AS previews
`;

/** Lists visible to a viewer, ranked by recent activity. Never includes unlisted lists. */
export async function discoverLists(
  viewerId: number | null,
  filters: { q?: string; kind?: string } = {},
): Promise<ListSummary[]> {
  const qFilter = filters.q?.trim() ? `%${filters.q.trim()}%` : null;
  const kind = filters.kind && ["PERSONAL", "COURSE", "THEMATIC"].includes(filters.kind)
    ? filters.kind
    : null;

  return query<ListSummary>(
    `SELECT ${LIST_SUMMARY_FIELDS}
       FROM reading_lists l
       JOIN users u ON u.id = l.owner_id
      WHERE l.visibility IN ('PUBLIC','INSTITUTION')
        AND (l.visibility = 'PUBLIC' OR $1::bigint IS NOT NULL)
        AND ($2::text IS NULL OR l.title ILIKE $2 OR l.description ILIKE $2)
        AND ($3::text IS NULL OR l.list_kind::text = $3)
      ORDER BY l.updated_at DESC, l.id DESC
      LIMIT 60`,
    [viewerId, qFilter, kind],
  );
}

export async function getListDetail(
  listId: number,
  viewer: { id: number; role: Actor["role"] } | null,
): Promise<ListDetail | null> {
  const list = await query<
    Omit<ListDetail, "access" | "items" | "collaborators"> & {
      my_permission: CollaboratorPermission | null;
    }
  >(
    `SELECT l.id, l.title, l.description, l.list_kind, l.visibility, l.course_code, l.term,
            l.is_authoritative, l.owner_id, l.owner_name, l.owner_email,
            l.created_at, l.updated_at, l.item_count,
            (SELECT permission FROM list_collaborators c
              WHERE c.list_id = l.id AND c.user_id = $2) AS my_permission
       FROM (
         SELECT l.*, u.full_name AS owner_name, u.email AS owner_email,
                (SELECT count(*)::int FROM list_items i WHERE i.list_id = l.id) AS item_count
           FROM reading_lists l JOIN users u ON u.id = l.owner_id
          WHERE l.id = $1
       ) l`,
    [listId, viewer?.id ?? null],
  ).then((rows) => rows[0] ?? null);

  if (!list) return null;

  const access = evaluateListAccess({
    actor: viewer,
    list: { ownerId: list.owner_id, visibility: list.visibility },
    collaborator: list.my_permission ? { permission: list.my_permission } : null,
    viaUnlistedLink: true,
  });
  if (!access.canView) return null;

  const [items, collaborators] = await Promise.all([
    query<ListItemRow>(
      `SELECT i.id, i.book_id, i.position::float8 AS position, i.note, i.added_at,
              u.full_name AS added_by_name,
              b.title, b.cover_url, b.pub_year, b.available_count,
              (SELECT string_agg(a.name, ', ' ORDER BY ba.author_order)
                 FROM book_authors ba JOIN authors a ON a.id = ba.author_id
                WHERE ba.book_id = b.id) AS authors,
              (SELECT count(*)::int FROM catalogue_entries ce
                 JOIN editions e ON e.id = ce.edition_id WHERE e.book_id = b.id) AS copy_count,
              (SELECT count(*)::int FROM holds h
                WHERE h.book_id = b.id AND h.status IN ('QUEUED','READY')) AS queue_length
         FROM list_items i
         JOIN books b ON b.id = i.book_id
         JOIN users u ON u.id = i.added_by
        WHERE i.list_id = $1
        ORDER BY i.position, i.id`,
      [listId],
    ),
    query<CollaboratorRow>(
      `SELECT c.user_id, c.permission, c.accepted_at, u.full_name, u.email
         FROM list_collaborators c JOIN users u ON u.id = c.user_id
        WHERE c.list_id = $1
        ORDER BY c.created_at, u.full_name`,
      [listId],
    ),
  ]);

  const { my_permission: _permission, ...rest } = list;
  return { ...rest, access, items, collaborators };
}

export async function getListsForUser(userId: number): Promise<ListSummary[]> {
  return query<ListSummary>(
    `SELECT ${LIST_SUMMARY_FIELDS},
            CASE WHEN l.owner_id = $1 THEN 'OWNER' ELSE c.permission::text END AS my_role
       FROM reading_lists l
       JOIN users u ON u.id = l.owner_id
       LEFT JOIN list_collaborators c ON c.list_id = l.id AND c.user_id = $1
      WHERE l.owner_id = $1 OR c.user_id IS NOT NULL
      ORDER BY l.updated_at DESC`,
    [userId],
  );
}

export async function createList(
  actor: Actor,
  input: {
    title: string;
    description?: string;
    listKind: ListKind;
    visibility: Visibility;
    courseCode?: string;
    term?: string;
  },
): Promise<{ id: number }> {
  const title = input.title.trim();
  if (title.length === 0 || title.length > 120) {
    throw validationError("A list title must be between 1 and 120 characters.");
  }
  if (input.description && input.description.length > 2000) {
    throw validationError("A list description cannot exceed 2,000 characters.");
  }

  try {
    const row = await query<{ id: number }>(
      `INSERT INTO reading_lists
         (owner_id, title, description, list_kind, visibility, course_code, term)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id`,
      [
        actor.id,
        title,
        input.description?.trim() || null,
        input.listKind,
        input.visibility,
        input.courseCode?.trim() || null,
        input.term?.trim() || null,
      ],
    );
    return row[0];
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw conflictError("CONFLICT", "You already have a list with that title.");
    }
    throw error;
  }
}

async function loadOwnedList(client: PoolClient, listId: number, actor: Actor) {
  const list = await q1<{
    id: number;
    owner_id: number;
    title: string;
    visibility: Visibility;
    list_kind: ListKind;
  }>(
    client,
    `SELECT id, owner_id, title, visibility, list_kind FROM reading_lists WHERE id = $1 FOR UPDATE`,
    [listId],
  );
  if (!list) throw notFoundError("That reading list does not exist.");
  if (list.owner_id !== actor.id) {
    throw forbiddenError("Only the owner can change a list's settings.");
  }
  return list;
}

export async function updateList(
  actor: Actor,
  listId: number,
  input: {
    title: string;
    description?: string;
    listKind: ListKind;
    visibility: Visibility;
    courseCode?: string;
    term?: string;
  },
): Promise<void> {
  const title = input.title.trim();
  if (title.length === 0 || title.length > 120) {
    throw validationError("A list title must be between 1 and 120 characters.");
  }

  await withTransaction(async (client) => {
    const before = await loadOwnedList(client, listId, actor);
    try {
      await q(
        client,
        `UPDATE reading_lists
            SET title = $2, description = $3, list_kind = $4, visibility = $5,
                course_code = $6, term = $7
          WHERE id = $1`,
        [
          listId,
          title,
          input.description?.trim() || null,
          input.listKind,
          input.visibility,
          input.courseCode?.trim() || null,
          input.term?.trim() || null,
        ],
      );
    } catch (error) {
      if ((error as { code?: string }).code === "23505") {
        throw conflictError("CONFLICT", "You already have a list with that title.");
      }
      throw error;
    }

    await writeAudit(client, actor.id, "LIST_UPDATED", "reading_list", listId, {
      before: { title: before.title, visibility: before.visibility },
      after: { title, visibility: input.visibility },
    });
  });
}

async function assertCanEdit(client: PoolClient, listId: number, actor: Actor): Promise<void> {
  const list = await q1<{
    owner_id: number;
    visibility: Visibility;
    my_permission: CollaboratorPermission | null;
  }>(
    client,
    `SELECT l.owner_id, l.visibility,
            (SELECT permission FROM list_collaborators c
              WHERE c.list_id = l.id AND c.user_id = $2) AS my_permission
       FROM reading_lists l WHERE l.id = $1`,
    [listId, actor.id],
  );
  if (!list) throw notFoundError("That reading list does not exist.");
  const access = evaluateListAccess({
    actor,
    list: { ownerId: list.owner_id, visibility: list.visibility },
    collaborator: list.my_permission ? { permission: list.my_permission } : null,
    viaUnlistedLink: true,
  });
  if (!access.canEdit) throw forbiddenError("You do not have permission to edit this list.");
}

export async function addListItem(
  actor: Actor,
  listId: number,
  bookId: number,
  note?: string,
): Promise<{ itemId: number; position: number }> {
  return withTransaction(async (client) => {
    await assertCanEdit(client, listId, actor);

    const book = await q1<{ id: number; title: string; archived_at: string | null }>(
      client,
      `SELECT id, title, archived_at FROM books WHERE id = $1`,
      [bookId],
    );
    if (!book) throw notFoundError("That book is not in the catalogue.");
    if (book.archived_at) {
      throw conflictError("BOOK_WITHDRAWN", "That title has been withdrawn and cannot be added.");
    }

    const duplicate = await q1<{ id: number; position: number }>(
      client,
      `SELECT id, position FROM list_items WHERE list_id = $1 AND book_id = $2`,
      [listId, bookId],
    );
    if (duplicate) {
      throw conflictError(
        "CONFLICT",
        `“${book.title}” is already on this list at position ${Math.round(duplicate.position)}.`,
        { itemId: duplicate.id },
      );
    }

    const last = await q1<{ max: number }>(
      client,
      `SELECT coalesce(max(position), 0)::float8 AS max FROM list_items WHERE list_id = $1`,
      [listId],
    );
    const position = (last?.max ?? 0) + 1024;

    const item = await q1<{ id: number }>(
      client,
      `INSERT INTO list_items (list_id, book_id, position, note, added_by)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [listId, bookId, position, note?.trim() || null, actor.id],
    );
    if (!item) throw new Error("List item insert failed");

    await q(client, `UPDATE reading_lists SET updated_at = now() WHERE id = $1`, [listId]);

    return { itemId: item.id, position };
  });
}

export async function removeListItem(
  actor: Actor,
  listId: number,
  itemId: number,
): Promise<void> {
  await withTransaction(async (client) => {
    await assertCanEdit(client, listId, actor);
    const item = await q1<{ id: number; book_id: number }>(
      client,
      `SELECT id, book_id FROM list_items WHERE id = $1 AND list_id = $2`,
      [itemId, listId],
    );
    if (!item) throw notFoundError("That list item no longer exists.");
    await q(client, `DELETE FROM list_items WHERE id = $1`, [itemId]);
    await q(client, `UPDATE reading_lists SET updated_at = now() WHERE id = $1`, [listId]);
  });
}

export async function moveListItem(
  actor: Actor,
  listId: number,
  itemId: number,
  direction: "up" | "down",
): Promise<void> {
  await withTransaction(async (client) => {
    await assertCanEdit(client, listId, actor);

    const item = await q1<{ id: number; position: number }>(
      client,
      `SELECT id, position::float8 AS position FROM list_items
        WHERE id = $1 AND list_id = $2 FOR UPDATE`,
      [itemId, listId],
    );
    if (!item) throw notFoundError("That list item no longer exists.");

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const neighbour =
        direction === "up"
          ? await q1<{ id: number; position: number }>(
              client,
              `SELECT id, position::float8 AS position FROM list_items
                WHERE list_id = $1 AND position < $2
                ORDER BY position DESC LIMIT 1 FOR UPDATE`,
              [listId, item.position],
            )
          : await q1<{ id: number; position: number }>(
              client,
              `SELECT id, position::float8 AS position FROM list_items
                WHERE list_id = $1 AND position > $2
                ORDER BY position ASC LIMIT 1 FOR UPDATE`,
              [listId, item.position],
            );

      if (!neighbour) return;

      let lower: number;
      let upper: number;
      if (direction === "up") {
        const before = await q1<{ position: number }>(
          client,
          `SELECT position::float8 AS position FROM list_items
            WHERE list_id = $1 AND position < $2
            ORDER BY position DESC LIMIT 1`,
          [listId, neighbour.position],
        );
        lower = before?.position ?? 0;
        upper = neighbour.position;
      } else {
        const after = await q1<{ position: number }>(
          client,
          `SELECT position::float8 AS position FROM list_items
            WHERE list_id = $1 AND position > $2
            ORDER BY position ASC LIMIT 1`,
          [listId, neighbour.position],
        );
        lower = neighbour.position;
        upper = after?.position ?? neighbour.position + 2048;
      }

      if (upper - lower < 0.01) {
        // Open a gap without renumbering row by row: positions are unique
        // multiples of 1024, so scaling them by 1000 cannot collide.
        await q(client, `UPDATE list_items SET position = position * 1000 WHERE list_id = $1`, [
          listId,
        ]);
        const refreshed = await q1<{ position: number }>(
          client,
          `SELECT position::float8 AS position FROM list_items WHERE id = $1`,
          [itemId],
        );
        if (refreshed) item.position = refreshed.position;
        continue;
      }

      const midpoint = (lower + upper) / 2;
      await q(client, `UPDATE list_items SET position = $2 WHERE id = $1`, [itemId, midpoint]);
      await q(client, `UPDATE reading_lists SET updated_at = now() WHERE id = $1`, [listId]);
      return;
    }

    throw conflictError("CONFLICT", "Could not reorder this item. Reload the list and try again.");
  });
}

export async function inviteCollaborator(
  actor: Actor,
  listId: number,
  email: string,
  permission: CollaboratorPermission,
): Promise<void> {
  await withTransaction(async (client) => {
    const list = await loadOwnedList(client, listId, actor);

    const user = await q1<{ id: number; full_name: string }>(
      client,
      `SELECT id, full_name FROM users WHERE email = $1 AND status = 'ACTIVE'`,
      [email.trim().toLowerCase()],
    );
    if (!user) throw notFoundError("No active member has that email address.");
    if (user.id === list.owner_id) {
      throw validationError("The owner already has full access to this list.");
    }

    await q(
      client,
      `INSERT INTO list_collaborators (list_id, user_id, permission, invited_by, accepted_at)
       VALUES ($1,$2,$3,$4, now())
       ON CONFLICT (list_id, user_id)
       DO UPDATE SET permission = EXCLUDED.permission`,
      [listId, user.id, permission, actor.id],
    );

    await writeAudit(client, actor.id, "LIST_COLLABORATOR_ADDED", "reading_list", listId, {
      userId: user.id,
      permission,
    });
  });
}

export async function removeCollaborator(
  actor: Actor,
  listId: number,
  userId: number,
): Promise<void> {
  await withTransaction(async (client) => {
    await loadOwnedList(client, listId, actor);
    await q(client, `DELETE FROM list_collaborators WHERE list_id = $1 AND user_id = $2`, [
      listId,
      userId,
    ]);
  });
}

export async function deleteList(actor: Actor, listId: number): Promise<void> {
  await withTransaction(async (client) => {
    const list = await loadOwnedList(client, listId, actor);
    await q(client, `DELETE FROM reading_lists WHERE id = $1`, [listId]);
    await writeAudit(client, actor.id, "LIST_DELETED", "reading_list", listId, {
      title: list.title,
    });
  });
}

export async function setVisibility(
  actor: Actor,
  listId: number,
  visibility: Visibility,
): Promise<void> {
  await withTransaction(async (client) => {
    await loadOwnedList(client, listId, actor);
    await q(client, `UPDATE reading_lists SET visibility = $2 WHERE id = $1`, [listId, visibility]);
  });
}
