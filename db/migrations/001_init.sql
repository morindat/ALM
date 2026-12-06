-- =====================================================================
--  Ashoka Library — initial schema
--  Three-level catalogue (work -> edition -> copy), circulation, holds,
--  reading lists, discovery signals, analytics support and audit trail.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------------------------------------------------------------------
--  Enumerated states: an invalid state cannot be stored.
-- ---------------------------------------------------------------------
CREATE TYPE user_role AS ENUM ('STUDENT','PROFESSOR','RESEARCHER','STAFF','LIBRARIAN');
CREATE TYPE copy_status AS ENUM ('AVAILABLE','ON_LOAN','RESERVED','LOST','WITHDRAWN');
CREATE TYPE hold_status AS ENUM ('QUEUED','READY','FULFILLED','CANCELLED','EXPIRED');
CREATE TYPE list_kind AS ENUM ('PERSONAL','COURSE','THEMATIC');
CREATE TYPE list_visibility AS ENUM ('PRIVATE','UNLISTED','INSTITUTION','PUBLIC');
CREATE TYPE collaborator_permission AS ENUM ('VIEWER','EDITOR');

-- ---------------------------------------------------------------------
--  Identity
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       citext NOT NULL UNIQUE,
  full_name   text   NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
  role        user_role NOT NULL DEFAULT 'STUDENT',
  department  text,
  status      text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
  avatar_url  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
--  Catalogue vocabulary
-- ---------------------------------------------------------------------
CREATE TABLE authors (
  id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name citext NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 1 AND 200)
);

CREATE TABLE subjects (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name      citext NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 1 AND 120),
  parent_id bigint REFERENCES subjects(id) ON DELETE RESTRICT
);

CREATE TABLE publishers (
  id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name citext NOT NULL UNIQUE
);

CREATE TABLE media_objects (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bucket      text NOT NULL,
  object_key  text NOT NULL,
  mime        text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
  bytes       integer NOT NULL CHECK (bytes > 0 AND bytes <= 5242880),
  width       integer CHECK (width > 0),
  height      integer CHECK (height > 0),
  sha256      char(64),
  uploaded_by bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bucket, object_key)
);

-- ---------------------------------------------------------------------
--  Catalogue: the intellectual work
-- ---------------------------------------------------------------------
CREATE TABLE books (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title           text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 400),
  subtitle        text,
  description     text,
  pub_year        smallint CHECK (pub_year BETWEEN 1400 AND 2100),
  language        text NOT NULL DEFAULT 'en',
  cover_url       text,
  cover_media_id  bigint REFERENCES media_objects(id) ON DELETE SET NULL,
  available_count integer NOT NULL DEFAULT 0 CHECK (available_count >= 0),
  search_tsv      tsvector NOT NULL DEFAULT ''::tsvector,
  archived_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE book_authors (
  book_id      bigint NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  author_id    bigint NOT NULL REFERENCES authors(id) ON DELETE RESTRICT,
  author_order smallint NOT NULL DEFAULT 1 CHECK (author_order >= 1),
  PRIMARY KEY (book_id, author_id),
  UNIQUE (book_id, author_order)
);

CREATE TABLE book_subjects (
  book_id    bigint NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  subject_id bigint NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  PRIMARY KEY (book_id, subject_id)
);

-- ---------------------------------------------------------------------
--  Catalogue: a published form of the work
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION is_valid_isbn13(p text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT p ~ '^[0-9]{13}$' AND (
    (SELECT sum(substr(p, i, 1)::int * CASE WHEN i % 2 = 1 THEN 1 ELSE 3 END)
       FROM generate_series(1, 12) AS i)
    + substr(p, 13, 1)::int
  ) % 10 = 0;
$$;

CREATE TABLE editions (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  book_id           bigint NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
  publisher_id      bigint REFERENCES publishers(id) ON DELETE SET NULL,
  isbn13            char(13) UNIQUE CHECK (isbn13 IS NULL OR is_valid_isbn13(isbn13::text)),
  year              smallint CHECK (year BETWEEN 1400 AND 2100),
  pages             integer CHECK (pages > 0),
  format            text NOT NULL DEFAULT 'paperback',
  edition_statement text
);

-- ---------------------------------------------------------------------
--  Holds: future demand, attached to the work (title), not to a copy
-- ---------------------------------------------------------------------
CREATE TABLE holds (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  book_id     bigint NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  queue_seq   bigint NOT NULL CHECK (queue_seq > 0),
  status      hold_status NOT NULL DEFAULT 'QUEUED',
  placed_at   timestamptz NOT NULL DEFAULT now(),
  notified_at timestamptz,
  expires_at  timestamptz,
  closed_at   timestamptz,
  UNIQUE (book_id, queue_seq)
);

-- ---------------------------------------------------------------------
--  Catalogue: one physical object on a shelf = the only loanable level
-- ---------------------------------------------------------------------
CREATE TABLE catalogue_entries (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  edition_id       bigint NOT NULL REFERENCES editions(id) ON DELETE RESTRICT,
  barcode          text NOT NULL UNIQUE,
  call_no          text,
  location         text,
  status           copy_status NOT NULL DEFAULT 'AVAILABLE',
  reserved_hold_id bigint REFERENCES holds(id) ON DELETE SET NULL
                     DEFERRABLE INITIALLY DEFERRED,
  acquired_at      date NOT NULL DEFAULT CURRENT_DATE,
  condition        text NOT NULL DEFAULT 'good',
  -- A RESERVED copy must name the hold it is reserved for; no other state may.
  CONSTRAINT reserved_implies_hold
    CHECK ((status = 'RESERVED') = (reserved_hold_id IS NOT NULL))
);

-- ---------------------------------------------------------------------
--  Circulation policy and loans
-- ---------------------------------------------------------------------
CREATE TABLE loan_policies (
  role                  user_role NOT NULL,
  loan_days             integer NOT NULL CHECK (loan_days BETWEEN 1 AND 365),
  max_loans             integer NOT NULL CHECK (max_loans BETWEEN 1 AND 100),
  fine_paise_per_day    integer NOT NULL CHECK (fine_paise_per_day >= 0),
  fine_threshold_paise  integer NOT NULL DEFAULT 0 CHECK (fine_threshold_paise >= 0),
  effective_from        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role, effective_from)
);

CREATE TABLE loans (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_id    bigint NOT NULL REFERENCES catalogue_entries(id) ON DELETE RESTRICT,
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  issued_by   bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  issued_at   timestamptz NOT NULL DEFAULT now(),
  due_at      timestamptz NOT NULL,
  returned_at timestamptz,
  renewals    smallint NOT NULL DEFAULT 0 CHECK (renewals BETWEEN 0 AND 5),
  fine_paise  integer NOT NULL DEFAULT 0 CHECK (fine_paise >= 0),
  CHECK (due_at > issued_at),
  -- At most one open loan per copy, enforced by the database rather than code.
  CONSTRAINT one_open_loan_per_copy
    EXCLUDE USING gist (
      entry_id WITH =,
      tstzrange(issued_at, COALESCE(returned_at, 'infinity'::timestamptz)) WITH &&
    ) WHERE (returned_at IS NULL)
);

-- ---------------------------------------------------------------------
--  Curation: reading lists, collaborators and ordered items
-- ---------------------------------------------------------------------
CREATE TABLE reading_lists (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id         bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title            text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description      text CHECK (char_length(description) <= 2000),
  list_kind        list_kind NOT NULL DEFAULT 'PERSONAL',
  visibility       list_visibility NOT NULL DEFAULT 'PRIVATE',
  course_code      text,
  term             text,
  is_authoritative boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE list_items (
  id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  list_id  bigint NOT NULL REFERENCES reading_lists(id) ON DELETE CASCADE,
  book_id  bigint NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
  position numeric(20,6) NOT NULL CHECK (position > 0),
  note     text CHECK (char_length(note) <= 1000),
  added_by bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  added_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (list_id, book_id),
  UNIQUE (list_id, position)
);

CREATE TABLE list_collaborators (
  list_id      bigint NOT NULL REFERENCES reading_lists(id) ON DELETE CASCADE,
  user_id      bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission   collaborator_permission NOT NULL DEFAULT 'VIEWER',
  invited_by   bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  accepted_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (list_id, user_id),
  CHECK (user_id <> invited_by)
);

-- ---------------------------------------------------------------------
--  Personal reading profile signals
-- ---------------------------------------------------------------------
CREATE TABLE wishlist_items (
  user_id    bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id    bigint NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, book_id)
);

CREATE TABLE book_ratings (
  user_id    bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id    bigint NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  rating     smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, book_id)
);

-- ---------------------------------------------------------------------
--  Notifications (outbox), audit trail
-- ---------------------------------------------------------------------
CREATE TABLE notifications (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic      text NOT NULL,
  payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at    timestamptz
);

CREATE TABLE audit_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id    bigint REFERENCES users(id) ON DELETE SET NULL,
  action      text NOT NULL,
  target_type text NOT NULL,
  target_id   text,
  detail      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
--  Triggers: search vector, availability counter, updated_at
-- ---------------------------------------------------------------------

-- Weighted text vector: title A, authors B, subjects C.
CREATE OR REPLACE FUNCTION books_search_vector() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  author_text  text;
  subject_text text;
BEGIN
  SELECT coalesce(string_agg(a.name, ' ' ORDER BY ba.author_order), '')
    INTO author_text
    FROM book_authors ba JOIN authors a ON a.id = ba.author_id
   WHERE ba.book_id = NEW.id;

  SELECT coalesce(string_agg(s.name, ' ' ORDER BY s.name), '')
    INTO subject_text
    FROM book_subjects bs JOIN subjects s ON s.id = bs.subject_id
   WHERE bs.book_id = NEW.id;

  NEW.search_tsv :=
      setweight(to_tsvector('english', coalesce(NEW.title, '') || ' ' || coalesce(NEW.subtitle, '')), 'A')
   || setweight(to_tsvector('english', author_text), 'B')
   || setweight(to_tsvector('english', subject_text), 'C');
  RETURN NEW;
END;
$$;

CREATE TRIGGER books_search_vector_trg
BEFORE INSERT OR UPDATE ON books
FOR EACH ROW EXECUTE FUNCTION books_search_vector();

-- Recompute the owning book's vector when authorship or classification changes.
CREATE OR REPLACE FUNCTION refresh_book_search_vector() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_book_id bigint;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_book_id := OLD.book_id;
  ELSE
    v_book_id := NEW.book_id;
  END IF;
  UPDATE books SET search_tsv = search_tsv WHERE id = v_book_id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER book_authors_search_trg
AFTER INSERT OR UPDATE OR DELETE ON book_authors
FOR EACH ROW EXECUTE FUNCTION refresh_book_search_vector();

CREATE TRIGGER book_subjects_search_trg
AFTER INSERT OR UPDATE OR DELETE ON book_subjects
FOR EACH ROW EXECUTE FUNCTION refresh_book_search_vector();

-- Availability is derived from copy state; this trigger is the single
-- choke point that maintains the denormalised counter in the same
-- transaction as every copy transition.
CREATE OR REPLACE FUNCTION sync_book_available_count() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_delta   integer := 0;
  v_book_id bigint;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'AVAILABLE' THEN v_delta := 1; END IF;
    SELECT book_id INTO v_book_id FROM editions WHERE id = NEW.edition_id;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.status = 'AVAILABLE' THEN v_delta := -1; END IF;
    SELECT book_id INTO v_book_id FROM editions WHERE id = OLD.edition_id;
  ELSE
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      v_delta := (CASE WHEN NEW.status = 'AVAILABLE' THEN 1 ELSE 0 END)
               - (CASE WHEN OLD.status = 'AVAILABLE' THEN 1 ELSE 0 END);
    END IF;
    SELECT book_id INTO v_book_id FROM editions WHERE id = NEW.edition_id;
  END IF;

  IF v_delta <> 0 AND v_book_id IS NOT NULL THEN
    UPDATE books SET available_count = available_count + v_delta WHERE id = v_book_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER catalogue_entries_availability_ins_trg
AFTER INSERT ON catalogue_entries
FOR EACH ROW EXECUTE FUNCTION sync_book_available_count();

CREATE TRIGGER catalogue_entries_availability_upd_trg
AFTER UPDATE OF status, edition_id ON catalogue_entries
FOR EACH ROW EXECUTE FUNCTION sync_book_available_count();

CREATE TRIGGER catalogue_entries_availability_del_trg
AFTER DELETE ON catalogue_entries
FOR EACH ROW EXECUTE FUNCTION sync_book_available_count();

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER books_updated_at_trg
BEFORE UPDATE ON books
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER reading_lists_updated_at_trg
BEFORE UPDATE ON reading_lists
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER book_ratings_updated_at_trg
BEFORE UPDATE ON book_ratings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
--  Indexes: one per access path, each serving a named query.
-- ---------------------------------------------------------------------
CREATE INDEX books_search_gin ON books USING gin (search_tsv);
CREATE INDEX books_title_trgm ON books USING gin (title gin_trgm_ops);
CREATE INDEX books_year_idx   ON books (pub_year) WHERE archived_at IS NULL;
CREATE INDEX books_avail_idx  ON books (available_count DESC) WHERE archived_at IS NULL;
CREATE INDEX books_keyset_idx ON books (created_at DESC, id DESC);
CREATE INDEX books_language_idx ON books (language) WHERE archived_at IS NULL;

CREATE INDEX authors_name_idx ON authors (lower(name::text) text_pattern_ops);
CREATE INDEX book_authors_by_author  ON book_authors (author_id, book_id);
CREATE INDEX book_subjects_by_subject ON book_subjects (subject_id, book_id);
CREATE INDEX editions_book_idx ON editions (book_id);
CREATE INDEX catalogue_entries_edition_idx ON catalogue_entries (edition_id);
CREATE INDEX catalogue_entries_status_idx ON catalogue_entries (status);

CREATE INDEX loans_due_idx ON loans (due_at) WHERE returned_at IS NULL;
CREATE INDEX loans_user_open_idx ON loans (user_id) WHERE returned_at IS NULL;
CREATE INDEX loans_user_history_idx ON loans (user_id, returned_at DESC);
CREATE INDEX loans_book_idx ON loans (entry_id, issued_at DESC);

CREATE INDEX holds_queue_idx ON holds (book_id, status, queue_seq);
CREATE UNIQUE INDEX holds_one_live_per_member
  ON holds (book_id, user_id) WHERE status IN ('QUEUED','READY');
CREATE INDEX holds_user_idx ON holds (user_id, status);

CREATE INDEX lists_visible_idx ON reading_lists (visibility, updated_at DESC)
  WHERE visibility IN ('INSTITUTION','PUBLIC');
CREATE INDEX lists_owner_idx ON reading_lists (owner_id, updated_at DESC);
CREATE UNIQUE INDEX lists_owner_title_uq ON reading_lists (owner_id, lower(title));
CREATE INDEX list_items_order_idx ON list_items (list_id, position);
CREATE INDEX list_items_book_idx ON list_items (book_id);
CREATE INDEX list_collaborators_user_idx ON list_collaborators (user_id);

CREATE INDEX wishlist_user_idx ON wishlist_items (user_id, created_at DESC);
CREATE INDEX ratings_book_idx ON book_ratings (book_id);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);
