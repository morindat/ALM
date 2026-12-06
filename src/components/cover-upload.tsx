"use client";

import { useState } from "react";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 5 * 1024 * 1024;

export function CoverUpload({ bookId, currentCoverUrl }: { bookId: number; currentCoverUrl: string | null }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(formData: FormData) {
    const file = formData.get("cover");
    if (!(file instanceof File) || file.size === 0) return;
    if (!ALLOWED.has(file.type) || file.size > MAX_BYTES) {
      setMessage("Choose a JPEG, PNG, or WebP image up to 5 MB.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const endpoint = `/api/librarian/books/${bookId}/cover`;
      const signed = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "sign", contentType: file.type, size: file.size }),
      });
      const signedBody = await signed.json();
      if (!signed.ok) throw new Error(signedBody.error ?? "Could not start upload.");

      const uploaded = await fetch(signedBody.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!uploaded.ok) throw new Error("Storage rejected the image upload. Check its CORS settings.");

      const completed = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "complete", key: signedBody.key }),
      });
      const result = await completed.json();
      if (!completed.ok) throw new Error(result.error ?? "Could not save the cover.");

      setMessage("Cover uploaded. Refresh the page to see it.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-3 p-4">
      <div>
        <h3 className="text-[12px] font-semibold text-ink-950">Cover image</h3>
        <p className="mt-1 text-[10px] leading-4 text-ink-900/45">JPEG, PNG, or WebP; maximum 5 MB.</p>
      </div>
      {currentCoverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={currentCoverUrl} alt="Current book cover" className="h-40 w-28 rounded-lg border border-paper-300 object-cover" />
      ) : null}
      <form action={upload} className="space-y-2">
        <input className="block w-full text-[10px]" type="file" name="cover" accept="image/jpeg,image/png,image/webp" required />
        <button className="btn-secondary btn-small" type="submit" disabled={busy}>
          {busy ? "Uploading…" : "Upload cover"}
        </button>
      </form>
      {message ? <p role="status" className="text-[10px] leading-4 text-ink-900/60">{message}</p> : null}
    </section>
  );
}
