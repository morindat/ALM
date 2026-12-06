import { createHash, randomUUID } from "node:crypto";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth";
import { q, q1, withTransaction } from "@/lib/db";
import { publicObjectUrl, s3Bucket, s3Client } from "@/lib/s3-presign";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;
const MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function librarian() {
  const actor = await getActor();
  return actor?.role === "LIBRARIAN" ? actor : null;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await librarian();
  if (!actor) return NextResponse.json({ error: "Librarian access required." }, { status: 403 });

  const bookId = Number((await context.params).id);
  if (!Number.isSafeInteger(bookId) || bookId < 1) {
    return NextResponse.json({ error: "Invalid book id." }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as
    | { mode?: string; contentType?: string; size?: number; key?: string }
    | null;
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  try {
    const client = s3Client();
    const bucket = s3Bucket();

    if (body.mode === "sign") {
      const contentType = body.contentType ?? "";
      const size = Number(body.size);
      if (!MIME_TYPES.has(contentType) || !Number.isInteger(size) || size < 1 || size > MAX_BYTES) {
        return NextResponse.json({ error: "Use a JPEG, PNG, or WebP image up to 5 MB." }, { status: 400 });
      }
      const key = `covers/${bookId}/${randomUUID()}`;
      const uploadUrl = await getSignedUrl(
        client,
        new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
        { expiresIn: 300 },
      );
      return NextResponse.json({ key, uploadUrl, contentType });
    }

    if (body.mode !== "complete" || !body.key || !body.key.startsWith(`covers/${bookId}/`)) {
      return NextResponse.json({ error: "Invalid upload completion request." }, { status: 400 });
    }

    let reportedBytes = 0;
    try {
      const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: body.key }));
      reportedBytes = Number(head.ContentLength);
    } catch {
      return NextResponse.json({ error: "Uploaded image could not be verified." }, { status: 400 });
    }
    if (!Number.isInteger(reportedBytes) || reportedBytes < 1 || reportedBytes > MAX_BYTES) {
      return NextResponse.json({ error: "Uploaded image type or size is not allowed." }, { status: 400 });
    }

    const download = await client.send(new GetObjectCommand({ Bucket: bucket, Key: body.key }));
    if (!download.Body) {
      return NextResponse.json({ error: "Uploaded image could not be verified." }, { status: 400 });
    }
    const image = Buffer.from(await download.Body.transformToByteArray());
    const bytes = image.byteLength;
    const mime = image.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
      ? "image/jpeg"
      : image.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
        ? "image/png"
        : image.toString("ascii", 0, 4) === "RIFF" && image.toString("ascii", 8, 12) === "WEBP"
          ? "image/webp"
          : "";
    if (!MIME_TYPES.has(mime) || bytes !== reportedBytes || bytes < 1 || bytes > MAX_BYTES) {
      return NextResponse.json({ error: "Uploaded image type or size is not allowed." }, { status: 400 });
    }
    const sha256 = createHash("sha256").update(image).digest("hex");

    const publicUrl = publicObjectUrl(body.key);
    await withTransaction(async (db) => {
      const book = await q1<{ id: number }>(
        db,
        `SELECT id FROM books WHERE id = $1 AND archived_at IS NULL FOR UPDATE`,
        [bookId],
      );
      if (!book) throw new Error("Book not found.");

      const media = await q1<{ id: number }>(
        db,
        `INSERT INTO media_objects (bucket, object_key, mime, bytes, sha256, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [bucket, body.key, mime, bytes, sha256, actor.id],
      );
      if (!media) throw new Error("Could not save uploaded cover.");

      await q(db, `UPDATE books SET cover_media_id = $2, cover_url = $3 WHERE id = $1`, [
        bookId,
        media.id,
        publicUrl,
      ]);
      await q(
        db,
        `INSERT INTO audit_log (actor_id, action, target_type, target_id, detail)
         VALUES ($1, 'BOOK_COVER_UPLOADED', 'books', $2, $3)`,
        [actor.id, String(bookId), JSON.stringify({ mediaId: media.id, mime, bytes })],
      );
    });

    return NextResponse.json({ status: "ok", coverUrl: publicUrl });
  } catch (error) {
    const message = (error as Error).message;
    const status =
      message === "S3 storage is not configured." ||
      message === "S3_PUBLIC_BASE_URL is not configured."
        ? 503
        : 500;
    return NextResponse.json(
      { error: status === 503 ? "Cover storage is not configured yet." : "Could not save the cover image." },
      { status },
    );
  }
}
