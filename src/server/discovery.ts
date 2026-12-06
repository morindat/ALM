import { query } from "@/lib/db";
import type { BookCard } from "@/server/catalogue";

export interface Recommendation {
  book: BookCard;
  score: number;
  reason: string;
}

export interface RecommendationResult {
  items: Recommendation[];
  coldStart: boolean;
  profileSize: number;
}

interface SubjectWeight {
  subject_id: number;
  name: string;
  weight: number;
}

interface AuthorWeight {
  author_id: number;
  name: string;
  weight: number;
}

const SIGNALS = `
  SELECT e.book_id, 3.0::float8 AS weight
    FROM loans l
    JOIN catalogue_entries ce ON ce.id = l.entry_id
    JOIN editions e ON e.id = ce.edition_id
   WHERE l.user_id = $1 AND l.returned_at IS NOT NULL
  UNION ALL
  SELECT e.book_id, 2.0::float8
    FROM loans l
    JOIN catalogue_entries ce ON ce.id = l.entry_id
    JOIN editions e ON e.id = ce.edition_id
   WHERE l.user_id = $1 AND l.returned_at IS NULL
  UNION ALL
  SELECT book_id, 2.0::float8 FROM wishlist_items WHERE user_id = $1
  UNION ALL
  SELECT book_id, (rating::float8 / 5.0) * 4.0 FROM book_ratings WHERE user_id = $1
  UNION ALL
  SELECT i.book_id, 1.0::float8
    FROM list_items i JOIN reading_lists rl ON rl.id = i.list_id
   WHERE rl.owner_id = $1
  UNION ALL
  SELECT i.book_id, 0.6::float8
    FROM list_items i JOIN list_collaborators c ON c.list_id = i.list_id
   WHERE c.user_id = $1
`;

const BOOK_FIELDS = `
  b.id, b.title, b.subtitle, b.pub_year, b.language, b.cover_url, b.available_count,
  (SELECT count(*)::int FROM editions e WHERE e.book_id = b.id) AS edition_count,
  (SELECT count(*)::int FROM catalogue_entries ce
     JOIN editions e ON e.id = ce.edition_id WHERE e.book_id = b.id) AS copy_count,
  (SELECT count(*)::int FROM holds h
    WHERE h.book_id = b.id AND h.status IN ('QUEUED','READY')) AS queue_length,
  (SELECT round(avg(r.rating)::numeric, 1) FROM book_ratings r WHERE r.book_id = b.id) AS rating_avg,
  (SELECT count(*)::int FROM book_ratings r WHERE r.book_id = b.id) AS rating_count,
  (SELECT string_agg(a.name, ', ' ORDER BY ba.author_order)
     FROM book_authors ba JOIN authors a ON a.id = ba.author_id
    WHERE ba.book_id = b.id) AS authors,
  (SELECT coalesce(array_agg(s.name::text ORDER BY s.name), '{}'::text[])
     FROM book_subjects bs JOIN subjects s ON s.id = bs.subject_id
    WHERE bs.book_id = b.id) AS subjects
`;

function diversify(items: Recommendation[], k: number): Recommendation[] {
  const chosen: Recommendation[] = [];
  const authorCounts = new Map<string, number>();
  for (const item of items) {
    const primaryAuthor = (item.book.authors ?? "").split(",")[0].trim().toLowerCase();
    if (primaryAuthor && (authorCounts.get(primaryAuthor) ?? 0) >= 2) continue;
    chosen.push(item);
    if (primaryAuthor) authorCounts.set(primaryAuthor, (authorCounts.get(primaryAuthor) ?? 0) + 1);
    if (chosen.length >= k) break;
  }
  if (chosen.length < k) {
    for (const item of items) {
      if (chosen.some((entry) => entry.book.id === item.book.id)) continue;
      chosen.push(item);
      if (chosen.length >= k) break;
    }
  }
  return chosen;
}

export async function recommendFor(userId: number, k = 8): Promise<RecommendationResult> {
  const subjects = await query<SubjectWeight>(
    `WITH signals AS (${SIGNALS})
     SELECT bs.subject_id, s.name, sum(signals.weight)::float8 AS weight
       FROM signals
       JOIN book_subjects bs ON bs.book_id = signals.book_id
       JOIN subjects s ON s.id = bs.subject_id
      GROUP BY bs.subject_id, s.name
      ORDER BY weight DESC
      LIMIT 24`,
    [userId],
  );

  const authors = await query<AuthorWeight>(
    `WITH signals AS (${SIGNALS})
     SELECT ba.author_id, a.name, sum(signals.weight)::float8 AS weight
       FROM signals
       JOIN book_authors ba ON ba.book_id = signals.book_id
       JOIN authors a ON a.id = ba.author_id
      GROUP BY ba.author_id, a.name
      ORDER BY weight DESC
      LIMIT 12`,
    [userId],
  );

  const readBooks = await query<{ book_id: number }>(
    `SELECT DISTINCT e.book_id
       FROM loans l
       JOIN catalogue_entries ce ON ce.id = l.entry_id
       JOIN editions e ON e.id = ce.edition_id
      WHERE l.user_id = $1
     UNION
     SELECT book_id FROM wishlist_items WHERE user_id = $1`,
    [userId],
  );
  const excludedIds = readBooks.map((row) => row.book_id);

  if (subjects.length < 3) {
    const popular = await query<BookCard & { loan_count: number }>(
      `SELECT ${BOOK_FIELDS},
              (SELECT count(*)::int FROM loans l
                 JOIN catalogue_entries ce ON ce.id = l.entry_id
                 JOIN editions e ON e.id = ce.edition_id
                WHERE e.book_id = b.id AND l.issued_at > now() - interval '90 days') AS loan_count
         FROM books b
        WHERE b.archived_at IS NULL AND b.id <> ALL($2::bigint[])
        ORDER BY loan_count DESC, b.available_count DESC, b.title ASC
        LIMIT $1`,
      [k * 3, excludedIds],
    );

    return {
      coldStart: true,
      profileSize: subjects.length,
      items: diversify(
        popular.map((book) => ({
          book: { ...book, subjects: book.subjects ?? [] },
          score: book.loan_count,
          reason: "Popular at Ashoka Library this term",
        })),
        k,
      ),
    };
  }

  const subjectIds = subjects.map((subject) => subject.subject_id);
  const subjectWeights = subjects.map((subject) => subject.weight);
  const authorIds = authors.map((author) => author.author_id);

  const candidates = await query<BookCard & { subject_score: number; author_score: number; popularity: number; score: number }>(
    `WITH scored AS (
       SELECT ${BOOK_FIELDS},
              (SELECT coalesce(sum(pw.weight), 0)::float8
                 FROM book_subjects bs
                 JOIN unnest($2::bigint[], $3::float8[]) AS pw(subject_id, weight)
                   ON pw.subject_id = bs.subject_id
                WHERE bs.book_id = b.id) AS subject_score,
              (SELECT count(*)::int FROM book_authors ba
                WHERE ba.book_id = b.id AND ba.author_id = ANY($4::bigint[])) AS author_score,
              (SELECT count(*)::int FROM loans l
                 JOIN catalogue_entries ce ON ce.id = l.entry_id
                 JOIN editions e ON e.id = ce.edition_id
                WHERE e.book_id = b.id AND l.issued_at > now() - interval '90 days') AS popularity
         FROM books b
        WHERE b.archived_at IS NULL AND b.id <> ALL($1::bigint[])
     )
     SELECT *, (subject_score + 0.8 * author_score + 0.25 * ln(1 + popularity))::float8 AS score
       FROM scored
      WHERE subject_score > 0 OR author_score > 0
      ORDER BY score DESC, available_count DESC, title ASC
      LIMIT $5`,
    [excludedIds, subjectIds, subjectWeights, authorIds, k * 4],
  );

  const subjectWeightsByName = new Map(
    subjects.map((subject) => [subject.name.toLowerCase(), subject.weight]),
  );

  const scored: Recommendation[] = candidates.map((candidate) => {
    const matchedSubjects = (candidate.subjects ?? [])
      .map((subject) => ({ subject, weight: subjectWeightsByName.get(subject.toLowerCase()) ?? 0 }))
      .filter((entry) => entry.weight > 0)
      .sort((a, b) => b.weight - a.weight);

    const authorMatch = authors.find((author) =>
      (candidate.authors ?? "")
        .split(",")
        .map((name) => name.trim().toLowerCase())
        .includes(author.name.toLowerCase()),
    );

    let reason = "Popular at Ashoka Library this term";
    if (authorMatch) {
      reason = `More from ${authorMatch.name}, an author you have been reading`;
    } else if (matchedSubjects.length > 0) {
      reason = `Because you have been reading ${matchedSubjects[0].subject}`;
    } else if (candidate.popularity > 0) {
      reason = "Borrowed often by other readers this term";
    }

    return {
      book: { ...candidate, subjects: candidate.subjects ?? [] },
      score: candidate.score,
      reason,
    };
  });

  return {
    coldStart: false,
    profileSize: subjects.length,
    items: diversify(scored, k),
  };
}
