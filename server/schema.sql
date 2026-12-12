-- درسیار — اسکیمای پایگاه داده (۸ جدول طبق معماری توافق‌شده)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '🎓',
  avatars_owned JSONB NOT NULL DEFAULT '["🎓"]',
  xp INTEGER NOT NULL DEFAULT 0,
  daily_goal_xp INTEGER NOT NULL DEFAULT 100,
  streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  freeze_credits INTEGER NOT NULL DEFAULT 0,
  last_goal_hit_date DATE,
  last_rollover_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS courses (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  semester TEXT,
  color TEXT NOT NULL DEFAULT '#6366f1',
  exam_date DATE,
  total_units INTEGER NOT NULL DEFAULT 0 CHECK (total_units BETWEEN 0 AND 120),
  difficulty INTEGER NOT NULL DEFAULT 3 CHECK (difficulty BETWEEN 1 AND 5),
  buffer_days INTEGER NOT NULL DEFAULT 2 CHECK (buffer_days BETWEEN 0 AND 30),
  off_days JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chapters (
  id SERIAL PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  unit_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT false,
  mastery INTEGER NOT NULL DEFAULT 0 CHECK (mastery BETWEEN 0 AND 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (course_id, unit_number)
);

CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'pdf' CHECK (kind IN ('pdf', 'notes')),
  pdf_source TEXT CHECK (pdf_source IN ('upload', 'link')),
  pdf_url TEXT,
  pdf_data BYTEA,
  pdf_filename TEXT,
  pdf_size INTEGER,
  pdf_mime TEXT,
  page_count INTEGER,
  notes_content TEXT,
  cornell_notes TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- مهاجرت ایمن برای دیتابیس‌های موجود
ALTER TABLE documents ADD COLUMN IF NOT EXISTS page_count INTEGER;

CREATE TABLE IF NOT EXISTS occlusion_boxes (
  id SERIAL PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  w REAL NOT NULL,
  h REAL NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (x >= 0 AND y >= 0 AND w > 0 AND h > 0 AND x + w <= 100.5 AND y + h <= 100.5)
);

CREATE TABLE IF NOT EXISTS blank_sheet_logs (
  id SERIAL PRIMARY KEY,
  chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  self_rating INTEGER NOT NULL CHECK (self_rating BETWEEN 1 AND 3),
  duration_seconds INTEGER NOT NULL DEFAULT 300,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS study_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id INTEGER REFERENCES chapters(id) ON DELETE SET NULL,
  document_id INTEGER REFERENCES documents(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('pomodoro', 'document', 'flashcard', 'blank_sheet')),
  label TEXT,
  minutes INTEGER,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flashcards (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
  chapter_id INTEGER REFERENCES chapters(id) ON DELETE SET NULL,
  document_id INTEGER REFERENCES documents(id) ON DELETE SET NULL,
  page_number INTEGER,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  repetitions INTEGER NOT NULL DEFAULT 0,
  easiness REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  next_review_date DATE NOT NULL DEFAULT CURRENT_DATE,
  last_reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_study_user_created ON study_sessions (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards (user_id, next_review_date);
CREATE INDEX IF NOT EXISTS idx_documents_chapter ON documents (chapter_id);
CREATE INDEX IF NOT EXISTS idx_boxes_doc ON occlusion_boxes (document_id);
CREATE INDEX IF NOT EXISTS idx_blank_chapter ON blank_sheet_logs (chapter_id);
