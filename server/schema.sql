-- درسیار v2 — اسکیمای دیتابیس
-- هستهٔ ابزار: درس ← جلسات (جزوهٔ متنی) ← فلش‌کارت (SM-2) + چارت درختی تجمعی درس

CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS courses (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL DEFAULT '#6366f1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_courses_user ON courses(user_id);

-- جلسه: هر جلسهٔ کلاس یک جزوهٔ متنی دارد
CREATE TABLE IF NOT EXISTS sessions (
  id           BIGSERIAL PRIMARY KEY,
  course_id    BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  note_text    TEXT NOT NULL DEFAULT '',
  position     INTEGER NOT NULL DEFAULT 1,
  status       TEXT NOT NULL DEFAULT 'draft',   -- draft | processed | failed
  ai_error     TEXT,
  processed_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sessions_course ON sessions(course_id, position);

-- فلش‌کارت با فیلدهای SM-2 (منبع: هوش مصنوعی یا دستی)
CREATE TABLE IF NOT EXISTS flashcards (
  id               BIGSERIAL PRIMARY KEY,
  user_id          BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id        BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  session_id       BIGINT REFERENCES sessions(id) ON DELETE CASCADE,
  front            TEXT NOT NULL,
  back             TEXT NOT NULL,
  source           TEXT NOT NULL DEFAULT 'manual',   -- ai | manual
  easiness         REAL NOT NULL DEFAULT 2.5,
  interval_days    INTEGER NOT NULL DEFAULT 0,
  repetitions      INTEGER NOT NULL DEFAULT 0,
  next_review_date DATE NOT NULL DEFAULT CURRENT_DATE,
  last_reviewed_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards(user_id, next_review_date);
CREATE INDEX IF NOT EXISTS idx_flashcards_course ON flashcards(course_id, id);
CREATE INDEX IF NOT EXISTS idx_flashcards_session ON flashcards(session_id);

-- چارت درختی درس: تجمعی، جلسه‌به‌جلسه رشد می‌کند
CREATE TABLE IF NOT EXISTS chart_nodes (
  id         BIGSERIAL PRIMARY KEY,
  course_id  BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  session_id BIGINT REFERENCES sessions(id) ON DELETE SET NULL,
  parent_id  BIGINT REFERENCES chart_nodes(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  position   INTEGER NOT NULL DEFAULT 1,
  source     TEXT NOT NULL DEFAULT 'manual',   -- ai | manual
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chart_course ON chart_nodes(course_id);
CREATE INDEX IF NOT EXISTS idx_chart_session ON chart_nodes(session_id);
