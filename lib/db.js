'use strict';
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.PPL_DB || path.join(__dirname, '..', 'data', 'ppl.db');

function open() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = DELETE;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  return db;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  level TEXT,
  join_code TEXT UNIQUE NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL DEFAULT 'student',
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  password_hash TEXT NOT NULL,
  birthdate TEXT,
  group_id INTEGER REFERENCES groups(id),
  avatar TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  guardian_name TEXT,
  guardian_phone TEXT,
  guardian_consent_at TEXT,
  consent_text TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS class_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES groups(id),
  title TEXT NOT NULL,
  session_no INTEGER NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  summary TEXT,
  is_locked INTEGER NOT NULL DEFAULT 0,
  attendance_final INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES class_sessions(id),
  student_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'absent',
  marked_by INTEGER,
  marked_at TEXT,
  UNIQUE (session_id, student_id)
);

CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER REFERENCES class_sessions(id),
  type TEXT NOT NULL DEFAULT 'homework',
  title TEXT NOT NULL,
  body TEXT,
  opens_at TEXT,
  closes_at TEXT,
  max_points INTEGER NOT NULL DEFAULT 5,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id),
  student_id INTEGER NOT NULL REFERENCES users(id),
  content TEXT,
  submitted_at TEXT DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'submitted',
  score INTEGER,
  is_late INTEGER NOT NULL DEFAULT 0,
  UNIQUE (assignment_id, student_id)
);

CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'mcq',
  options TEXT NOT NULL,
  correct_index INTEGER NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'easy',
  points INTEGER NOT NULL DEFAULT 1,
  category TEXT
);

CREATE TABLE IF NOT EXISTS point_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES users(id),
  session_id INTEGER,
  rule_code TEXT NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT,
  ref_type TEXT,
  ref_id INTEGER,
  created_by INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  uniq_key TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_point_student ON point_events(student_id, created_at);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rank_tiers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  min_points INTEGER NOT NULL,
  color TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS card_definitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,
  rarity TEXT NOT NULL,
  power INTEGER NOT NULL,
  description TEXT,
  emoji TEXT,
  color1 TEXT,
  color2 TEXT,
  is_tradeable INTEGER NOT NULL DEFAULT 1,
  quick_sell INTEGER NOT NULL DEFAULT 10,
  tier TEXT
);

CREATE TABLE IF NOT EXISTS card_instances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  definition_id INTEGER NOT NULL REFERENCES card_definitions(id),
  owner_id INTEGER REFERENCES users(id),
  source TEXT,
  acquired_at TEXT DEFAULT (datetime('now')),
  is_locked INTEGER NOT NULL DEFAULT 0,
  used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_inst_owner ON card_instances(owner_id);

CREATE TABLE IF NOT EXISTS card_market (
  definition_id INTEGER PRIMARY KEY REFERENCES card_definitions(id),
  base_price INTEGER NOT NULL,
  market_price INTEGER NOT NULL,
  min_price INTEGER NOT NULL,
  max_price INTEGER NOT NULL,
  last_sale_price INTEGER,
  prev_price INTEGER,
  day_open_price INTEGER,
  day_open_date TEXT,
  last_sale_at TEXT
);

CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  definition_id INTEGER NOT NULL REFERENCES card_definitions(id),
  price INTEGER NOT NULL,
  source TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ph ON price_history(definition_id, created_at);

CREATE TABLE IF NOT EXISTS market_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  definition_id INTEGER NOT NULL REFERENCES card_definitions(id),
  side TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  price INTEGER NOT NULL,
  card_instance_id INTEGER,
  coins_held INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT DEFAULT (datetime('now')),
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders ON market_orders(definition_id, side, status, price);

CREATE TABLE IF NOT EXISTS market_sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  buy_order_id INTEGER,
  sell_order_id INTEGER,
  card_instance_id INTEGER,
  definition_id INTEGER,
  buyer_id INTEGER,
  seller_id INTEGER,
  price INTEGER NOT NULL,
  fee INTEGER NOT NULL,
  net_to_seller INTEGER NOT NULL,
  price_before INTEGER,
  price_after INTEGER,
  counted_in_price INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wallets (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  coins_balance INTEGER NOT NULL DEFAULT 0,
  coins_held INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  delta INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ref_type TEXT,
  ref_id INTEGER,
  balance_after INTEGER NOT NULL,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_wt ON wallet_transactions(user_id, created_at);

CREATE TABLE IF NOT EXISTS venues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  table_color TEXT,
  felt_color TEXT,
  accent_color TEXT,
  sound_key TEXT,
  unlock_points INTEGER NOT NULL DEFAULT 0,
  difficulty TEXT NOT NULL DEFAULT 'easy',
  sort_order INTEGER NOT NULL DEFAULT 0,
  entry_fee INTEGER NOT NULL DEFAULT 0,
  prize INTEGER NOT NULL DEFAULT 0,
  event_weekday INTEGER NOT NULL DEFAULT 6,
  venue_type TEXT NOT NULL DEFAULT 'friend',
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS session_progress (
  user_id INTEGER NOT NULL REFERENCES users(id),
  session_id INTEGER NOT NULL REFERENCES class_sessions(id),
  summary_read_at TEXT,
  quiz_done_at TEXT,
  lucky_at TEXT,
  lucky_score INTEGER NOT NULL DEFAULT 0,
  penalty_at TEXT,
  penalty_score INTEGER NOT NULL DEFAULT 0,
  secret_at TEXT,
  PRIMARY KEY (user_id, session_id)
);

CREATE TABLE IF NOT EXISTS session_secrets (
  session_id INTEGER PRIMARY KEY REFERENCES class_sessions(id),
  code_hash TEXT NOT NULL,
  created_at TEXT,
  created_by INTEGER
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount_egp REAL NOT NULL,
  coins INTEGER NOT NULL,
  method TEXT NOT NULL DEFAULT 'instapay',
  reference TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT DEFAULT (datetime('now')),
  reviewed_by INTEGER,
  reviewed_at TEXT,
  reject_reason TEXT
);

CREATE TABLE IF NOT EXISTS certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES class_sessions(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  code TEXT UNIQUE NOT NULL,
  issued_at TEXT DEFAULT (datetime('now')),
  UNIQUE (session_id, user_id)
);

CREATE TABLE IF NOT EXISTS match_queue (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  venue_id INTEGER NOT NULL REFERENCES venues(id),
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reward_box_claims (
  user_id INTEGER NOT NULL REFERENCES users(id),
  box_key TEXT NOT NULL,
  claimed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, box_key)
);

CREATE TABLE IF NOT EXISTS venue_wins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  venue_id INTEGER NOT NULL REFERENCES venues(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  wins INTEGER NOT NULL DEFAULT 0,
  UNIQUE (venue_id, user_id)
);

CREATE TABLE IF NOT EXISTS venue_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  venue_id INTEGER NOT NULL REFERENCES venues(id),
  threshold INTEGER NOT NULL,
  reward_type TEXT NOT NULL,
  coins INTEGER NOT NULL DEFAULT 0,
  card_definition_id INTEGER,
  label TEXT,
  UNIQUE (venue_id, threshold)
);

CREATE TABLE IF NOT EXISTS match_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER,
  user_id INTEGER NOT NULL REFERENCES users(id),
  venue_id INTEGER NOT NULL REFERENCES venues(id),
  threshold INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'card',
  card_definition_id INTEGER,
  coins INTEGER NOT NULL DEFAULT 0,
  label TEXT,
  seen_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mreward ON match_rewards(user_id, match_id);

CREATE TABLE IF NOT EXISTS reward_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  venue_id INTEGER NOT NULL REFERENCES venues(id),
  threshold INTEGER NOT NULL,
  claimed_at TEXT DEFAULT (datetime('now')),
  UNIQUE (user_id, venue_id, threshold)
);

CREATE TABLE IF NOT EXISTS coin_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_hash TEXT UNIQUE NOT NULL,
  code_prefix TEXT NOT NULL,
  coins INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  note TEXT,
  created_by INTEGER,
  used_by INTEGER,
  used_at TEXT,
  batch_id TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_codes ON coin_codes(status, expires_at);

CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  price_coins INTEGER NOT NULL,
  card_count INTEGER NOT NULL,
  rarity_pool TEXT NOT NULL DEFAULT 'common,rare',
  image TEXT,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode TEXT NOT NULL DEFAULT 'friend',
  venue_id INTEGER NOT NULL REFERENCES venues(id),
  status TEXT NOT NULL DEFAULT 'waiting',
  question_count INTEGER NOT NULL DEFAULT 5,
  round_index INTEGER NOT NULL DEFAULT 0,
  turn_user_id INTEGER,
  seed INTEGER,
  room_code TEXT,
  winner_id INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  started_at TEXT,
  ended_at TEXT,
  last_round_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_matches ON matches(status, room_code);

CREATE TABLE IF NOT EXISTS match_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL REFERENCES matches(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  side INTEGER NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  answered INTEGER NOT NULL DEFAULT 0,
  UNIQUE (match_id, user_id)
);

CREATE TABLE IF NOT EXISTS match_rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL REFERENCES matches(id),
  round_index INTEGER NOT NULL,
  question_id INTEGER NOT NULL,
  turn_user_id INTEGER NOT NULL,
  answered_by INTEGER,
  answer_index INTEGER,
  is_correct INTEGER,
  points INTEGER NOT NULL DEFAULT 0,
  answer_id TEXT UNIQUE,
  started_at TEXT,
  answered_at TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id INTEGER,
  before_json TEXT,
  after_json TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS watchlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  definition_id INTEGER NOT NULL REFERENCES card_definitions(id),
  UNIQUE (user_id, definition_id)
);

CREATE TABLE IF NOT EXISTS code_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  ok INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

/* v23: شارات/سلسلة/متجر/ملعب كود/تحديات أصدقاء/شهادات/أحداث */
CREATE TABLE IF NOT EXISTS user_badges (
  user_id INTEGER NOT NULL REFERENCES users(id),
  badge_code TEXT NOT NULL,
  earned_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, badge_code)
);
CREATE TABLE IF NOT EXISTS daily_activity (
  user_id INTEGER NOT NULL REFERENCES users(id),
  day TEXT NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS user_items (
  user_id INTEGER NOT NULL REFERENCES users(id),
  item_code TEXT NOT NULL,
  equipped INTEGER NOT NULL DEFAULT 0,
  acquired_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, item_code)
);
CREATE TABLE IF NOT EXISTS playground_progress (
  user_id INTEGER NOT NULL REFERENCES users(id),
  challenge_code TEXT NOT NULL,
  completed_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, challenge_code)
);
CREATE TABLE IF NOT EXISTS friend_challenges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  creator_id INTEGER NOT NULL REFERENCES users(id),
  opponent_id INTEGER REFERENCES users(id),
  question_ids TEXT NOT NULL,
  creator_score INTEGER,
  opponent_score INTEGER,
  winner_id INTEGER,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT DEFAULT (datetime('now')),
  finished_at TEXT
);
CREATE TABLE IF NOT EXISTS v23_certificates (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  code TEXT UNIQUE NOT NULL,
  issued_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS v23_event_claims (
  user_id INTEGER NOT NULL REFERENCES users(id),
  month TEXT NOT NULL,
  claimed_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, month)
);

/* v24: دوري أسبوعي/كلانات/مباريات سريعة/هدايا نقاط/لوحة شرف */
CREATE TABLE IF NOT EXISTS clans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  emoji TEXT NOT NULL DEFAULT '🐍',
  join_code TEXT UNIQUE NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS clan_members (
  clan_id INTEGER NOT NULL REFERENCES clans(id),
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS period_reward_claims (
  user_id INTEGER NOT NULL REFERENCES users(id),
  period_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  rank_no INTEGER NOT NULL,
  coins INTEGER NOT NULL,
  claimed_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, period_type, period_key)
);
CREATE TABLE IF NOT EXISTS quick_battles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  creator_id INTEGER NOT NULL REFERENCES users(id),
  opponent_id INTEGER REFERENCES users(id),
  question_ids TEXT NOT NULL,
  creator_score INTEGER,
  opponent_score INTEGER,
  creator_time_ms INTEGER,
  opponent_time_ms INTEGER,
  winner_id INTEGER,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT DEFAULT (datetime('now')),
  finished_at TEXT
);
CREATE TABLE IF NOT EXISTS gift_redemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  item_code TEXT NOT NULL,
  points_cost INTEGER NOT NULL,
  reward_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'delivered',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_gift_user ON gift_redemptions(user_id, created_at);

/* v28: أكاديمية كودي — فيديو/امتحانات/تحدي جماعي/أخطاء */
CREATE TABLE IF NOT EXISTS video_lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER REFERENCES class_sessions(id),
  session_no INTEGER,
  title TEXT NOT NULL,
  description TEXT,
  video_url TEXT,
  provider TEXT,
  duration_min INTEGER NOT NULL DEFAULT 10,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS video_progress (
  user_id INTEGER NOT NULL REFERENCES users(id),
  lesson_id INTEGER NOT NULL REFERENCES video_lessons(id),
  progress_pct INTEGER NOT NULL DEFAULT 0,
  watched_at TEXT,
  updated_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS exam_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  category TEXT,
  question_ids TEXT NOT NULL,
  answers TEXT,
  score INTEGER,
  total INTEGER NOT NULL,
  percent INTEGER,
  duration_seconds INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  submitted_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  certificate_code TEXT UNIQUE,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  coins_awarded INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_exam_user ON exam_attempts(user_id, id);
CREATE TABLE IF NOT EXISTS group_challenges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  creator_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  question_ids TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  winner_id INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  finished_at TEXT
);
CREATE TABLE IF NOT EXISTS group_challenge_participants (
  challenge_id INTEGER NOT NULL REFERENCES group_challenges(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  score INTEGER,
  time_ms INTEGER,
  answers TEXT,
  joined_at TEXT DEFAULT (datetime('now')),
  submitted_at TEXT,
  PRIMARY KEY (challenge_id, user_id)
);
CREATE TABLE IF NOT EXISTS error_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  level TEXT NOT NULL DEFAULT 'error',
  source TEXT,
  message TEXT NOT NULL,
  stack TEXT,
  path TEXT,
  method TEXT,
  user_id INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_error_created ON error_logs(created_at);
`;

const DEFAULT_SETTINGS = {
  absence_first: 5,
  absence_multiplier: 2,
  points_floor: 0,
  leaderboard_points: [5, 3, 2, 1, 1],
  question_easy: 1,
  question_medium: 2,
  question_hard: 3,
  lucky_minute_points: 5,
  homework_submit: 5,
  homework_miss: 10,
  homework_late_ratio: 0.5,
  market_fee_pct: 10,
  price_band_pct: 15,
  daily_cap_pct: 25,
  match_win_points: 10,
  match_question_seconds: 30,
  attendance_present: 5,
  session_questions: 3,
  lucky_minutes: 10,
  lucky_points: 5,
  penalty_questions: 3,
  secret_points: 10,
  box_daily_coins: 100,
  box_weekly_coins: 500,
  box_event_coins: 300,
  match_default_questions: 5,
  order_expiry_hours: 72,
  open_orders_limit: 5,
  craft_coins_cost: 150,
  craft_min_cards: 3,
  registration_open: 1,
  show_leaderboard: 1,
  quick_sell_ratio: 70
};

const RANK_TIERS = [
  ['برونز', 0, '#A9714B'],
  ['سيلفر', 50, '#B9C2CC'],
  ['جولد', 150, '#E0B341'],
  ['بلاتينوم', 300, '#56C7C2'],
  ['دايموند', 500, '#6FA8FF'],
  ['إيليت', 800, '#B07BFF'],
  ['تشامبيون', 1200, '#FF7A45']
];

/* ---------- هجرة: أسماء الكروت بالإنجليزي ---------- */
const CARD_NAMES_EN = {
  saeqa: 'Thunder Strike', dera3: 'Shield Wall', qadam: 'Quick Feet', qafaz: 'Keeper Gloves',
  tamrera: 'Smart Pass', sha3la: 'Spark', hagar: 'Cornerstone', shera3: 'Tail Wind',
  nagmet: 'Midfield Star', qaws: 'Precision Arc', borg: 'Wisdom Tower', meftah: 'Master Key',
  re7: 'North Wind', kas: 'Session Cup', asad: 'Lion Heart', saqr: 'Hawk Eye',
  seif: 'Code Blade', taneen: 'Dragon Guard', tag: 'Python Crown', ostra: 'Pitch Legend',
  'venue-1': 'Cairo Star', 'venue-2': 'Alexandria Star', 'venue-3': 'Dubai Star',
  'venue-4': 'London Star', 'venue-5': 'Tokyo Star', 'venue-6': 'Vegas Star'
};
function migrateCardNamesEn(db) {
  try { db.prepare("UPDATE card_definitions SET category = 'venue' WHERE slug LIKE 'venue-%'").run(); } catch { }
  const flag = db.prepare("SELECT value FROM settings WHERE key = 'cards_en_v1'").get();
  if (flag) return;
  const upd = db.prepare('UPDATE card_definitions SET name = ? WHERE slug = ?');
  for (const [slug, name] of Object.entries(CARD_NAMES_EN)) upd.run(name, slug);
  db.prepare("INSERT OR REPLACE INTO settings(key, value, updated_at) VALUES ('cards_en_v1', '1', datetime('now'))").run();
}

/* ---------- هجرة: مكافأة المكان = كارت المكان عند 20 فوز، والعدّاد بينزل بالخسارة ---------- */
const VENUE_CARD_TARGET = 20;
function migrateVenueRewardTarget(db) {
  try { db.prepare('DELETE FROM venue_rewards WHERE threshold > ?').run(VENUE_CARD_TARGET); } catch { }
  try { db.prepare('UPDATE venue_wins SET wins = ? WHERE wins > ?').run(VENUE_CARD_TARGET, VENUE_CARD_TARGET); } catch { }
  // أي حد عدّاده 20 قبل كده ومخدش كارت المكان: بنعتبره مستلم
  try { db.prepare("UPDATE venue_wins SET earned_at = COALESCE(earned_at, datetime('now')) WHERE wins >= ?").run(VENUE_CARD_TARGET); } catch { }
}

function ensureColumn(db, table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some(c => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

function migrateQuestionBankV28(db) {
  try {
    const bank = require('./question-bank-v28');
    const exists = db.prepare('SELECT id FROM questions WHERE text = ? AND session_id IS NULL LIMIT 1');
    const insert = db.prepare(`INSERT INTO questions(text, type, options, correct_index, difficulty, points, category, explanation)
      VALUES (?, 'mcq', ?, ?, ?, ?, ?, ?)`);
    const points = { easy: 1, medium: 2, hard: 3 };
    for (const q of bank) {
      if (!exists.get(q.text)) insert.run(q.text, JSON.stringify(q.options), q.correct_index, q.difficulty, points[q.difficulty] || 1, q.category, q.explanation);
    }
  } catch (e) { console.error('question-bank-v28:', e.message); }
}
function ensureVideoLessons(db) {
  try {
    const sessions = db.prepare('SELECT id, session_no, title, summary FROM class_sessions ORDER BY session_no ASC LIMIT 12').all();
    const fallback = [
      'بايثون: المتغيرات والأنواع','بايثون: الشروط والمقارنات','بايثون: الحلقات التكرارية','بايثون: الدوال والوسائط',
      'بايثون: القوائم والقواميس','بايثون: النصوص ومعالجتها','بايثون: الملفات والاستثناءات','بايثون: المكتبات والمشاريع',
      'بايثون: الكائنات والأصناف','مشروع بايثون: لعبة تخمين','AI ببساطة: يعني إيه ذكاء اصطناعي؟','مشروع AI صغير ببايثون'
    ].map((title, i) => ({ id: null, session_no: i + 1, title, summary: null }));
    const rows = sessions.length ? sessions : fallback;
    const exists = db.prepare('SELECT id FROM video_lessons WHERE session_no = ? LIMIT 1');
    const insert = db.prepare(`INSERT INTO video_lessons(session_id, session_no, title, description, duration_min, sort_order)
      VALUES (?,?,?,?,?,?)`);
    rows.forEach((s, i) => {
      if (!exists.get(s.session_no)) insert.run(s.id || null, s.session_no, `فيديو ${s.title}`,
        s.summary || 'شاهد الدرس، وبعدين طبّق المثال بنفسك في ملعب كود بايثون.', s.session_no > 10 ? 12 : 15, i + 1);
    });
  } catch (e) { console.error('video-lessons-v28:', e.message); }
}

function migrate(db) {
  db.exec(SCHEMA);
  // مايجريشن: عمود التير للكروت القديمة
  try { db.exec('ALTER TABLE card_definitions ADD COLUMN tier TEXT'); } catch (_) {}
  // أعمدة اتضافت بعد أول نسخة — بنضيفها للداتابيز القديمة من غير ما نمسح حاجة
  ensureColumn(db, 'venues', 'entry_fee', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'venues', 'prize', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'venues', 'event_weekday', 'INTEGER NOT NULL DEFAULT 6');
  ensureColumn(db, 'users', 'last_seen_at', 'TEXT');
  ensureColumn(db, 'match_participants', 'entry_paid', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'questions', 'session_id', 'INTEGER');
  ensureColumn(db, 'questions', 'mode', 'TEXT');
  ensureColumn(db, 'venues', 'venue_type', "TEXT NOT NULL DEFAULT 'friend'");
  ensureColumn(db, 'venue_wins', 'earned_at', 'TEXT');
  ensureColumn(db, 'submissions', 'media_type', 'TEXT');
  ensureColumn(db, 'submissions', 'media_url', 'TEXT');
  ensureColumn(db, 'submissions', 'media_name', 'TEXT');
  ensureColumn(db, 'questions', 'explanation', 'TEXT');
  migrateQuestionBankV28(db);
  migrateCardNamesEn(db);
  migrateVenueRewardTarget(db);
  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) insertSetting.run(k, JSON.stringify(v));
  ensureVideoLessons(db);
  if (db.prepare('SELECT COUNT(*) AS c FROM rank_tiers').get().c === 0) {
    const st = db.prepare('INSERT INTO rank_tiers(name, min_points, color, sort_order) VALUES (?,?,?,?)');
    RANK_TIERS.forEach((t, i) => st.run(t[0], t[1], t[2], i + 1));
  }
}

/* ---------- settings ---------- */
function getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = {};
  for (const r of rows) {
    try { out[r.key] = JSON.parse(r.value); } catch { out[r.key] = r.value; }
  }
  return out;
}
function setSetting(db, key, value) {
  const before = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  db.prepare('INSERT INTO settings(key, value, updated_at) VALUES (?,?,datetime(\'now\')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime(\'now\')')
    .run(key, JSON.stringify(value));
  return before ? before.value : null;
}

/* ---------- passwords ---------- */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}
function verifyPassword(pw, stored) {
  try {
    const [algo, salt, hash] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const calc = crypto.scryptSync(String(pw), salt, 64);
    const target = Buffer.from(hash, 'hex');
    return calc.length === target.length && crypto.timingSafeEqual(calc, target);
  } catch { return false; }
}

/* ---------- coins ---------- */
const walletMoveStmt = () => null;
function walletRow(db, userId) {
  let w = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
  if (!w) {
    db.prepare('INSERT INTO wallets(user_id, coins_balance, coins_held) VALUES (?,0,0)').run(userId);
    w = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
  }
  return w;
}
function walletMove(db, userId, delta, kind, refType, refId, note) {
  const w = walletRow(db, userId);
  const next = w.coins_balance + delta;
  if (next < 0) throw new AppError('الرصيد مش كفاية', 400, 'insufficient_coins');
  db.prepare('UPDATE wallets SET coins_balance = ? WHERE user_id = ?').run(next, userId);
  db.prepare('INSERT INTO wallet_transactions(user_id, delta, kind, ref_type, ref_id, balance_after, note) VALUES (?,?,?,?,?,?,?)')
    .run(userId, delta, kind, refType || null, refId || null, next, note || null);
  return next;
}

/* ---------- points ---------- */
function addPoints(db, studentId, sessionId, ruleCode, delta, reason, opts = {}) {
  try {
    db.prepare('INSERT INTO point_events(student_id, session_id, rule_code, delta, reason, ref_type, ref_id, created_by, uniq_key) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(studentId, sessionId || null, ruleCode, delta, reason || null, opts.refType || null, opts.refId || null, opts.createdBy || null, opts.uniqKey || null);
    return true;
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return false;
    throw e;
  }
}
function pointsOf(db, userId) {
  const r = db.prepare('SELECT COALESCE(SUM(delta),0) AS p FROM point_events WHERE student_id = ?').get(userId);
  const s = getSettings(db);
  return Math.max(s.points_floor || 0, r.p);
}
function pointsMap(db) {
  const rows = db.prepare('SELECT student_id, SUM(delta) AS p FROM point_events GROUP BY student_id').all();
  const m = new Map();
  for (const r of rows) m.set(r.student_id, r.p);
  return m;
}

/* ---------- rank ---------- */
function rankFor(db, points, allPointsList) {
  const tiers = db.prepare('SELECT * FROM rank_tiers ORDER BY sort_order').all();
  const sorted = (allPointsList || []).slice().sort((a, b) => b - a);
  const unrealCount = 3;
  let current = tiers[0];
  for (const t of tiers) if (points >= t.min_points) current = t;
  const idx = tiers.indexOf(current);
  const next = tiers[idx + 1] || null;
  const span = next ? next.min_points - current.min_points : 300;
  const into = points - current.min_points;
  let division = 3;
  if (into >= (span * 2) / 3) division = 1;
  else if (into >= span / 3) division = 2;
  const toNext = next ? next.min_points - points : 0;
  const isUnreal = sorted.length >= unrealCount && sorted.indexOf(points) > -1 && points >= sorted[unrealCount - 1] && points > tiers[tiers.length - 1].min_points;
  return {
    tier: current.name,
    color: current.color,
    division,
    label: `${current.name} ${division}`,
    nextTier: next ? next.name : null,
    toNext,
    progress: next ? Math.min(100, Math.round(((points - current.min_points) / span) * 100)) : 100,
    isUnreal
  };
}

/* ---------- errors ---------- */
class AppError extends Error {
  constructor(message, status = 400, code = 'bad_request') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/* ---------- misc helpers ---------- */
function nowIso() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }
function addDaysIso(days, from) {
  const d = from ? new Date(from.replace(' ', 'T') + 'Z') : new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}
function addHoursIso(h, from) {
  const d = from ? new Date(from.replace(' ', 'T') + 'Z') : new Date();
  d.setUTCHours(d.getUTCHours() + h);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}
function notify(db, userId, type, title, body, link) {
  db.prepare('INSERT INTO notifications(user_id, type, title, body, link) VALUES (?,?,?,?,?)')
    .run(userId, type, title, body || null, link || null);
}
function audit(db, actorId, action, entity, entityId, before, after) {
  db.prepare('INSERT INTO audit_log(actor_id, action, entity, entity_id, before_json, after_json) VALUES (?,?,?,?,?,?)')
    .run(actorId || null, action, entity || null, entityId || null, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null);
}

module.exports = {
  VENUE_CARD_TARGET,
  DB_PATH, open, migrate, ensureVideoLessons, getSettings, setSetting, hashPassword, verifyPassword,
  walletRow, walletMove, addPoints, pointsOf, pointsMap, rankFor, AppError,
  notify, audit, nowIso, addDaysIso, addHoursIso, DEFAULT_SETTINGS, RANK_TIERS
};
