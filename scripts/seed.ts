/**
 * Seeds a realistic demo library.
 *
 * Catalogue metadata and cover ids come from the public Open Library
 * Search API (https://openlibrary.org/dev/docs/api/search). Responses are
 * cached in .cache/ so seeding is fast and repeatable; if the API is
 * unreachable the bundled fallback catalogue is used. Members, loans,
 * holds and reading lists are synthetic.
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Client, types } from "pg";

types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));

// ---------------------------------------------------------------------
//  Types and catalogue source
// ---------------------------------------------------------------------
interface SeedBook {
  title: string;
  subtitle?: string;
  authors: string[];
  pubYear?: number;
  isbn13?: string;
  publisher?: string;
  pages?: number;
  subjects: string[];
  coverId?: number;
  language?: string;
}

interface CuratedWork {
  title: string;
  author: string;
  category: string;
}

/**
 * A deliberate, academic starter catalogue. Metadata and covers for each
 * work are resolved through the public Open Library Search API; keeping the
 * list curated is what makes the demo browsable while still using live data.
 */
const CURATED: CuratedWork[] = [
  // Literature
  { title: "Things Fall Apart", author: "Chinua Achebe", category: "Literature" },
  { title: "Beloved", author: "Toni Morrison", category: "Literature" },
  { title: "One Hundred Years of Solitude", author: "Gabriel García Márquez", category: "Literature" },
  { title: "The Remains of the Day", author: "Kazuo Ishiguro", category: "Literature" },
  { title: "Mrs Dalloway", author: "Virginia Woolf", category: "Literature" },
  { title: "Midnight's Children", author: "Salman Rushdie", category: "Literature" },
  { title: "The God of Small Things", author: "Arundhati Roy", category: "Literature" },
  { title: "Pride and Prejudice", author: "Jane Austen", category: "Literature" },
  { title: "Frankenstein", author: "Mary Shelley", category: "Literature" },
  { title: "The Picture of Dorian Gray", author: "Oscar Wilde", category: "Literature" },
  { title: "To the Lighthouse", author: "Virginia Woolf", category: "Literature" },
  { title: "Half of a Yellow Sun", author: "Chimamanda Ngozi Adichie", category: "Literature" },
  // Science Fiction
  { title: "The Left Hand of Darkness", author: "Ursula K. Le Guin", category: "Science Fiction" },
  { title: "The Dispossessed", author: "Ursula K. Le Guin", category: "Science Fiction" },
  { title: "Dune", author: "Frank Herbert", category: "Science Fiction" },
  { title: "Foundation", author: "Isaac Asimov", category: "Science Fiction" },
  { title: "Neuromancer", author: "William Gibson", category: "Science Fiction" },
  { title: "Solaris", author: "Stanisław Lem", category: "Science Fiction" },
  { title: "The Three-Body Problem", author: "Liu Cixin", category: "Science Fiction" },
  { title: "Kindred", author: "Octavia E. Butler", category: "Science Fiction" },
  { title: "A Canticle for Leibowitz", author: "Walter M. Miller Jr.", category: "Science Fiction" },
  // Philosophy
  { title: "A Theory of Justice", author: "John Rawls", category: "Philosophy" },
  { title: "The Structure of Scientific Revolutions", author: "Thomas S. Kuhn", category: "Philosophy" },
  { title: "The Second Sex", author: "Simone de Beauvoir", category: "Philosophy" },
  { title: "Meditations", author: "Marcus Aurelius", category: "Philosophy" },
  { title: "The Problems of Philosophy", author: "Bertrand Russell", category: "Philosophy" },
  { title: "Being and Nothingness", author: "Jean-Paul Sartre", category: "Philosophy" },
  { title: "Nicomachean Ethics", author: "Aristotle", category: "Philosophy" },
  { title: "The Republic", author: "Plato", category: "Philosophy" },
  { title: "Thus Spoke Zarathustra", author: "Friedrich Nietzsche", category: "Philosophy" },
  { title: "The Human Condition", author: "Hannah Arendt", category: "Philosophy" },
  // Political Theory
  { title: "The Prince", author: "Niccolò Machiavelli", category: "Political Theory" },
  { title: "On Liberty", author: "John Stuart Mill", category: "Political Theory" },
  { title: "The Wealth of Nations", author: "Adam Smith", category: "Political Theory" },
  { title: "The Idea of Justice", author: "Amartya Sen", category: "Political Theory" },
  { title: "Development as Freedom", author: "Amartya Sen", category: "Political Theory" },
  { title: "Orientalism", author: "Edward W. Said", category: "Political Theory" },
  { title: "The Origins of Totalitarianism", author: "Hannah Arendt", category: "Political Theory" },
  { title: "The Communist Manifesto", author: "Karl Marx", category: "Political Theory" },
  { title: "Democracy in America", author: "Alexis de Tocqueville", category: "Political Theory" },
  { title: "The Social Contract", author: "Jean-Jacques Rousseau", category: "Political Theory" },
  // History
  { title: "Sapiens: A Brief History of Humankind", author: "Yuval Noah Harari", category: "History" },
  { title: "The Guns of August", author: "Barbara W. Tuchman", category: "History" },
  { title: "The Making of the English Working Class", author: "E. P. Thompson", category: "History" },
  { title: "India after Gandhi", author: "Ramachandra Guha", category: "History" },
  { title: "The Silk Roads", author: "Peter Frankopan", category: "History" },
  { title: "Postwar", author: "Tony Judt", category: "History" },
  { title: "The Wretched of the Earth", author: "Frantz Fanon", category: "History" },
  { title: "Provincializing Europe", author: "Dipesh Chakrabarty", category: "History" },
  { title: "The Discovery of India", author: "Jawaharlal Nehru", category: "History" },
  { title: "The Age of Revolution", author: "Eric Hobsbawm", category: "History" },
  // Computer Science
  { title: "Structure and Interpretation of Computer Programs", author: "Harold Abelson", category: "Computer Science" },
  { title: "Designing Data-Intensive Applications", author: "Martin Kleppmann", category: "Computer Science" },
  { title: "The Pragmatic Programmer", author: "Andrew Hunt", category: "Computer Science" },
  { title: "The Mythical Man-Month", author: "Frederick P. Brooks Jr.", category: "Computer Science" },
  { title: "Introduction to Algorithms", author: "Thomas H. Cormen", category: "Computer Science" },
  { title: "The Art of Computer Programming", author: "Donald E. Knuth", category: "Computer Science" },
  { title: "Compilers: Principles, Techniques, and Tools", author: "Alfred V. Aho", category: "Computer Science" },
  { title: "The C Programming Language", author: "Brian W. Kernighan", category: "Computer Science" },
  { title: "Gödel, Escher, Bach", author: "Douglas R. Hofstadter", category: "Computer Science" },
  { title: "Artificial Intelligence: A Modern Approach", author: "Stuart Russell", category: "Computer Science" },
  // Mathematics
  { title: "A Mathematician's Apology", author: "G. H. Hardy", category: "Mathematics" },
  { title: "How to Solve It", author: "George Pólya", category: "Mathematics" },
  { title: "Flatland", author: "Edwin A. Abbott", category: "Mathematics" },
  { title: "The Man Who Knew Infinity", author: "Robert Kanigel", category: "Mathematics" },
  { title: "Concrete Mathematics", author: "Ronald L. Graham", category: "Mathematics" },
  { title: "Linear Algebra Done Right", author: "Sheldon Axler", category: "Mathematics" },
  { title: "Principia Mathematica", author: "Alfred North Whitehead", category: "Mathematics" },
  { title: "The Joy of X", author: "Steven Strogatz", category: "Mathematics" },
  // Physics
  { title: "A Brief History of Time", author: "Stephen Hawking", category: "Physics" },
  { title: "The Fabric of the Cosmos", author: "Brian Greene", category: "Physics" },
  { title: "The Feynman Lectures on Physics", author: "Richard P. Feynman", category: "Physics" },
  { title: "Six Easy Pieces", author: "Richard P. Feynman", category: "Physics" },
  { title: "The Elegant Universe", author: "Brian Greene", category: "Physics" },
  { title: "The Character of Physical Law", author: "Richard Feynman", category: "Physics" },
  { title: "Einstein: His Life and Universe", author: "Walter Isaacson", category: "Physics" },
  { title: "The First Three Minutes", author: "Steven Weinberg", category: "Physics" },
  // Economics
  { title: "Capital in the Twenty-First Century", author: "Thomas Piketty", category: "Economics" },
  { title: "Thinking, Fast and Slow", author: "Daniel Kahneman", category: "Economics" },
  { title: "The Theory of the Leisure Class", author: "Thorstein Veblen", category: "Economics" },
  { title: "The Great Transformation", author: "Karl Polanyi", category: "Economics" },
  { title: "The General Theory of Employment, Interest and Money", author: "John Maynard Keynes", category: "Economics" },
  { title: "Poor Economics", author: "Abhijit V. Banerjee", category: "Economics" },
  { title: "Why Nations Fail", author: "Daron Acemoglu", category: "Economics" },
  { title: "The Undercover Economist", author: "Tim Harford", category: "Economics" },
  { title: "The Entrepreneurial State", author: "Mariana Mazzucato", category: "Economics" },
  // Sociology
  { title: "The Protestant Ethic and the Spirit of Capitalism", author: "Max Weber", category: "Sociology" },
  { title: "Distinction", author: "Pierre Bourdieu", category: "Sociology" },
  { title: "The Souls of Black Folk", author: "W. E. B. Du Bois", category: "Sociology" },
  { title: "The Sociological Imagination", author: "C. Wright Mills", category: "Sociology" },
  { title: "The Presentation of Self in Everyday Life", author: "Erving Goffman", category: "Sociology" },
  { title: "Bowling Alone", author: "Robert D. Putnam", category: "Sociology" },
  { title: "Caste", author: "Isabel Wilkerson", category: "Sociology" },
  { title: "The Golden Bough", author: "James George Frazer", category: "Sociology" },
  // Art History
  { title: "The Story of Art", author: "E. H. Gombrich", category: "Art History" },
  { title: "Art Through the Ages", author: "Helen Gardner", category: "Art History" },
  { title: "Ways of Seeing", author: "John Berger", category: "Art History" },
  { title: "The Stones of Venice", author: "John Ruskin", category: "Art History" },
  { title: "The Social History of Art", author: "Arnold Hauser", category: "Art History" },
  { title: "History of Art", author: "H. W. Janson", category: "Art History" },
  { title: "The Shock of the New", author: "Robert Hughes", category: "Art History" },
  // Poetry
  { title: "Leaves of Grass", author: "Walt Whitman", category: "Poetry" },
  { title: "The Waste Land", author: "T. S. Eliot", category: "Poetry" },
  { title: "Ariel", author: "Sylvia Plath", category: "Poetry" },
  { title: "The Divine Comedy", author: "Dante Alighieri", category: "Poetry" },
  { title: "The Canterbury Tales", author: "Geoffrey Chaucer", category: "Poetry" },
  { title: "The Prophet", author: "Kahlil Gibran", category: "Poetry" },
  { title: "Omeros", author: "Derek Walcott", category: "Poetry" },
  { title: "Selected Poems", author: "Emily Dickinson", category: "Poetry" },
];

const CACHE_DIR = path.join(process.cwd(), ".cache");
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CATALOGUE_CACHE = path.join(CACHE_DIR, "catalogue-v4.json");

const SUBJECT_NOISE =
  /(large type|open library|staff pick|in library|protected daisy|accessible|internet archive|reading level|juvenile|boxed set|best seller|new york times|award winner|book club|collection|series)/i;

/**
 * Secondary subjects from Open Library are crowdsourced and often noisy
 * ("Addresses, essays, lectures", untranslated French headings). Facets are
 * restricted to this vocabulary so the catalogue stays legible.
 */
const CANONICAL_SUBJECTS = [
  "Literature",
  "Science Fiction",
  "Poetry",
  "Philosophy",
  "Political Theory",
  "History",
  "Computer Science",
  "Mathematics",
  "Physics",
  "Economics",
  "Sociology",
  "Art History",
  "Psychology",
  "Gender Studies",
  "Science",
  "Religion",
  "Law",
  "Anthropology",
  "Cultural Studies",
  "Postcolonial Studies",
  "Literary Criticism",
  "Ethics",
  "Logic",
  "Engineering",
  "Technology",
  "Environment",
  "Race Studies",
  "Classics",
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .map((word) =>
      word.length <= 2 ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(" ");
}

function cleanSubjects(raw: string[], category: string): string[] {
  const out: string[] = [category];
  for (const candidate of raw) {
    const value = candidate.trim().replace(/\s+/g, " ");
    if (!value || value.length < 3 || value.length > 42) continue;
    if (SUBJECT_NOISE.test(value)) continue;
    const canonical = CANONICAL_SUBJECTS.find(
      (subject) => normalize(subject) === normalize(value),
    );
    if (!canonical) continue;
    if (out.some((existing) => normalize(existing) === normalize(canonical))) continue;
    out.push(canonical);
    if (out.length === 3) break;
  }
  return out;
}

function validIsbn13(value: string): boolean {
  const digits = value.replace(/[^0-9Xx]/g, "");
  if (!/^[0-9]{13}$/.test(digits)) return false;
  const sum = digits
    .slice(0, 12)
    .split("")
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === Number(digits[12]);
}

function isbn10To13(value: string): string | undefined {
  if (!/^[0-9]{9}[0-9X]$/.test(value)) return undefined;
  const core = `978${value.slice(0, 9)}`;
  const sum = core
    .split("")
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return `${core}${(10 - (sum % 10)) % 10}`;
}

function pickIsbn(values: string[] | undefined): string | undefined {
  if (!values) return undefined;
  for (const raw of values) {
    const digits = raw.replace(/[^0-9Xx]/g, "");
    if (/^[0-9]{13}$/.test(digits) && validIsbn13(digits)) return digits;
    if (/^[0-9]{9}[0-9X]$/.test(digits)) {
      const converted = isbn10To13(digits);
      if (converted && validIsbn13(converted)) return converted;
    }
  }
  return undefined;
}

function mapLanguage(codes: string[] | undefined): string {
  const code = codes?.[0]?.slice(0, 3).toLowerCase();
  const map: Record<string, string> = {
    eng: "en",
    fre: "fr",
    ger: "de",
    spa: "es",
    ita: "it",
    por: "pt",
    rus: "ru",
    ara: "ar",
    hin: "hi",
    ben: "bn",
    san: "sa",
    lat: "la",
  };
  return (code && map[code]) || "en";
}

function pickPublisher(values: string[] | undefined): string | undefined {
  if (!values || values.length === 0) return undefined;
  const preferred =
    /(oxford|cambridge|harvard|princeton|routledge|penguin|vintage|faber|knopf|harper|macmillan|mit press|o'reilly|addison|wiley|springer|verso|basic books|university press)/i;
  const match = values.find((value) => preferred.test(value) && value.length <= 60);
  return (match ?? values.find((value) => value.length <= 60) ?? values[0]).trim();
}

interface OpenLibraryDoc {
  title?: string;
  subtitle?: string;
  author_name?: string[];
  first_publish_year?: number;
  isbn?: string[];
  publisher?: string[];
  cover_i?: number;
  language?: string[];
  subject?: string[];
  number_of_pages_median?: number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchCuratedWork(work: CuratedWork): Promise<SeedBook> {
  const fields = [
    "title",
    "subtitle",
    "author_name",
    "first_publish_year",
    "isbn",
    "publisher",
    "cover_i",
    "language",
    "subject",
    "number_of_pages_median",
  ].join(",");
  const url = `https://openlibrary.org/search.json?title=${encodeURIComponent(
    work.title,
  )}&author=${encodeURIComponent(work.author)}&limit=3&fields=${fields}`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "AshokaLibrary/1.0 (CS-3810 course project)" },
        signal: AbortSignal.timeout(30_000),
      });
      if (response.status === 429) {
        await sleep(2_000);
        continue;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as { docs?: OpenLibraryDoc[] };
      const docs = data.docs ?? [];
      const doc =
        docs.find((candidate) => normalize(candidate.title ?? "") === normalize(work.title)) ??
        docs[0];
      if (!doc) break;
      const authors = (doc.author_name ?? []).map((name) => name.trim()).filter(Boolean);
      return {
        title: work.title,
        subtitle: doc.subtitle?.trim() || undefined,
        authors: authors.length > 0 ? Array.from(new Set(authors)).slice(0, 4) : [work.author],
        pubYear: doc.first_publish_year,
        isbn13: pickIsbn(doc.isbn),
        publisher: pickPublisher(doc.publisher),
        pages: doc.number_of_pages_median,
        subjects: cleanSubjects(doc.subject ?? [], work.category),
        coverId: typeof doc.cover_i === "number" ? doc.cover_i : undefined,
        language: mapLanguage(doc.language),
      };
    } catch (error) {
      if (attempt === 1) {
        console.warn(`  ! ${work.title}: ${(error as Error).message}`);
      } else {
        await sleep(750);
      }
    }
  }

  return { title: work.title, authors: [work.author], subjects: [work.category] };
}

function loadFallback(): SeedBook[] {
  const file = path.join(process.cwd(), "db", "seed-books.fallback.json");
  return JSON.parse(readFileSync(file, "utf8")) as SeedBook[];
}

async function buildCatalogue(): Promise<{ books: SeedBook[]; source: string }> {
  mkdirSync(CACHE_DIR, { recursive: true });
  if (existsSync(CATALOGUE_CACHE) && Date.now() - statSync(CATALOGUE_CACHE).mtimeMs < CACHE_TTL_MS) {
    try {
      const cached = JSON.parse(readFileSync(CATALOGUE_CACHE, "utf8")) as {
        books: SeedBook[];
        source: string;
      };
      if (cached.books.length === CURATED.length) {
        console.log(`Using cached catalogue (${cached.books.length} works).`);
        return cached;
      }
    } catch {
      // fall through to a fresh fetch
    }
  }

  console.log(`Resolving metadata for ${CURATED.length} curated works via Open Library…`);
  const books: SeedBook[] = [];
  const batchSize = 4;

  for (let index = 0; index < CURATED.length; index += batchSize) {
    const batch = CURATED.slice(index, index + batchSize);
    const resolved = await Promise.all(batch.map(fetchCuratedWork));
    books.push(...resolved);
    process.stdout.write(
      `  ${String(Math.min(index + batchSize, CURATED.length)).padStart(3)} / ${CURATED.length}\n`,
    );
    await sleep(250);
  }

  const enriched = books.filter((book) => book.coverId != null || book.pubYear != null || book.isbn13);
  if (enriched.length < 20) {
    console.log("Open Library was not reachable; using the bundled fallback catalogue.");
    return { books: loadFallback(), source: "fallback" };
  }

  const payload = { books, source: "openlibrary" };
  writeFileSync(CATALOGUE_CACHE, JSON.stringify(payload, null, 2));
  console.log(`Catalogue ready: ${books.length} works (${enriched.length} enriched from Open Library).`);
  return payload;
}

// ---------------------------------------------------------------------
//  Deterministic pseudo-random helpers
// ---------------------------------------------------------------------
function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(3810);
const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)];
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

// ---------------------------------------------------------------------
//  Seed data definitions
// ---------------------------------------------------------------------
type Role = "STUDENT" | "PROFESSOR" | "RESEARCHER" | "STAFF" | "LIBRARIAN";

interface SeedUser {
  email: string;
  name: string;
  role: Role;
  department: string;
}

const USERS: SeedUser[] = [
  { email: "student@ashoka.edu.in", name: "Aarav Mehta", role: "STUDENT", department: "Computer Science" },
  { email: "professor@ashoka.edu.in", name: "Dr. Meera Rao", role: "PROFESSOR", department: "Political Science" },
  { email: "researcher@ashoka.edu.in", name: "Kabir Shah", role: "RESEARCHER", department: "History" },
  { email: "staff@ashoka.edu.in", name: "Nisha Verma", role: "STAFF", department: "Library Services" },
  { email: "librarian@ashoka.edu.in", name: "Rohan Iyer", role: "LIBRARIAN", department: "Library" },
  { email: "papaa.morindat_ug2024@ashoka.edu.in", name: "Papaa Dennis Morindat", role: "LIBRARIAN", department: "Library" },
  { email: "ananya@ashoka.edu.in", name: "Ananya Bose", role: "STUDENT", department: "Literature" },
  { email: "dev@ashoka.edu.in", name: "Dev Malhotra", role: "STUDENT", department: "Economics" },
  { email: "isha@ashoka.edu.in", name: "Isha Nair", role: "STUDENT", department: "Physics" },
  { email: "farhan@ashoka.edu.in", name: "Farhan Qureshi", role: "STUDENT", department: "History" },
  { email: "tara@ashoka.edu.in", name: "Tara Krishnan", role: "STUDENT", department: "Sociology" },
  { email: "arjun@ashoka.edu.in", name: "Arjun Deshpande", role: "STUDENT", department: "Computer Science" },
  { email: "zoya@ashoka.edu.in", name: "Zoya Khan", role: "STUDENT", department: "Philosophy" },
  { email: "neel@ashoka.edu.in", name: "Neel Gupta", role: "RESEARCHER", department: "Physics" },
  { email: "priya@ashoka.edu.in", name: "Priya Menon", role: "PROFESSOR", department: "Literature" },
  { email: "sameer@ashoka.edu.in", name: "Sameer Ali", role: "STAFF", department: "Administration" },
];

const LIBRARIAN_EMAILS = new Set(USERS.filter((user) => user.role === "LIBRARIAN").map((user) => user.email));
const BORROWERS = USERS.filter((user) => !LIBRARIAN_EMAILS.has(user.email));

interface Policy {
  role: Role;
  loanDays: number;
  maxLoans: number;
  finePaise: number;
  thresholdPaise: number;
}

const POLICIES: Policy[] = [
  { role: "STUDENT", loanDays: 21, maxLoans: 5, finePaise: 500, thresholdPaise: 10_000 },
  { role: "PROFESSOR", loanDays: 60, maxLoans: 15, finePaise: 500, thresholdPaise: 20_000 },
  { role: "RESEARCHER", loanDays: 90, maxLoans: 20, finePaise: 300, thresholdPaise: 10_000 },
  { role: "STAFF", loanDays: 30, maxLoans: 10, finePaise: 500, thresholdPaise: 15_000 },
  { role: "LIBRARIAN", loanDays: 30, maxLoans: 20, finePaise: 500, thresholdPaise: 20_000 },
];

// ---------------------------------------------------------------------
//  Main seed
// ---------------------------------------------------------------------
async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");

  const { books: catalogue, source } = await buildCatalogue();
  const client = new Client({ connectionString });
  await client.connect();

  const query = async <T extends Record<string, unknown>>(sql: string, params: unknown[] = []) => {
    const result = await client.query(sql, params);
    return result.rows as T[];
  };

  try {
    await client.query("BEGIN");

    console.log("Clearing existing demo data…");
    await client.query(`
      TRUNCATE TABLE
        audit_log, notifications, book_ratings, wishlist_items,
        list_collaborators, list_items, reading_lists,
        loans, catalogue_entries, holds, editions, book_subjects,
        book_authors, books, publishers, subjects, authors,
        loan_policies, users
      RESTART IDENTITY CASCADE
    `);

    // ---------------- users & policies ----------------
    const userIds = new Map<string, number>();
    for (const user of USERS) {
      const [row] = await query<{ id: number }>(
        `INSERT INTO users (email, full_name, role, department) VALUES ($1,$2,$3,$4) RETURNING id`,
        [user.email, user.name, user.role, user.department],
      );
      userIds.set(user.email, row.id);
    }
    for (const policy of POLICIES) {
      await client.query(
        `INSERT INTO loan_policies
           (role, loan_days, max_loans, fine_paise_per_day, fine_threshold_paise, effective_from)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [policy.role, policy.loanDays, policy.maxLoans, policy.finePaise, policy.thresholdPaise, daysAgo(365)],
      );
    }

    const librarianId = userIds.get("papaa.morindat_ug2024@ashoka.edu.in")!;
    const policyByRole = new Map(POLICIES.map((policy) => [policy.role, policy]));

    // ---------------- catalogue ----------------
    console.log(`Inserting ${catalogue.length} works, editions and copies…`);
    interface SeededCopy {
      id: number;
      bookId: number;
      status: "AVAILABLE" | "ON_LOAN" | "RESERVED";
    }
    interface SeededBook {
      id: number;
      title: string;
      authors: string[];
      subjects: string[];
      copies: SeededCopy[];
    }

    const seededBooks: SeededBook[] = [];
    const usedIsbns = new Set<string>();

    for (let index = 0; index < catalogue.length; index += 1) {
      const book = catalogue[index];
      const coverUrl =
        book.coverId != null ? `https://covers.openlibrary.org/b/id/${book.coverId}-L.jpg` : null;

      const [bookRow] = await query<{ id: number }>(
        `INSERT INTO books (title, subtitle, pub_year, language, cover_url)
         VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [book.title, book.subtitle ?? null, book.pubYear ?? null, book.language ?? "en", coverUrl],
      );
      const bookId = bookRow.id;

      const authorNames = Array.from(new Set(book.authors)).slice(0, 4);
      for (let position = 0; position < authorNames.length; position += 1) {
        const [author] = await query<{ id: number }>(
          `INSERT INTO authors (name) VALUES ($1)
           ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
          [authorNames[position]],
        );
        await client.query(
          `INSERT INTO book_authors (book_id, author_id, author_order) VALUES ($1,$2,$3)
           ON CONFLICT DO NOTHING`,
          [bookId, author.id, position + 1],
        );
      }

      for (const subjectName of book.subjects) {
        const [subject] = await query<{ id: number }>(
          `INSERT INTO subjects (name) VALUES ($1)
           ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
          [subjectName],
        );
        await client.query(
          `INSERT INTO book_subjects (book_id, subject_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
          [bookId, subject.id],
        );
      }

      let publisherId: number | null = null;
      if (book.publisher) {
        const [publisher] = await query<{ id: number }>(
          `INSERT INTO publishers (name) VALUES ($1)
           ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
          [book.publisher],
        );
        publisherId = publisher.id;
      }

      let isbn = book.isbn13 && !usedIsbns.has(book.isbn13) ? book.isbn13 : null;
      if (isbn) usedIsbns.add(isbn);

      const [edition] = await query<{ id: number }>(
        `INSERT INTO editions (book_id, publisher_id, isbn13, year, pages, format, edition_statement)
         VALUES ($1,$2,$3,$4,$5,'paperback',$6) RETURNING id`,
        [bookId, publisherId, isbn, book.pubYear ?? null, book.pages ?? null, "First edition"],
      );

      const copyCount = 1 + (index % 3);
      const copies: SeededCopy[] = [];
      for (let copyIndex = 0; copyIndex < copyCount; copyIndex += 1) {
        const barcode = `ASH-${String(bookId).padStart(5, "0")}-${String(copyIndex + 1).padStart(2, "0")}`;
        const [copy] = await query<{ id: number }>(
          `INSERT INTO catalogue_entries (edition_id, barcode, call_no, location, acquired_at)
           VALUES ($1,$2,$3,$4,$5) RETURNING id`,
          [
            edition.id,
            barcode,
            `${book.subjects[0]?.slice(0, 3).toUpperCase() ?? "GEN"}-${String(bookId).padStart(4, "0")}`,
            pick(["Reading Room", "Level 2 — East", "Level 3 — North", "Course Reserve"]),
            daysAgo(30 + Math.floor(random() * 600)).toISOString().slice(0, 10),
          ],
        );
        copies.push({ id: copy.id, bookId, status: "AVAILABLE" });
      }

      // A second edition for some works, so the edition selector is real.
      if (index % 4 === 0) {
        const [secondEdition] = await query<{ id: number }>(
          `INSERT INTO editions (book_id, publisher_id, isbn13, year, pages, format, edition_statement)
           VALUES ($1,$2,NULL,$3,$4,'hardback',$5) RETURNING id`,
          [bookId, publisherId, (book.pubYear ?? 1980) + 12, book.pages ?? null, "Anniversary edition"],
        );
        const barcode = `ASH-${String(bookId).padStart(5, "0")}-HB1`;
        const [copy] = await query<{ id: number }>(
          `INSERT INTO catalogue_entries (edition_id, barcode, call_no, location, acquired_at)
           VALUES ($1,$2,$3,'Level 2 — East',$4) RETURNING id`,
          [
            secondEdition.id,
            barcode,
            `${book.subjects[0]?.slice(0, 3).toUpperCase() ?? "GEN"}-${String(bookId).padStart(4, "0")}-H`,
            daysAgo(20 + Math.floor(random() * 200)).toISOString().slice(0, 10),
          ],
        );
        copies.push({ id: copy.id, bookId, status: "AVAILABLE" });
      }

      seededBooks.push({
        id: bookId,
        title: book.title,
        authors: authorNames,
        subjects: book.subjects,
        copies,
      });
    }

    // ---------------- circulation history ----------------
    console.log("Generating loans, holds and queue states…");
    let openLoanCount = 0;
    let closedLoanCount = 0;
    let holdCount = 0;

    const openCounts = new Map<number, number>();
    // Keep a little borrowing headroom on the primary demo account so the
    // circulation desk can issue a book during a walkthrough.
    openCounts.set(userIds.get("student@ashoka.edu.in")!, 3);

    function borrowerWithCapacity(members: SeedUser[], start = 0): SeedUser | null {
      for (let offset = 0; offset < members.length; offset += 1) {
        const member = members[(start + offset) % members.length];
        const userId = userIds.get(member.email)!;
        const policy = policyByRole.get(member.role)!;
        if ((openCounts.get(userId) ?? 0) < policy.maxLoans) return member;
      }
      return null;
    }

    async function createOpenLoan(bookId: number, copyId: number, member: SeedUser) {
      const policy = policyByRole.get(member.role)!;
      const userId = userIds.get(member.email)!;
      const overdue = random() < 0.16;
      const issuedDays = overdue ? policy.loanDays + 3 + Math.floor(random() * 12) : 3 + Math.floor(random() * 18);
      const issuedAt = daysAgo(issuedDays);
      const dueAt = new Date(issuedAt.getTime() + policy.loanDays * 24 * 60 * 60 * 1000);
      await client.query(
        `INSERT INTO loans (entry_id, user_id, issued_by, issued_at, due_at)
         VALUES ($1,$2,$3,$4,$5)`,
        [copyId, userId, librarianId, issuedAt, dueAt],
      );
      await client.query(`UPDATE catalogue_entries SET status = 'ON_LOAN' WHERE id = $1`, [copyId]);
      openCounts.set(userId, (openCounts.get(userId) ?? 0) + 1);
      openLoanCount += 1;
    }

    async function createHold(
      bookId: number,
      member: SeedUser,
      seq: number,
      status: "QUEUED" | "READY",
    ) {
      const placedAt = daysAgo(status === "READY" ? 1 : 4 + Math.floor(random() * 20));
      const expiresAt =
        status === "READY" ? new Date(Date.now() + 48 * 60 * 60 * 1000) : null;
      const [hold] = await query<{ id: number }>(
        `INSERT INTO holds (book_id, user_id, queue_seq, status, placed_at, notified_at, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [
          bookId,
          userIds.get(member.email),
          seq,
          status,
          placedAt,
          status === "READY" ? daysAgo(0.1) : null,
          expiresAt,
        ],
      );
      if (status === "READY") {
        await client.query(
          `INSERT INTO notifications (user_id, topic, payload, created_at)
           VALUES ($1,'hold.ready',$2,$3)`,
          [userIds.get(member.email), JSON.stringify({ bookId, holdId: hold.id }), daysAgo(0.1)],
        );
      }
      holdCount += 1;
      return hold.id;
    }

    for (let index = 0; index < seededBooks.length; index += 1) {
      const book = seededBooks[index];
      const pattern = index % 9;
      const members = [...BORROWERS].sort(() => random() - 0.5);

      if (pattern === 0 || pattern === 2) {
        // Every copy is out (or reserved); a queue exists.
        const reservedIndex = pattern === 2 ? 0 : -1;
        let allCopiesOut = true;
        for (let copyIndex = 0; copyIndex < book.copies.length; copyIndex += 1) {
          const copy = book.copies[copyIndex];
          if (copyIndex === reservedIndex) continue;
          const borrower = borrowerWithCapacity(members, copyIndex);
          if (!borrower) {
            allCopiesOut = false;
            break;
          }
          await createOpenLoan(book.id, copy.id, borrower);
          copy.status = "ON_LOAN";
        }

        if (!allCopiesOut) continue;

        let seq = 1;
        if (pattern === 2) {
          const readyMember = members[members.length - 1];
          const holdId = await createHold(book.id, readyMember, seq, "READY");
          const [reservedCopy] = book.copies;
          await client.query(
            `UPDATE catalogue_entries SET status = 'RESERVED', reserved_hold_id = $2 WHERE id = $1`,
            [reservedCopy.id, holdId],
          );
          reservedCopy.status = "RESERVED";
          seq += 1;
        }

        const queueLength = 2 + (index % 3);
        for (let queueIndex = 0; queueIndex < queueLength; queueIndex += 1) {
          await createHold(book.id, members[queueIndex], seq, "QUEUED");
          seq += 1;
        }
      } else if (pattern === 1 || pattern === 4) {
        // One copy on loan, at least one on the shelf.
        const borrower = borrowerWithCapacity(members, 0);
        if (borrower) {
          await createOpenLoan(book.id, book.copies[0].id, borrower);
          book.copies[0].status = "ON_LOAN";
        }
      }
    }

    // Closed borrowing history: drives analytics and recommendations.
    for (let index = 0; index < seededBooks.length; index += 1) {
      const book = seededBooks[index];
      const historyCount = index % 4;
      for (let h = 0; h < historyCount; h += 1) {
        const member = pick(BORROWERS);
        const policy = policyByRole.get(member.role)!;
        const issuedDays = 150 + Math.floor(random() * 240);
        const issuedAt = daysAgo(issuedDays);
        const dueAt = new Date(issuedAt.getTime() + policy.loanDays * 24 * 60 * 60 * 1000);
        const overdueDays = random() < 0.14 ? 1 + Math.floor(random() * 4) : 0;
        const returnedAt = new Date(dueAt.getTime() + overdueDays * 24 * 60 * 60 * 1000);
        const fine = overdueDays * policy.finePaise;
        await client.query(
          `INSERT INTO loans (entry_id, user_id, issued_by, issued_at, due_at, returned_at, fine_paise)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            pick(book.copies).id,
            userIds.get(member.email),
            librarianId,
            issuedAt,
            dueAt,
            returnedAt,
            fine,
          ],
        );
        closedLoanCount += 1;
      }
    }

    // ---------------- wishlist, ratings ----------------
    const demoStudent = userIds.get("student@ashoka.edu.in")!;
    const demoProfessor = userIds.get("professor@ashoka.edu.in")!;
    const demoResearcher = userIds.get("researcher@ashoka.edu.in")!;
    const secondStudent = userIds.get("ananya@ashoka.edu.in")!;

    for (const book of seededBooks.slice(0, 8)) {
      await client.query(
        `INSERT INTO wishlist_items (user_id, book_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
        [demoStudent, book.id],
      );
    }
    const ratingPlan: Array<[number, number]> = [
      [demoStudent, 5],
      [demoStudent, 4],
      [demoStudent, 5],
      [demoProfessor, 4],
      [demoProfessor, 3],
      [demoResearcher, 5],
      [secondStudent, 4],
    ];
    for (let index = 0; index < ratingPlan.length; index += 1) {
      const [userId, rating] = ratingPlan[index];
      await client.query(
        `INSERT INTO book_ratings (user_id, book_id, rating)
         VALUES ($1,$2,$3) ON CONFLICT (user_id, book_id) DO UPDATE SET rating = EXCLUDED.rating`,
        [userId, seededBooks[(index * 7 + 3) % seededBooks.length].id, rating],
      );
    }

    // ---------------- reading lists ----------------
    console.log("Creating reading lists and collaborators…");
    const bySubject = (subject: string) =>
      seededBooks.filter((book) => book.subjects.includes(subject));

    interface ListPlan {
      ownerId: number;
      title: string;
      description: string;
      kind: "PERSONAL" | "COURSE" | "THEMATIC";
      visibility: "PRIVATE" | "UNLISTED" | "INSTITUTION" | "PUBLIC";
      courseCode?: string;
      term?: string;
      authoritative?: boolean;
      books: SeededBook[];
      notes?: Record<number, string>;
      collaborators?: Array<{ userId: number; permission: "VIEWER" | "EDITOR" }>;
    }

    const political = [...bySubject("Political Theory"), ...bySubject("Philosophy")].slice(0, 8);
    const literature = [...bySubject("Literature"), ...bySubject("Science Fiction")].slice(0, 6);
    const history = [...bySubject("History"), ...bySubject("Sociology")].slice(0, 5);
    const computing = [...bySubject("Computer Science"), ...bySubject("Mathematics")].slice(0, 6);
    const science = [...bySubject("Physics"), ...bySubject("Science")].slice(0, 5);

    const listPlans: ListPlan[] = [
      {
        ownerId: demoProfessor,
        title: "Modern Political Thought",
        description:
          "The authoritative reading list for POL-201. Read the first three before week four; the rest are for the term paper.",
        kind: "COURSE",
        visibility: "INSTITUTION",
        courseCode: "POL-201",
        term: "Monsoon 2026",
        authoritative: true,
        books: political,
        notes: {
          0: "Start here — the framing chapter is dense but essential.",
          2: "Pair with the lecture on distributive justice.",
        },
        collaborators: [{ userId: demoStudent, permission: "VIEWER" }],
      },
      {
        ownerId: demoStudent,
        title: "Books that rewired how I think",
        description:
          "A personal shelf of books that changed the shape of an argument for me. Additions welcome if we share a tutorial.",
        kind: "THEMATIC",
        visibility: "PUBLIC",
        books: literature,
        notes: { 1: "The one I recommend when someone asks where to start." },
        collaborators: [{ userId: secondStudent, permission: "EDITOR" }],
      },
      {
        ownerId: demoStudent,
        title: "Winter break pile",
        description: "No syllabus, no deadline. Just the pile by the bed.",
        kind: "PERSONAL",
        visibility: "PRIVATE",
        books: literature.slice(0, 4),
      },
      {
        ownerId: demoResearcher,
        title: "Institutions, memory and the archive",
        description:
          "Working bibliography for the memory-and-institutions project. Unlisted while it is still moving; link shared by email.",
        kind: "THEMATIC",
        visibility: "UNLISTED",
        books: history,
        notes: { 0: "Key theoretical framing." },
      },
      {
        ownerId: secondStudent,
        title: "Computing, carefully",
        description:
          "Books about building software as if people and decades matter. Recommended for the systems reading group.",
        kind: "THEMATIC",
        visibility: "INSTITUTION",
        books: computing,
        collaborators: [{ userId: demoStudent, permission: "EDITOR" }],
      },
      {
        ownerId: demoProfessor,
        title: "Science and its histories",
        description: "Background reading for the STS seminar; public so visiting students can use it.",
        kind: "THEMATIC",
        visibility: "PUBLIC",
        books: science,
      },
    ];

    for (const plan of listPlans) {
      const [list] = await query<{ id: number }>(
        `INSERT INTO reading_lists
           (owner_id, title, description, list_kind, visibility, course_code, term, is_authoritative)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [
          plan.ownerId,
          plan.title,
          plan.description,
          plan.kind,
          plan.visibility,
          plan.courseCode ?? null,
          plan.term ?? null,
          plan.authoritative ?? false,
        ],
      );

      for (let index = 0; index < plan.books.length; index += 1) {
        await client.query(
          `INSERT INTO list_items (list_id, book_id, position, note, added_by, added_at)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            list.id,
            plan.books[index].id,
            (index + 1) * 1024,
            plan.notes?.[index] ?? null,
            plan.ownerId,
            daysAgo(30 - index),
          ],
        );
      }

      for (const collaborator of plan.collaborators ?? []) {
        await client.query(
          `INSERT INTO list_collaborators (list_id, user_id, permission, invited_by, accepted_at)
           VALUES ($1,$2,$3,$4,$5)`,
          [list.id, collaborator.userId, collaborator.permission, plan.ownerId, daysAgo(25)],
        );
      }
    }

    // ---------------- audit trail ----------------
    await client.query(
      `INSERT INTO audit_log (actor_id, action, target_type, target_id, detail, created_at)
       VALUES ($1,'CATALOGUE_IMPORTED','catalogue','seed',$2,$3)`,
      [
        librarianId,
        JSON.stringify({ source, works: seededBooks.length, note: "Open Library metadata import" }),
        daysAgo(1),
      ],
    );

    // ---------------- reconcile derived availability ----------------
    await client.query(`
      UPDATE books b
         SET available_count = (
           SELECT count(*)
             FROM catalogue_entries ce
             JOIN editions e ON e.id = ce.edition_id
            WHERE e.book_id = b.id AND ce.status = 'AVAILABLE'
         )
    `);

    const [drift] = await query<{ count: number }>(`
      SELECT count(*)::int AS count FROM books b
       WHERE b.available_count <> (
         SELECT count(*) FROM catalogue_entries ce
          JOIN editions e ON e.id = ce.edition_id
         WHERE e.book_id = b.id AND ce.status = 'AVAILABLE')
    `);
    if (drift.count !== 0) throw new Error(`Availability drift after seed: ${drift.count} books`);

    await client.query("COMMIT");

    const [stats] = await query<{
      books: number;
      copies: number;
      users: number;
      lists: number;
      holds: number;
    }>(`
      SELECT
        (SELECT count(*)::int FROM books) AS books,
        (SELECT count(*)::int FROM catalogue_entries) AS copies,
        (SELECT count(*)::int FROM users) AS users,
        (SELECT count(*)::int FROM reading_lists) AS lists,
        (SELECT count(*)::int FROM holds) AS holds
    `);
    const [loanStats] = await query<{ open: number; closed: number }>(`
      SELECT
        count(*) FILTER (WHERE returned_at IS NULL)::int AS open,
        count(*) FILTER (WHERE returned_at IS NOT NULL)::int AS closed
      FROM loans
    `);

    console.log("\nSeed complete.");
    console.log(`  source        ${source}`);
    console.log(`  works         ${stats.books}`);
    console.log(`  copies        ${stats.copies}`);
    console.log(`  members       ${stats.users}`);
    console.log(`  lists         ${stats.lists}`);
    console.log(`  holds         ${stats.holds}`);
    console.log(`  open loans    ${loanStats.open}`);
    console.log(`  closed loans  ${loanStats.closed}`);
    console.log("\nDemo sign-in accounts (DEMO_AUTH=true):");
    for (const email of [
      "student@ashoka.edu.in",
      "professor@ashoka.edu.in",
      "researcher@ashoka.edu.in",
      "staff@ashoka.edu.in",
      "papaa.morindat_ug2024@ashoka.edu.in",
    ]) {
      const user = USERS.find((candidate) => candidate.email === email);
      if (user) console.log(`  ${user.role.padEnd(10)} ${user.email}`);
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
