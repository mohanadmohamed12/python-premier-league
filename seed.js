'use strict';
/**
 * تعبئة الداتابيز ببيانات تجريبية جاهزة.
 * التشغيل:  node seed.js --force
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const D = require('./lib/db');

const db = D.open();
D.migrate(db);

/* ---------- عشوائية ثابتة عشان كل مرة نفس البيانات ---------- */
let seedState = 20261230;
function rnd() { seedState = (seedState * 1103515245 + 12345) % 2147483648; return seedState / 2147483648; }
function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }
function intBetween(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }

/* ---------- تواريخ بالتوقيت المصري ---------- */
function cairoOffsetMinutes(ts) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const p = {}; for (const x of f.formatToParts(new Date(ts))) p[x.type] = x.value;
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour === 24 ? 0 : +p.hour, +p.minute, +p.second);
  return (asUtc - ts) / 60000;
}
function cairoWallToUtc(y, mo, d, h, mi) {
  const base = Date.UTC(y, mo - 1, d, h, mi);
  let ts = base - cairoOffsetMinutes(base) * 60000;
  ts = base - cairoOffsetMinutes(ts) * 60000;
  return ts;
}
function iso(ts) { return new Date(ts).toISOString().replace('T', ' ').slice(0, 19); }
function cairoNowParts() {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const p = {}; for (const x of f.formatToParts(new Date())) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour === 24 ? 0 : +p.hour, mi: +p.minute };
}

/* ---------- مسح ---------- */
const TABLES = ['error_logs', 'group_challenge_participants', 'group_challenges', 'exam_attempts', 'video_progress', 'video_lessons',
  'gift_redemptions', 'quick_battles', 'period_reward_claims', 'clan_members', 'clans', 'v23_event_claims', 'v23_certificates',
  'friend_challenges', 'playground_progress', 'user_items', 'daily_activity', 'user_badges',
  'code_attempts', 'watchlist', 'audit_log', 'notifications', 'match_rounds', 'match_participants', 'matches',
  'reward_box_claims', 'reward_claims', 'venue_rewards', 'venue_wins', 'venues', 'packages', 'coin_codes', 'wallet_transactions', 'wallets',
  'market_sales', 'market_orders', 'price_history', 'card_instances', 'rank_tiers',
  'settings', 'point_events', 'questions', 'submissions', 'assignments', 'attendance', 'class_sessions', 'auth_sessions',
  'users', 'groups'];
for (const t of TABLES) { try { db.exec(`DELETE FROM ${t}`); } catch (e) { /* ignore */ } }
db.exec("DELETE FROM sqlite_sequence WHERE name IN (" + TABLES.map(t => `'${t}'`).join(',') + ")");
D.migrate(db);

/* ---------- كتالوج الماركت ---------- */
/* كروت الماركت وأسعارها ملك الكتالوج (lib/market-catalog.js) — السيد ميمسحهمش
   ولا يعيد بناءهم، عشان النشر الجديد ما يرجعش كروت الديمو القديمة. */
try { require('./lib/market-catalog').applyCatalog(db); } catch (e) { console.error('market-catalog:', e.message); }
const catalogRows = db.prepare("SELECT * FROM card_definitions WHERE slug LIKE 'mk-%' ORDER BY id").all();
const useCatalog = catalogRows.length > 0;

/* ---------- مجموعات ---------- */
const groups = [
  { name: 'مجموعة السبت', level: 'مبتدئ', join_code: 'PPL1' },
  { name: 'مجموعة الاثنين', level: 'متوسط', join_code: 'PPL2' },
  { name: 'مجموعة الأربع', level: 'متقدم', join_code: 'PPL3' }
];
const gStmt = db.prepare('INSERT INTO groups(name, level, join_code) VALUES (?,?,?)');
const groupIds = groups.map(g => Number(gStmt.run(g.name, g.level, g.join_code).lastInsertRowid));

/* ---------- أدمن ---------- */
const adminId = Number(db.prepare('INSERT INTO users(role, full_name, email, phone, password_hash, birthdate, avatar) VALUES (?,?,?,?,?,?,?)')
  .run('admin', 'أ. محمود السيد', 'admin@ppl.local', '01000000000', D.hashPassword(process.env.ADMIN_PASSWORD || 'Admin@1234'), '1985-04-12', '👨‍🏫').lastInsertRowid);

/* ---------- طلاب ---------- */
const studentNames = [
  'يوسف عبد الرحمن', 'ملك حسن', 'عمر خالد', 'سلمى إبراهيم', 'زياد فتحي', 'نور الدين مصطفى',
  'حبيبة عمرو', 'أدهم شريف', 'مريم سامي', 'كريم وليد', 'جنى طارق', 'مازن عادل',
  'رقية هشام', 'طه مجدي', 'ليلى أنور', 'إياد رمضان', 'سارة منير', 'حمزة صبري',
  'دينا أشرف', 'بلال ناصر', 'هنا عاطف', 'أنس لطفي', 'تيا محسن', 'رفعت جمال',
  'لجين فؤاد', 'سيف الدين عمر', 'مي عبد الله', 'خالد أيمن', 'فرح إسلام', 'مروان حسام'
];
const studentPw = D.hashPassword('Student@1234');
const students = [];
const uStmt = db.prepare('INSERT INTO users(role, full_name, email, phone, password_hash, birthdate, group_id, avatar) VALUES (?,?,?,?,?,?,?,?)');
const avatars = ['🦊', '🐼', '🦁', '🐧', '🐨', '🦉', '🐯', '🐸', '🐺', '🦄'];
const wStmt = db.prepare('INSERT INTO wallets(user_id, coins_balance, coins_held) VALUES (?,?,0)');
const wTx = db.prepare('INSERT INTO wallet_transactions(user_id, delta, kind, ref_type, ref_id, balance_after, note) VALUES (?,?,?,?,?,?,?)');
studentNames.forEach((name, i) => {
  const email = i === 0 ? 'student@ppl.local' : `student${i + 1}@ppl.local`;
  const birthYear = 2008 + (i % 6);
  const birthdate = `${birthYear}-0${(i % 9) + 1}-1${i % 9}`;
  const id = Number(uStmt.run('student', name, email, `0100000${String(1000 + i)}`, studentPw, birthdate, groupIds[i % 3], avatars[i % avatars.length]).lastInsertRowid);
  students.push({ id, name, email, groupIdx: i % 3, idx: i });
  const coins = i === 0 ? 1250 : intBetween(200, 900);
  wStmt.run(id, coins);
  wTx.run(id, coins, 'code_redeem', 'seed', null, coins, 'كوينز بداية الترم');
});

/* حضور أونلاين تجريبي: 6 طلاب فاتحين التطبيق دلوقتي (الرقم اللي في الواجهة بيتحسب منهم) */
const seenStmt = db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?');
students.slice(1, 7).forEach((s, i) => {
  const d = new Date(Date.now() - (i * 47 + 20) * 1000);
  seenStmt.run(d.toISOString().replace('T', ' ').slice(0, 19), s.id);
});

/* ---------- الحصص ---------- */
/* أغلب الكورسات بايثون (10 حصص) وAI جزء صغير في الآخر (حصتين) */
const sessionTitles = [
  'بايثون: المتغيرات والأنواع', 'بايثون: الشروط والمقارنات', 'بايثون: الحلقات التكرارية', 'بايثون: الدوال والوسائط',
  'بايثون: القوائم والقواميس', 'بايثون: النصوص ومعالجتها', 'بايثون: الملفات والاستثناءات', 'بايثون: المكتبات والمشاريع',
  'بايثون: الكائنات والأصناف', 'مشروع بايثون: لعبة تخمين',
  'AI ببساطة: يعني إيه ذكاء اصطناعي؟', 'مشروع AI صغير ببايثون'
];
const now = cairoNowParts();
// أول حصة جاية: النهاردة 6:30 م لو لسه بدري، وإلا بكرة 6:30 م
let nextTs;
const today1830 = cairoWallToUtc(now.y, now.mo, now.d, 18, 30);
if (today1830 > Date.now() + 30 * 60000) nextTs = today1830; else nextTs = today1830 + 86400000;
const sessions = [];
const sStmt = db.prepare('INSERT INTO class_sessions(group_id, title, session_no, starts_at, ends_at, summary, is_locked, attendance_final) VALUES (?,?,?,?,?,?,?,?)');
for (let i = 0; i < sessionTitles.length; i++) {
  const offsetWeeks = i - 4; // 0..3 عدّوا، 4..9 جايين
  const startTs = i < 4 ? nextTs + offsetWeeks * 7 * 86400000 : nextTs + (i - 4) * 7 * 86400000;
  const endTs = startTs + 2 * 3600000;
  const summary = `في الحصة دي بنشرح ${sessionTitles[i]}، وبنجاوب أسئلة سريعة، وبنعمل تمرين عملي على الكود. متنساش تجيب اللابتوب لو معاك.`;
  const id = Number(sStmt.run(groupIds[0], sessionTitles[i], i + 1, iso(startTs), iso(endTs), summary, i < 4 ? 1 : 0, i < 4 ? 1 : 0).lastInsertRowid);
  sessions.push({ id, no: i + 1, title: sessionTitles[i], startTs, endTs, past: i < 4 });
}

/* ---------- الواجبات ---------- */
const aStmt = db.prepare('INSERT INTO assignments(session_id, type, title, body, opens_at, closes_at, max_points) VALUES (?,?,?,?,?,?,?)');
const assignments = [];
sessions.forEach((s, i) => {
  const opensAt = iso(s.startTs);
  const closesAt = iso(s.startTs + 7 * 86400000);
  const body = `اكتب برنامج صغير بيستخدم ${s.title}. سلّم الكود مع تعليق بيشرح كل خطوة. الواجب بيتقفل بعد أسبوع من الحصة.`;
  const id = Number(aStmt.run(s.id, 'homework', `واجب الحصة ${s.no}: ${s.title}`, body, opensAt, closesAt, 5).lastInsertRowid);
  assignments.push({ id, sessionId: s.id, no: s.no, past: s.past, closesAt, startTs: s.startTs });
});
// واجب مفتوح دلوقتي (الحصة 4) بيقفل بعد يومين
const openAssignment = assignments[3];
db.prepare('UPDATE assignments SET closes_at = ? WHERE id = ?').run(iso(Date.now() + 2 * 86400000), openAssignment.id);

/* ---------- الأسئلة (100) ---------- */
const qEasy = [
  ['إيه وظيفة print في بايثون؟', ['بتطبع نص على الشاشة', 'بتحذف متغير', 'بتعمل ملف جديد', 'بتوقف البرنامج'], 0],
  ['إزاي تكتب تعليق في بايثون؟', ['# ده تعليق', '// ده تعليق', '/* ده تعليق */', '-- ده تعليق'], 0],
  ['إيه نوع البيانات في 3.14؟', ['float', 'int', 'str', 'bool'], 0],
  ['إيه نوع البيانات في "مرحبا"؟', ['str', 'int', 'float', 'list'], 0],
  ['ناتج len("بايثون") كام؟', ['6', '5', '7', 'خطأ'], 0],
  ['ناتج 7 // 2 كام؟', ['3', '3.5', '4', '1'], 0],
  ['ناتج 7 % 2 كام؟', ['1', '3', '0', '2'], 0],
  ['ناتج 2 ** 3 كام؟', ['8', '6', '9', '5'], 0],
  ['إزاي تعمل قائمة فاضية؟', ['[]', '{}', '()', '<>'], 0],
  ['إزاي توصل لأول عنصر في قائمة اسمها xs؟', ['xs[0]', 'xs[1]', 'xs.first', 'xs(0)'], 0],
  ['إزاي تضيف عنصر في آخر قائمة؟', ['xs.append(4)', 'xs.add(4)', 'xs.push(4)', 'xs + 4'], 0],
  ['إزاي تعمل قاموس فيه مفتاح a وقيمته 1؟', ['{"a": 1}', '[a: 1]', '(a = 1)', '{"a" = 1}'], 0],
  ['بأي كلمة تبدأ تعريف دالة؟', ['def', 'function', 'func', 'define'], 0],
  ['بأي كلمة تبدأ الشرط؟', ['if', 'when', 'case', 'check'], 0],
  ['بأي كلمة تعمل حلقة على قائمة؟', ['for', 'loop', 'while', 'each'], 0],
  ['ناتج list(range(3)) إيه؟', ['[0, 1, 2]', '[1, 2, 3]', '[0, 1, 2, 3]', '[3]'], 0],
  ['ناتج "5" + "5" إيه؟', ['"55"', '10', '"10"', 'خطأ'], 0],
  ['ناتج int("5") + 5 إيه؟', ['10', '"55"', '55', 'خطأ'], 0],
  ['ناتج 5 == 5.0 إيه؟', ['True', 'False', 'خطأ', 'None'], 0],
  ['إزاي تحوّل نص لعدد صحيح؟', ['int("7")', 'str(7)', 'float("7")', 'num(7)'], 0],
  ['ناتج bool(0) إيه؟', ['False', 'True', 'None', 'خطأ'], 0],
  ['ناتج "a" in "cat" إيه؟', ['True', 'False', 'خطأ', 'None'], 0],
  ['إزاي تعكس نص؟', ['s[::-1]', 's.reverse()', 'reverse(s)', 's[-1]'], 0],
  ['ناتج "ab" * 2 إيه؟', ['"abab"', '"ab2"', '"ab ab"', 'خطأ'], 0],
  ['إزاي تطلع طول نص؟', ['len(s)', 'size(s)', 's.length', 'count(s)'], 0],
  ['إزاي تفتح ملف للقراءة؟', ['open("x.txt", "r")', 'open("x.txt", "w")', 'read("x.txt")', 'file("x.txt")'], 0],
  ['بأي كلمة تمسك الخطأ؟', ['except', 'catch', 'error', 'rescue'], 0],
  ['إيه نوع None؟', ['NoneType', 'null', 'bool', 'str'], 0],
  ['ناتج sorted([3, 1, 2]) إيه؟', ['[1, 2, 3]', '[3, 2, 1]', '[3, 1, 2]', 'خطأ'], 0],
  ['ناتج sum([1, 2, 3]) إيه؟', ['6', '123', '3', '1'], 0],
  ['ناتج max([4, 9, 2]) إيه؟', ['9', '4', '2', '15'], 0],
  ['إزاي تعمل مجموعة (set)؟', ['{1, 2}', '[1, 2]', '(1, 2)', '{"1": 2}'], 0],
  ['ناتج len({1: 2, 3: 4}) إيه؟', ['2', '4', '1', '0'], 0],
  ['ناتج "Python".lower() إيه؟', ['"python"', '"PYTHON"', '"Python"', 'خطأ'], 0],
  ['ناتج " a ".strip() إيه؟', ['"a"', '" a "', '"a "', '" a"'], 0],
  ['إزاي تقسّم نص لكلمات؟', ['s.split()', 's.divide()', 's.words()', 'split(s)'], 0],
  ['ناتج "a,b".split(",") إيه؟', ['["a", "b"]', '"ab"', '["a,b"]', '("a", "b")'], 0],
  ['ناتج list("abc") إيه؟', ["['a', 'b', 'c']", '"abc"', "['abc']", '("a", "b", "c")'], 0],
  ['إزاي تتأكد إن رقم زوجي؟', ['n % 2 == 0', 'n / 2 == 0', 'n % 2 == 1', 'n == 2'], 0],
  ['ناتج 10 / 4 إيه؟', ['2.5', '2', '3', '2.0'], 0],
  ['بأي كلمة توقف الحلقة؟', ['break', 'stop', 'exit', 'end'], 0],
  ['بأي كلمة تتخطى دورة في الحلقة؟', ['continue', 'skip', 'pass', 'next'], 0],
  ['إزاي تستورد مكتبة؟', ['import math', 'include math', 'using math', 'require math'], 0],
  ['إزاي تستورد دالة واحدة من مكتبة؟', ['from math import sqrt', 'import sqrt from math', 'use math.sqrt', 'math.import(sqrt)'], 0],
  ['إزاي تعمل نص فيه قيمة متغير؟', ['f"الناتج {x}"', '"الناتج x"', '"الناتج" + x + ""', 'f("الناتج", x)'], 0],
  ['ناتج f"{2+3}" إيه؟', ['"5"', '"2+3"', '5', 'خطأ'], 0],
  ['إيه الفرق بين = و ==؟', ['= بتخزّن قيمة، == بتقارن', 'مفيش فرق', '== بتخزّن، = بتقارن', 'الاتنين مقارنة'], 0],
  ['إزاي دالة ترجّع قيمة؟', ['return', 'print', 'output', 'yield only'], 0],
  ['إزاي تمسح عنصر من قاموس؟', ['del d["k"]', 'd.remove("k")', 'd.delete("k")', 'del d.k'], 0],
  ['ناتج len("") إيه؟', ['0', '1', 'خطأ', 'None'], 0]
];
const qMedium = [
  ['ناتج [1, 2] + [3] إيه؟', ['[1, 2, 3]', '[1, 2, [3]]', '[1, 5]', 'خطأ'], 0],
  ['ناتج range(2, 6) إيه؟', ['2, 3, 4, 5', '2, 3, 4, 5, 6', '3, 4, 5', '2, 4, 6'], 0],
  ['إيه اللي بيحصل في while True؟', ['حلقة مستمرة للأبد', 'خطأ في الكود', 'حلقة مرة واحدة', 'مفيش حاجة'], 0],
  ['ناتج len([1, [2, 3], 4]) إيه؟', ['3', '4', '5', 'خطأ'], 0],
  ['ناتج {1, 1, 2} إيه؟', ['{1, 2}', '{1, 1, 2}', 'خطأ', '[1, 1, 2]'], 0],
  ['ناتج 3 * "ab" إيه؟', ['"ababab"', '"ab3"', '"aaabbb"', 'خطأ'], 0],
  ['إيه ناتج bool("") إيه؟', ['False', 'True', 'None', 'خطأ'], 0],
  ['ناتج sorted("cba") إيه؟', ["['a', 'b', 'c']", '"abc"', "['c', 'b', 'a']", 'خطأ'], 0],
  ['لو x = [1, 2, 3]، ناتج x[-1] إيه؟', ['3', '1', '2', 'خطأ'], 0],
  ['ناتج x[1:3] لقائمة [10, 20, 30, 40] إيه؟', ['[20, 30]', '[10, 20]', '[20, 30, 40]', '[30, 40]'], 0],
  ['إيه وظيفة enumerate؟', ['بتديك رقم العنصر وقيمته', 'بترتب القائمة', 'بتجمع الأرقام', 'بتقلب القائمة'], 0],
  ['إيه وظيفة zip؟', ['بتضم قائمتين في أزواج', 'بتضغط الملفات', 'بتحسب المجموع', 'بتحذف عناصر'], 0],
  ['إزاي تنسخ قائمة نسخة مستقلة؟', ['xs[:]', 'xs', 'xs.copy', 'xs()'], 0],
  ['إيه ناتج type([])؟', ["<class 'list'>", "<class 'tuple'>", "<class 'dict'>", "<class 'set'>"], 0],
  ['إزاي تحوّل قائمة لأرقام لعناصر نصية؟', ['[str(x) for x in xs]', '[int(x) for x in xs]', 'str(xs)', 'xs.str()'], 0],
  ['إيه ناتج 0.1 + 0.2 == 0.3؟', ['False', 'True', 'خطأ', 'None'], 0],
  ['إزاي تفتح ملف وتقفله لوحده؟', ['with open("x") as f:', 'open("x").close()', 'file.open("x")', 'open x'], 0],
  ['إيه ناتج 5 and 0؟', ['0', '5', 'True', 'False'], 0],
  ['إيه ناتج 5 or 0؟', ['5', '0', 'True', 'False'], 0],
  ['إيه الفرق بين append و extend؟', ['append بتضيف عنصر، extend بتضيف عناصر', 'مفيش فرق', 'extend بتضيف عنصر واحد', 'append بتضيف قائمة'], 0],
  ['إيه ناتج len("a\\nb")؟', ['3', '2', '4', '1'], 0],
  ['إزاي تعمل دالة بتاخد عدد متغير من الوسائط؟', ['def f(*args):', 'def f(args...):', 'def f(&args):', 'def f(args[]):'], 0],
  ['إيه ناتج [x * 2 for x in range(3)]؟', ['[0, 2, 4]', '[2, 4, 6]', '[0, 1, 2]', '[0, 1, 2, 3]'], 0],
  ['إيه وظيفة dict.get؟', ['بترجع قيمة أو None لو المفتاح مش موجود', 'بتحذف المفتاح', 'بتضيف مفتاح', 'بترتب القاموس'], 0],
  ['إيه ناتج 10 % 3 * 2؟', ['2', '6', '1', '8'], 0],
  ['إيه ناتج len(range(5))؟', ['5', '4', '6', 'خطأ'], 0],
  ['إيه ناتج "abc"[1]؟', ['"b"', '"a"', '"c"', 'خطأ'], 0],
  ['إيه ناتج isinstance(5, int)؟', ['True', 'False', 'خطأ', 'None'], 0],
  ['إزاي تطلع أكبر قيمة في قاموس؟', ['max(d.values())', 'max(d)', 'd.max()', 'max(d.keys())'], 0],
  ['إيه ناتج [1, 2, 3][::-1]؟', ['[3, 2, 1]', '[1, 2, 3]', '[3, 2]', 'خطأ'], 0]
];
const qHard = [
  ['إيه ناتج [i for i in range(4) if i % 2]؟', ['[1, 3]', '[0, 2]', '[1, 2, 3]', '[3]'], 0],
  ['إيه ناتج (lambda x: x + 1)(4)؟', ['5', '4', 'x+1', 'خطأ'], 0],
  ['إيه ناتج sorted([(2, "b"), (1, "a")])؟', ["[(1, 'a'), (2, 'b')]", "[(2, 'b'), (1, 'a')]", "['a', 'b']", 'خطأ'], 0],
  ['إيه ناتج {k: v for k, v in [("a", 1)]}؟', ["{'a': 1}", "{'a': 1, 'b': 2}", '[("a", 1)]', 'خطأ'], 0],
  ['إيه ناتج 2 ** 3 ** 2؟', ['512', '64', '12', '18'], 0],
  ['إيه ناتج "a" * 3 == "aaa"؟', ['True', 'False', 'خطأ', 'None'], 0],
  ['إيه ناتج len(set("aabbcc"))؟', ['3', '6', '2', '1'], 0],
  ['إيه ناتج [1, 2, 3].pop()؟', ['3', '1', '[1, 2]', 'خطأ'], 0],
  ['إيه ناتج "1" == 1؟', ['False', 'True', 'خطأ', 'None'], 0],
  ['إيه ناتج 3 == 3.0 and "3" == 3؟', ['False', 'True', 'خطأ', 'None'], 0],
  ['إيه ناتج list(zip([1, 2], "ab"))؟', ["[(1, 'a'), (2, 'b')]", "[(1, 2), ('a', 'b')]", "[1, 2, 'a', 'b']", 'خطأ'], 0],
  ['إيه ناتج max("apple")؟', ['"p"', '"a"', '"e"', '"l"'], 0],
  ['إيه ناتج sum([1, 2], 10)؟', ['13', '3', '12', 'خطأ'], 0],
  ['إيه ناتج [x for x in range(6) if x % 2 == 0][1]؟', ['2', '0', '4', '1'], 0],
  ['إيه ناتج tuple([1, 2]) + (3,)؟', ['(1, 2, 3)', '[1, 2, 3]', '(1, 2, (3,))', 'خطأ'], 0],
  ['إيه ناتج "abc".find("z")؟', ['-1', '0', 'None', 'خطأ'], 0],
  ['إيه ناتج 7 if 0 else 9؟', ['9', '7', '0', 'خطأ'], 0],
  ['إيه ناتج len({"a": [1, 2]})؟', ['1', '2', '3', 'خطأ'], 0],
  ['إيه ناتج [1, 2] * 2؟', ['[1, 2, 1, 2]', '[2, 4]', '[[1, 2], [1, 2]]', 'خطأ'], 0],
  ['إيه ناتج bool([0])؟', ['True', 'False', 'None', 'خطأ'], 0],
  ['إيه ناتج int(3.9)؟', ['3', '4', '3.9', 'خطأ'], 0],
  ['إيه ناتج round(2.5)؟', ['2', '3', '2.5', 'خطأ'], 0],
  ['إيه ناتج "a-b-c".split("-", 1)؟', ["['a', 'b-c']", "['a', 'b', 'c']", "['a-b', 'c']", 'خطأ'], 0],
  ['إيه ناتج len(range(0, 10, 3))؟', ['4', '3', '10', '5'], 0],
  ['إيه ناتج all([1, 0, 2])؟', ['False', 'True', '0', 'None'], 0],
  ['إيه ناتج any([0, "", 3])؟', ['True', 'False', '3', 'None'], 0],
  ['إيه ناتج {1, 2} | {2, 3}؟', ['{1, 2, 3}', '{2}', '{1, 3}', 'خطأ'], 0],
  ['إيه ناتج [x for x in "ab"]؟', ["['a', 'b']", '"ab"', "[('a',), ('b',)]", 'خطأ'], 0],
  ['إيه ناتج 1 + True؟', ['2', 'True', '1', 'خطأ'], 0],
  ['إيه ناتج sorted([3, 1, 2], reverse=True)[0]؟', ['3', '1', '2', 'خطأ'], 0]
];
// أسئلة حساب ناتج كود — بتتولد من تعبيرات حقيقية ونتايجها محسوبة بـ JavaScript مطابقة لبايثون
const exprBank = [
  ['print(3 + 4)', '7'], ['print(9 - 12)', '-3'], ['print(6 * 7)', '42'],
  ['print(20 // 6)', '3'], ['print(20 % 6)', '2'], ['print(2 ** 5)', '32'],
  ['print(len("python"))', '6'], ['print(len([1, 2, 3, 4]))', '4'],
  ['print("py" + "thon")', 'python'], ['print("ha" * 2)', 'haha'],
  ['print(int("12") + 8)', '20'], ['print(str(7) + "0")', '70'],
  ['print(10 / 5)', '2.0'], ['print(round(3.6))', '4'],
  ['print([1, 2][0])', '1'], ['print([1, 2, 3][-1])', '3'],
  ['print(sorted([5, 2, 9]))', '[2, 5, 9]'], ['print(sum([2, 3, 5]))', '10'],
  ['print(max(3, 8, 1))', '8'], ['print(min(3, 8, 1))', '1'],
  ['print(len({1: 2, 3: 4}))', '2'], ['print("abc".upper())', 'ABC'],
  ['print("abc".replace("a", "x"))', 'xbc'], ['print(bool(""))', 'False'],
  ['print(bool("0"))', 'True'], ['print(5 > 3 and 2 > 4)', 'False'],
  ['print(5 > 3 or 2 > 4)', 'True'], ['print(not 0)', 'True'],
  ['print(list(range(3)))', '[0, 1, 2]'], ['print(list(range(2, 5)))', '[2, 3, 4]'],
  ['print("a" in "cat")', 'True'], ['print("z" in "cat")', 'False'],
  ['print(len(" "))', '1'], ['print(3 * 4 - 2)', '10'],
  ['print((3 + 4) * 2)', '14'], ['print(8 // 3 * 3)', '6'],
  ['print(type(5) == int)', 'True'], ['print([1] + [2])', '[1, 2]'],
  ['print("x,y".split(","))', "['x', 'y']"], ['print(int(4.9))', '4']
];
const qStmt = db.prepare('INSERT INTO questions(text, type, options, correct_index, difficulty, points, category) VALUES (?,?,?,?,?,?,?)');
const s = D.getSettings(db);
function insertQ(text, options, correct, difficulty) {
  const pts = difficulty === 'hard' ? s.question_hard : difficulty === 'medium' ? s.question_medium : s.question_easy;
  qStmt.run(text, 'mcq', JSON.stringify(options), correct, difficulty, pts, 'بايثون');
}
for (const [t, o, c] of qEasy) insertQ(t, o, c, 'easy');
for (const [t, o, c] of qMedium) insertQ(t, o, c, 'medium');
for (const [t, o, c] of qHard) insertQ(t, o, c, 'hard');
for (const [code, ans] of exprBank) {
  let opts;
  if (ans === 'True' || ans === 'False') opts = [ans, ans === 'True' ? 'False' : 'True', 'None', 'خطأ'];
  else if (/^-?\d+$/.test(ans)) opts = [ans, String(Number(ans) + 1), String(Number(ans) - 1), 'خطأ'];
  else opts = [ans, ans.startsWith('[') ? ans.replace(/, /g, ',') + ', 0]' : (ans.length > 2 ? ans.slice(0, -1) : 'None'), 'خطأ', 'None'];
  const uniq = [...new Set(opts)];
  while (uniq.length < 4) uniq.push('خطأ ' + uniq.length);
  insertQ(`إيه اللي بيطبعه الكود ده؟\n\`${code}\``, uniq.slice(0, 4), 0, rnd() > 0.5 ? 'medium' : 'easy');
}

/* ---------- كروت ---------- */
const cards = [
  ['Thunder Strike', 'saeqa', 'طاقة', 'common', 42, 'بتمنيك سرعة في الحل والتنفيذ.', '⚡', '#2BE08B', '#0F5132', 12],
  ['Shield Wall', 'dera3', 'قدرات', 'common', 38, 'بيحميك من الأسئلة الصعبة مرة واحدة.', '🛡️', '#4C8DFF', '#122A55', 12],
  ['Quick Feet', 'qadam', 'طاقة', 'common', 45, 'بتخليك تلحق السؤال قبل ما الوقت يخلص.', '👟', '#2BE08B', '#134E4A', 12],
  ['Keeper Gloves', 'qafaz', 'قدرات', 'common', 40, 'بيمنع خصم نقطة واحدة.', '🧤', '#9AA9C4', '#1C2740', 12],
  ['Smart Pass', 'tamrera', 'قدرات', 'common', 44, 'بتخليك تختار سؤال أسهل في الماتش.', '🎯', '#F5C451', '#4A3A10', 12],
  ['Spark', 'sha3la', 'طاقة', 'common', 36, 'بتولّع حماسك في أول سؤال.', '🔥', '#FF7A45', '#4A1E10', 12],
  ['Cornerstone', 'hagar', 'قدرات', 'common', 33, 'أول كارت في أي فريق.', '🪨', '#A9714B', '#2A1B10', 12],
  ['Tail Wind', 'shera3', 'طاقة', 'common', 41, 'بيرفع ترتيبك في لوحة الشرف.', '⛵', '#56C7C2', '#0E3B3A', 12],
  ['Midfield Star', 'nagmet', 'طاقة', 'rare', 62, 'بترفع نقاطك في الحصة الجاية.', '⭐', '#F5C451', '#3A2C08', 50],
  ['Precision Arc', 'qaws', 'قدرات', 'rare', 66, 'بيدي دقة أعلى في الأسئلة المتوسطة.', '🏹', '#B07BFF', '#2A1548', 50],
  ['Wisdom Tower', 'borg', 'قدرات', 'rare', 60, 'بيفتحلك تلميح في الواجب.', '🗼', '#4C8DFF', '#132B4F', 50],
  ['Master Key', 'meftah', 'قدرات', 'rare', 64, 'بيمسح غلطة واحدة في الماتش.', '🔑', '#E0B341', '#3D2E07', 50],
  ['North Wind', 're7', 'طاقة', 'rare', 68, 'بتنقلك لسؤال جديد من غير ما تخسر دورك.', '🌪️', '#56C7C2', '#0E3B3A', 50],
  ['Session Cup', 'kas', 'طاقة', 'rare', 61, 'بيتفتح لما تبقى أول الحصة.', '🏆', '#F5C451', '#3A2C08', 50],
  ['Lion Heart', 'asad', 'أسطوري', 'epic', 78, 'بيضاعف نقاط سؤال واحد في الماتش.', '🦁', '#FF7A45', '#4A1E10', 150],
  ['Hawk Eye', 'saqr', 'أسطوري', 'epic', 82, 'بتوريك صعوبة السؤال قبل ما تجاوب.', '🦅', '#6FA8FF', '#122A55', 150],
  ['Code Blade', 'seif', 'أسطوري', 'epic', 80, 'بيحسم السؤال الفاصل.', '⚔️', '#B9C2CC', '#232B3A', 150],
  ['Dragon Guard', 'taneen', 'أسطوري', 'epic', 76, 'بيمنع خسارة الدور مرة.', '🐉', '#2BE08B', '#0F5132', 150],
  ['Python Crown', 'tag', 'أسطوري', 'legendary', 95, 'أقوى كارت في كودي، للي بيحضر ويكسب.', '👑', '#F5C451', '#5A4408', 400],
  ['Pitch Legend', 'ostoura', 'أسطوري', 'legendary', 92, 'بيلمع في كل ماتش.', '🌟', '#B07BFF', '#2A1548', 400]
];
const cdStmt = db.prepare('INSERT INTO card_definitions(name, slug, category, rarity, power, description, emoji, color1, color2, is_tradeable, quick_sell) VALUES (?,?,?,?,?,?,?,?,?,1,?)');
const defs = [];
if (!useCatalog) {
  for (const [name, slug, cat, rarity, power, desc, emoji, c1, c2, qs] of cards) {
    const id = Number(cdStmt.run(name, slug, cat, rarity, power, desc, emoji, c1, c2, qs).lastInsertRowid);
    defs.push({ id, name, rarity, cat, power });
  }
}
/* كروت الأماكن (مش للتداول) */
const venueCardNames = ['Cairo Star', 'Rome Star', 'Dubai Star', 'London Star', 'Tokyo Star', 'Vegas Star', 'Sydney Star', 'Rio Star', 'New York Star', 'Paris Star'];
/* سلم التير: كل مكان صعوبته أعلى، كرته أغلى وأقوى */
const VENUE_TIERS = [
  { tier: 'bronze',   rarity: 'common',    power: 62 },  /* cairo    60-64 */
  { tier: 'bronze',   rarity: 'common',    power: 67 },  /* rome     65-69 */
  { tier: 'silver',   rarity: 'rare',      power: 72 },  /* dubai    70-74 */
  { tier: 'silver',   rarity: 'rare',      power: 77 },  /* london   75-79 */
  { tier: 'gold',     rarity: 'rare',      power: 82 },  /* tokyo    80-84 */
  { tier: 'legend',   rarity: 'legendary', power: 98 },  /* vegas    98-99 */
  { tier: 'gold',     rarity: 'epic',      power: 86 },  /* sydney   85-88 */
  { tier: 'platinum', rarity: 'epic',      power: 90 },  /* rio      89-91 */
  { tier: 'platinum', rarity: 'epic',      power: 93 },  /* newyork  92-94 */
  { tier: 'elite',    rarity: 'legendary', power: 96 }   /* paris    95-97 */
];
const venueCardIds = [];
const venueIns = db.prepare('INSERT INTO card_definitions(name, slug, category, rarity, power, description, emoji, color1, color2, is_tradeable, quick_sell, tier) VALUES (?,?,?,?,?,?,?,?,?,0,0,?)');
for (let i = 0; i < venueCardNames.length; i++) {
  const vt = VENUE_TIERS[i];
  const slug = 'venue-' + (i + 1);
  const found = db.prepare('SELECT id FROM card_definitions WHERE slug = ?').get(slug);
  const id = found ? found.id : Number(venueIns.run(venueCardNames[i], slug, 'venue', vt.rarity, vt.power, 'كارت المكان الحصري. مش بيتداول، ده إنجاز.', '🏅', '#F5C451', '#2A1548', vt.tier).lastInsertRowid);
  venueCardIds.push(id);
  defs.push({ id, name: venueCardNames[i], rarity: vt.rarity, cat: 'venue', power: vt.power, tier: vt.tier });
}
/* الكتالوج محفوظ: نقرا التمانية من الداتابيز ونوزّع منهم على الطلاب */
if (useCatalog) for (const r of catalogRows) defs.push({ id: r.id, name: r.name, rarity: r.rarity, cat: r.category, power: r.power, tier: r.tier });

/* ---------- أسئلة الحصص: عادي + الدقيقة المحظوظة + ضربات الجزاء ---------- */
const sessionQStmt = db.prepare('INSERT INTO questions(text, type, options, correct_index, difficulty, points, category, session_id, mode) VALUES (?,?,?,?,?,?,?,?,?)');
const qByDiff = (d) => db.prepare("SELECT * FROM questions WHERE session_id IS NULL AND difficulty = ? ORDER BY RANDOM()").all(d);
const poolEasy = qByDiff('easy'), poolMed = qByDiff('medium'), poolHard = qByDiff('hard');
const cloneQ = (q, sessionId, mode) => {
  if (!q) return;
  sessionQStmt.run(q.text, q.type, q.options, q.correct_index, q.difficulty, q.points, q.category, sessionId, mode);
};
sessions.forEach((sess, i) => {
  cloneQ(poolEasy[i % poolEasy.length], sess.id, 'normal');
  cloneQ(poolEasy[(i + 1) % poolEasy.length], sess.id, 'normal');
  cloneQ(poolMed[i % poolMed.length], sess.id, 'normal');
  for (let k = 0; k < 5; k++) cloneQ(poolEasy[(i + k + 2) % poolEasy.length], sess.id, 'lucky');
  cloneQ(poolEasy[(i + 3) % poolEasy.length], sess.id, 'penalty');
  cloneQ(poolMed[(i + 2) % poolMed.length], sess.id, 'penalty');
  cloneQ(poolHard[i % poolHard.length], sess.id, 'penalty');
});
/* كود سري لكل حصة */
const secStmt = db.prepare('INSERT INTO session_secrets(session_id, code_hash, created_at, created_by) VALUES (?,?,?,?)');
sessions.forEach((sess, i) => {
  const code = 'PY' + String(sess.no).padStart(2, '0') + 'X' + (i + 7);
  secStmt.run(sess.id, crypto.createHash('sha256').update(code).digest('hex'), D.nowIso(), adminId);
});

/* ---------- سوق الكروت ---------- */
const RANGES = { common: [10, 60, 25], rare: [50, 200, 120], epic: [150, 600, 350], legendary: [400, 2000, 900] };
const mStmt = db.prepare('INSERT INTO card_market(definition_id, base_price, market_price, min_price, max_price, last_sale_price, prev_price, day_open_price, day_open_date) VALUES (?,?,?,?,?,?,?,?,?)');
const phStmt = db.prepare('INSERT INTO price_history(definition_id, price, source, created_at) VALUES (?,?,?,?)');
const today = new Date().toISOString().slice(0, 10);
for (const d of defs) {
  if (db.prepare('SELECT 1 FROM card_market WHERE definition_id = ?').get(d.id)) continue; /* الكتالوج بيحدد سعره */
  const [mn, mx, base] = RANGES[d.rarity];
  const price = Math.round(base * (0.9 + rnd() * 0.3));
  mStmt.run(d.id, base, price, mn, mx, price, Math.round(price * 0.98), price, today);
  let p = Math.round(price * 0.88);
  for (let day = 6; day >= 0; day--) {
    p = Math.max(mn, Math.min(mx, Math.round(p * (0.97 + rnd() * 0.07))));
    const ts = new Date(Date.now() - day * 86400000).toISOString().replace('T', ' ').slice(0, 19);
    phStmt.run(d.id, p, 'seed', ts);
  }
}

/* ---------- كروت الطلاب ---------- */
const ciStmt = db.prepare('INSERT INTO card_instances(definition_id, owner_id, source, acquired_at) VALUES (?,?,?,?)');
const tradeableDefs = useCatalog ? defs.filter(d => d.cat === 'لاعب') : defs.filter(d => d.id <= 20);
function giveCard(userId, defId, source) {
  return Number(ciStmt.run(defId, userId, source || 'package', D.nowIso()).lastInsertRowid);
}
/* كروت الأماكن: الطالب بياخد ٦ كروت موزعة على التيرات (إنجاز، مش للتداول) */
if (students[0] && venueCardIds.length) {
  [0, 2, 4, 6, 7, 9].forEach(i => { if (venueCardIds[i]) giveCard(students[0].id, venueCardIds[i], 'venue'); });
}

for (const st of students) {
  const n = st.idx === 0 ? 6 : intBetween(2, 4);
  for (let i = 0; i < n; i++) {
    const want = rnd() > 0.82 ? 'rare' : (rnd() > 0.5 ? 'common' : 'rare');
    const pool = tradeableDefs.filter(d => d.rarity === want).length ? tradeableDefs.filter(d => d.rarity === want) : tradeableDefs;
    giveCard(st.id, pick(pool).id, pick(['package', 'craft', 'admin']));
  }
}


/* ---------- الأماكن ---------- */
const venues = [
  ['Cairo Kasbah', 'cairo', 'بداية كودي، طاولة خضرا وإضاءة دافية.', '#1E7F4F', '#0B3B24', '#2BE08B', 'cairo', 0, 'easy', 3, 1000, 2000, 5, 'friend'],
  ['Rome Colosseum', 'rome', 'مدرج قديم وأجواء لاتينية، أسئلة سهلة.', '#9A7A32', '#3A2A10', '#E8C878', 'rome', 50, 'easy', 2, 500, 1000, 6, 'online'],
  ['Dubai Marina', 'dubai', 'أضواء ذهبية وطاولة فخمة، أسئلة متوسطة.', '#8F6A1E', '#3B2A0A', '#F5C451', 'dubai', 150, 'medium', 8, 30000, 60000, 4, 'friend'],
  ['London Palace', 'london', 'جو بارد وتركيز عالي، أسئلة صعبة شوية.', '#4B4F8F', '#1B1D3A', '#6FA8FF', 'london', 300, 'medium', 1, 200, 400, 3, 'online'],
  ['Tokyo Temple', 'tokyo', 'نيون بنفسجي وسرعة، أسئلة صعبة.', '#6F1E8F', '#2A0A3B', '#B07BFF', 'tokyo', 500, 'hard', 4, 2500, 5000, 2, 'friend'],
  ['Las Vegas Strip', 'vegas', 'أعلى مستوى في كودي، للي خلّص كل حاجة.', '#8F1E2E', '#3B0A12', '#FF7A45', 'vegas', 800, 'hard', 10, 50000, 100000, 1, 'online'],
  ['Sydney Harbour', 'sydney', 'ميناء وأوبرا هاوس، أسئلة صعبة.', '#8A6A32', '#241A0C', '#E8C48A', 'sydney', 1100, 'hard', 9, 40000, 80000, 1, 'friend'],
  ['Rio Carnaval', 'rio', 'ألوان الكرنفال وحرارة، أسئلة صعبة.', '#127A6A', '#07302A', '#4FE0C2', 'rio', 1400, 'hard', 7, 20000, 40000, 1, 'online'],
  ['New York Plaza', 'newyork', 'أضواء المدينة وسرعة، أسئلة صعبة.', '#C06018', '#3A1A04', '#FFB066', 'newyork', 1700, 'expert', 6, 10000, 20000, 1, 'friend'],
  ['Paris Palais', 'paris', 'أرقى طاولة في كودي، أسئلة صعبة.', '#5A2AA8', '#1A0C3A', '#C2A8FF', 'paris', 2000, 'expert', 5, 5000, 10000, 1, 'online']
];
const vStmt = db.prepare('INSERT INTO venues(name, slug, description, table_color, felt_color, accent_color, sound_key, unlock_points, difficulty, sort_order, entry_fee, prize, event_weekday, venue_type) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
const venueIds = venues.map(v => Number(vStmt.run(...v).lastInsertRowid));
/* مكافآت كل مكان */
const rStmt = db.prepare('INSERT INTO venue_rewards(venue_id, threshold, reward_type, coins, card_definition_id, label) VALUES (?,?,?,?,?,?)');
venueIds.forEach((vid, i) => {
  rStmt.run(vid, 5, 'coins', 50, null, '50 coins');
  rStmt.run(vid, 10, 'card', 0, defs.find(d => d.rarity === 'common').id, 'Common card');
  rStmt.run(vid, 20, 'venue_card', 0, venueCardIds[i], 'Venue card');
});

/* ---------- فوز الطلاب في الأماكن ---------- */
const vwStmt = db.prepare('INSERT INTO venue_wins(venue_id, user_id, wins) VALUES (?,?,?)');
const rcStmt = db.prepare('INSERT INTO reward_claims(user_id, venue_id, threshold, claimed_at) VALUES (?,?,?,?)');
// الطالب التجريبي: 19 فوز في الإسكندرية (عشان مكافأة الـ20 تتجرب)، و3 في القاهرة
vwStmt.run(venueIds[1], students[0].id, 19);
vwStmt.run(venueIds[0], students[0].id, 3);
rcStmt.run(students[0].id, venueIds[1], 5, D.nowIso());
rcStmt.run(students[0].id, venueIds[1], 10, D.nowIso());
// شوية طلاب تانيين عندهم فوز
for (let i = 1; i < 10; i++) {
  vwStmt.run(venueIds[i % 2], students[i].id, intBetween(1, 14));
}

/* ---------- أكواد الكوينز ---------- */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function makeCode() {
  let body = '';
  for (let i = 0; i < 8; i++) body += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  return `PPL-${body.slice(0, 4)}-${body.slice(4)}`;
}
function hashCode(code) { return crypto.createHash('sha256').update('ppl:' + code.trim().toUpperCase()).digest('hex'); }
const ccStmt = db.prepare('INSERT INTO coin_codes(code_hash, code_prefix, coins, expires_at, status, note, created_by, used_by, used_at, batch_id) VALUES (?,?,?,?,?,?,?,?,?,?)');
const seedCodes = [];
const codePlan = [
  ['active', 200, 'مكافأة حضور الأسبوع', null],
  ['active', 500, 'دفع كاش — يوسف', null],
  ['active', 100, 'تعويض عن حصة فاتته', null],
  ['used', 200, 'دفع كاش — ملك', students[1].id],
  ['used', 300, 'دفع كاش — عمر', students[2].id],
  ['used', 150, 'مكافأة واجب', students[3].id],
  ['expired', 200, 'كود قديم', null],
  ['expired', 100, 'كود قديم', null],
  ['revoked', 500, 'اتلغى بالغلط', null],
  ['revoked', 250, 'اتلغى بالغلط', null]
];
for (const [status, coins, note, usedBy] of codePlan) {
  const code = makeCode();
  const expiresAt = status === 'expired' ? D.addDaysIso(-5) : D.addDaysIso(30);
  ccStmt.run(hashCode(code), code.slice(0, 8), coins, expiresAt, status, note, adminId,
    usedBy, usedBy ? D.addDaysIso(-3) : null, 'batch-seed');
  seedCodes.push(`${code}  |  ${coins} كوين  |  ${status}  |  ${note}`);
}

/* ---------- الباقات ---------- */
const pStmt = db.prepare('INSERT INTO packages(name, price_coins, card_count, rarity_pool, image) VALUES (?,?,?,?,?)');
pStmt.run('باقة الانطلاق', 300, 4, 'common,common,common,rare', '🎁');
pStmt.run('باقة المحترفين', 700, 5, 'common,rare,rare,rare,epic', '📦');
pStmt.run('باقة الأسطورة', 1500, 6, 'rare,rare,epic,epic,epic,legendary', '💎');

/* ---------- الحضور والنقاط ---------- */
const attStmt = db.prepare('INSERT INTO attendance(session_id, student_id, status, marked_by, marked_at) VALUES (?,?,?,?,?)');
const pastSessions = sessions.filter(x => x.past);
const skill = students.map(() => 0.35 + rnd() * 0.65);
for (const st of students) {
  let absences = 0;
  for (const sess of pastSessions) {
    const present = rnd() < 0.82;
    attStmt.run(sess.id, st.id, present ? 'present' : 'absent', adminId, D.nowIso());
    if (present) {
      D.addPoints(db, st.id, sess.id, 'attendance.present', (s.attendance_present || 5), `حضرت الحصة ${sess.no}`, { uniqKey: `att:${sess.id}:${st.id}`, createdBy: adminId });
      const qCount = Math.round(skill[st.idx] * 3);
      for (let q = 0; q < qCount; q++) {
        const diff = rnd() > 0.6 ? 'medium' : 'easy';
        D.addPoints(db, st.id, sess.id, `question.${diff}`, diff === 'medium' ? 2 : 1, `جاوبت سؤال ${diff === 'medium' ? 'متوسط' : 'عادي'} في الحصة ${sess.no}`, { uniqKey: `q:${sess.id}:${st.id}:${q}` });
      }
    } else {
      absences++;
      const penalty = 5 * Math.pow(2, absences - 1);
      D.addPoints(db, st.id, sess.id, 'attendance.absence', -penalty, `غيبت عن الحصة ${sess.no}`, { uniqKey: `abs:${sess.id}:${st.id}`, createdBy: adminId });
    }
    // الواجب
    const a = assignments.find(x => x.sessionId === sess.id);
    const submitted = rnd() < 0.85;
    if (submitted) {
      const late = rnd() < 0.15;
      const subId = Number(db.prepare('INSERT INTO submissions(assignment_id, student_id, content, status, score, is_late) VALUES (?,?,?,?,?,?)')
        .run(a.id, st.id, `print("حل ${st.name}")`, 'graded', late ? 3 : 5, late ? 1 : 0).lastInsertRowid);
      const delta = late ? 2 : 5;
      D.addPoints(db, st.id, sess.id, 'homework.submitted', delta, `سلّمت واجب الحصة ${sess.no}${late ? ' متأخر' : ''}`, { uniqKey: `hw:${a.id}:${st.id}`, refType: 'submission', refId: subId });
    } else {
      D.addPoints(db, st.id, sess.id, 'homework.missed', -5, `مسلّمتش واجب الحصة ${sess.no}`, { uniqKey: `hwm:${a.id}:${st.id}` });
    }
  }
}
/* لوحة الشرف لكل حصة قديمة */
const lbPoints = [5, 3, 2, 1, 1];
for (const sess of pastSessions) {
  const ranked = students.map(st => ({ id: st.id, score: skill[st.idx] * 0.6 + rnd() * 0.4 })).sort((a, b) => b.score - a.score).slice(0, 5);
  ranked.forEach((r, i) => {
    D.addPoints(db, r.id, sess.id, 'leaderboard.top', lbPoints[i], `لوحة شرف الحصة ${sess.no} — المركز ${i + 1}`, { uniqKey: `lb:${sess.id}:${r.id}` });
  });
}
/* نقاط مرحّلة من الترم اللي فات عشان الرانكات تبقى متنوعة */
const carryTargets = [420, 240, 175, 120, 88, 70, 62, 48];
students.slice(0, carryTargets.length).forEach((st, i) => {
  const current = D.pointsOf(db, st.id);
  const diff = carryTargets[i] - current;
  if (diff > 0) D.addPoints(db, st.id, null, 'season.carryover', diff, 'نقاط الترم اللي فات', { uniqKey: `carry:${st.id}` });
});

/* ---------- أوامر السوق ---------- */
// نوزّع كروت على طلاب تانيين، وبعدها نعمل أوامر بيع وشراء
const allInstances = db.prepare('SELECT * FROM card_instances WHERE is_locked = 0 AND owner_id IS NOT NULL').all();
const tradeableIdSet = new Set(tradeableDefs.map(d => d.id));
const mine = allInstances.filter(ci => ci.owner_id === students[0].id && tradeableIdSet.has(ci.definition_id));
const others = allInstances.filter(ci => ci.owner_id !== students[0].id && tradeableIdSet.has(ci.definition_id));
// بنسيب للطالب التجريبي كروت متاحة، ونعرض واحد بس بتاعه للبيع
const sellPool = [...others.slice(0, 14), ...mine.slice(0, 1)];
const orderStmt = db.prepare('INSERT INTO market_orders(definition_id, side, user_id, price, card_instance_id, coins_held, status, expires_at) VALUES (?,?,?,?,?,?,?,?)');
let sellMade = 0;
for (const ci of sellPool) {
  if (sellMade >= 15) break;
  /* كروت الكتالوج عروضها بتيجي من applyCatalog بسعر السلّم بالظبط */
  if (useCatalog && tradeableIdSet.has(ci.definition_id)) continue;
  const m = db.prepare('SELECT * FROM card_market WHERE definition_id = ?').get(ci.definition_id);
  if (!m) continue;
  const band = Math.floor(m.market_price * 0.12);
  const price = Math.max(m.min_price, m.market_price + (rnd() > 0.5 ? band : -band));
  db.prepare('UPDATE card_instances SET is_locked = 1 WHERE id = ?').run(ci.id);
  orderStmt.run(ci.definition_id, 'sell', ci.owner_id, price, ci.id, 0, 'open', D.addHoursIso(72));
  sellMade++;
}
let buyMade = 0;
for (const st of students.slice(1, 12)) {
  if (buyMade >= 8) break;
  const def = pick(tradeableDefs);
  const m = db.prepare('SELECT * FROM card_market WHERE definition_id = ?').get(def.id);
  const price = Math.max(m.min_price, Math.round(m.market_price * 0.9));
  const w = D.walletRow(db, st.id);
  if (w.coins_balance < price + 50) continue;
  D.walletMove(db, st.id, -price, 'buy_order_hold', 'market_order', null, 'حجز كوينز لطلب شراء');
  db.prepare('UPDATE wallets SET coins_held = coins_held + ? WHERE user_id = ?').run(price, st.id);
  orderStmt.run(def.id, 'buy', st.id, price, null, price, 'open', D.addHoursIso(72));
  buyMade++;
}

/* ---------- إشعارات ---------- */
D.notify(db, students[0].id, 'homework', 'واجب الحصة 4 مستني تسليمك', 'باقي يومين على القفل', '#sessions');
D.notify(db, students[0].id, 'match', 'خصمك جاهز في الإسكندرية', 'ادخل وابدأ ماتش', '#match');

/* ---------- ملف الأكواد التجريبية ---------- */
fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'data', 'seed-codes.txt'),
  'أكواد الكوينز التجريبية (بتظهر مرة واحدة بس — بعد كده متخزنة مشفّرة):\n\n' + seedCodes.join('\n') + '\n');

/* ---------- مدفوعات إنستاباي (طابور الأدمن) ---------- */
const payStmt = db.prepare('INSERT INTO payments(user_id, amount_egp, coins, method, reference, note, status, created_at, reviewed_by, reviewed_at) VALUES (?,?,?,?,?,?,?,?,?,?)');
payStmt.run(students[1].id, 100, 1200, 'instapay', 'IP-884213', 'تحويل من رقم والدي', 'pending', D.nowIso(), null, null);
payStmt.run(students[2].id, 50, 600, 'instapay', 'IP-771902', 'دفع الترم', 'pending', D.nowIso(), null, null);
payStmt.run(students[3].id, 50, 600, 'instapay', 'IP-660451', 'دفع الترم', 'approved', D.addDaysIso(-3), adminId, D.addDaysIso(-3));

/* الكتالوج بيتطبّق تاني بعد السيد — يظبط الأسعار والصور ويعمل عروض البيع */
try { require('./lib/market-catalog').applyCatalog(db); } catch (e) { console.error('market-catalog:', e.message); }
console.log('تم تجهيز الداتابيز:');
console.log('  - 1 أدمن + ' + students.length + ' طالب في ' + groups.length + ' مجموعات');
console.log('  - ' + sessions.length + ' حصة و' + assignments.length + ' واجب');
console.log('  - ' + db.prepare('SELECT COUNT(*) c FROM questions').get().c + ' سؤال');
console.log('  - ' + defs.length + ' كارت و' + db.prepare('SELECT COUNT(*) c FROM card_instances').get().c + ' نسخة كارت');
console.log('  - ' + db.prepare('SELECT COUNT(*) c FROM market_orders').get().c + ' أمر في السوق');
console.log('  - 10 أكواد كوينز (التفاصيل في data/seed-codes.txt)');
console.log('  - الدخول: admin@ppl.local / Admin@1234  —  student@ppl.local / Student@1234');
