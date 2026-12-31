'use strict';
/**
 * دوري البايثون — سيرفر التطبيق
 * Node.js + SQLite (بدون أي مكتبة خارجية، وبدون مفاتيح أو خدمات مدفوعة)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const D = require('./lib/db');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');

const db = D.open();
D.migrate(db);
try { require('./lib/market-catalog').applyCatalog(db); } catch (e) { console.error('market-catalog:', e.message); }

/* ================= أدوات عامة ================= */
function json(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => {
      raw += c;
      if (raw.length > 2_000_000) { reject(new D.AppError('الطلب كبير أوي', 413)); req.destroy(); }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new D.AppError('البيانات مش مظبوطة', 400)); }
    });
    req.on('error', reject);
  });
}
function parseCookies(req) {
  const out = {};
  const h = req.headers.cookie || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function sqlNow() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

/* ================= المصادقة ================= */
function currentUser(req) {
  const token = parseCookies(req).ppl_session;
  if (!token) return null;
  const row = db.prepare('SELECT s.token, s.expires_at, u.* FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(token);
  if (!row) return null;
  if (row.expires_at < sqlNow()) { db.prepare('DELETE FROM auth_sessions WHERE token = ?').run(token); return null; }
  if (!row.is_active) return null;
  return row;
}
const loginAttempts = new Map();
function checkLoginRate(ip) {
  const rec = loginAttempts.get(ip) || { count: 0, until: 0 };
  if (rec.until > Date.now()) return false;
  return true;
}
function noteLoginFail(ip) {
  const rec = loginAttempts.get(ip) || { count: 0, until: 0 };
  rec.count++;
  if (rec.count >= 10) { rec.until = Date.now() + 10 * 60000; rec.count = 0; }
  loginAttempts.set(ip, rec);
}

/* ================= بيانات الطالب ================= */
function userBundle(user) {
  const s = D.getSettings(db);
  const pts = D.pointsOf(db, user.id);
  const allPts = Array.from(D.pointsMap(db).values());
  const w = D.walletRow(db, user.id);
  const rank = D.rankFor(db, pts, allPts);
  const group = user.group_id ? db.prepare('SELECT * FROM groups WHERE id = ?').get(user.group_id) : null;
  const rankRow = db.prepare('SELECT COUNT(*) AS c FROM (SELECT student_id, SUM(delta) p FROM point_events GROUP BY student_id) WHERE p > ?').get(pts);
  const totalStudents = db.prepare("SELECT COUNT(*) c FROM users WHERE role='student' AND is_active=1").get().c;
  return {
    id: user.id,
    role: user.role,
    name: user.full_name,
    email: user.email,
    avatar: user.avatar || '🙂',
    group: group ? group.name : null,
    groupCode: group ? group.join_code : null,
    points: pts,
    rank,
    coins: w.coins_balance,
    coinsHeld: w.coins_held,
    position: rankRow.c + 1,
    totalStudents,
    birthdate: user.birthdate
  };
}

/* ================= نقاط وحضور ================= */
function awardAttendance(db, sessionId, studentId, status, actorId) {
  const s = D.getSettings(db);
  db.prepare('INSERT INTO attendance(session_id, student_id, status, marked_by, marked_at) VALUES (?,?,?,?,?) ON CONFLICT(session_id, student_id) DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by, marked_at = excluded.marked_at')
    .run(sessionId, studentId, status, actorId, sqlNow());
  if (status === 'present') {
    D.addPoints(db, studentId, sessionId, 'attendance.present', (s.attendance_present || 5), 'حضرت الحصة', { uniqKey: `att:${sessionId}:${studentId}`, createdBy: actorId });
  } else if (status === 'absent') {
    const absCount = db.prepare("SELECT COUNT(*) c FROM attendance WHERE student_id = ? AND status = 'absent'").get(studentId).c;
    const penalty = (s.absence_first || 5) * Math.pow(s.absence_multiplier || 2, Math.max(0, absCount - 1));
    db.prepare('DELETE FROM point_events WHERE uniq_key = ?').run(`abs:${sessionId}:${studentId}`);
    D.addPoints(db, studentId, sessionId, 'attendance.absence', -penalty, 'غياب عن الحصة', { uniqKey: `abs:${sessionId}:${studentId}`, createdBy: actorId });
  }
}

/* ================= السوق ================= */
function todayStr() { return new Date().toISOString().slice(0, 10); }

function expireOrders() {
  const s = D.getSettings(db);
  const rows = db.prepare("SELECT * FROM market_orders WHERE status = 'open' AND expires_at IS NOT NULL AND expires_at < ?").all(sqlNow());
  for (const o of rows) {
    if (o.side === 'buy') {
      D.walletMove(db, o.user_id, o.coins_held, 'buy_order_refund', 'market_order', o.id, 'رجوع كوينز طلب شراء منتهي');
      db.prepare('UPDATE wallets SET coins_held = MAX(0, coins_held - ?) WHERE user_id = ?').run(o.coins_held, o.user_id);
    } else if (o.card_instance_id) {
      db.prepare('UPDATE card_instances SET is_locked = 0 WHERE id = ?').run(o.card_instance_id);
    }
    db.prepare("UPDATE market_orders SET status = 'expired' WHERE id = ?").run(o.id);
    D.notify(db, o.user_id, 'market', 'أمر السوق خلص', o.side === 'buy' ? 'رجعلك الكوينز المحجوزة' : 'الكارت رجعلك في كروتك', '#market');
  }
}

function decayPrices() {
  const rows = db.prepare('SELECT * FROM card_market').all();
  for (const m of rows) {
    const lastSale = m.last_sale_at ? new Date(m.last_sale_at.replace(' ', 'T') + 'Z').getTime() : 0;
    if (Date.now() - lastSale < 24 * 3600 * 1000) continue;
    if (m.market_price === m.base_price) continue;
    const lastDecay = db.prepare("SELECT created_at FROM price_history WHERE definition_id = ? AND source = 'decay' ORDER BY id DESC LIMIT 1").get(m.definition_id);
    if (lastDecay && Date.now() - new Date(lastDecay.created_at.replace(' ', 'T') + 'Z').getTime() < 24 * 3600 * 1000) continue;
    const diff = m.base_price - m.market_price;
    const step = Math.round(diff * 0.02) || (diff > 0 ? 1 : -1);
    const next = Math.max(m.min_price, Math.min(m.max_price, m.market_price + step));
    if (next === m.market_price) continue;
    db.prepare('UPDATE card_market SET market_price = ? WHERE definition_id = ?').run(next, m.definition_id);
    db.prepare("INSERT INTO price_history(definition_id, price, source) VALUES (?,?, 'decay')").run(m.definition_id, next);
  }
}

function priceBand(m, s) {
  const band = (s.price_band_pct || 15) / 100;
  return {
    low: Math.max(m.min_price, Math.floor(m.market_price * (1 - band))),
    high: Math.min(m.max_price, Math.ceil(m.market_price * (1 + band)))
  };
}

function bumpPrice(defId) {
  const s = D.getSettings(db);
  const m = db.prepare('SELECT * FROM card_market WHERE definition_id = ?').get(defId);
  const demand = db.prepare("SELECT COUNT(*) c FROM market_orders WHERE definition_id = ? AND side = 'buy' AND status = 'open'").get(defId).c;
  const supply = db.prepare("SELECT COUNT(*) c FROM market_orders WHERE definition_id = ? AND side = 'sell' AND status = 'open'").get(defId).c;
  const pressure = Math.max(-1, Math.min(1, (demand - supply) / Math.max(supply, 1)));
  let next = Math.round(m.market_price * (1 + 0.05 * pressure));
  const cap = (s.daily_cap_pct || 25) / 100;
  const dayOpen = m.day_open_date === todayStr() && m.day_open_price ? m.day_open_price : m.market_price;
  next = Math.min(next, Math.round(dayOpen * (1 + cap)));
  next = Math.max(next, Math.round(dayOpen * (1 - cap)));
  next = Math.max(m.min_price, Math.min(m.max_price, next));
  const before = m.market_price;
  db.prepare('UPDATE card_market SET prev_price = ?, market_price = ?, last_sale_price = ?, last_sale_at = ?, day_open_price = CASE WHEN day_open_date = ? THEN day_open_price ELSE ? END, day_open_date = ? WHERE definition_id = ?')
    .run(before, next, before, sqlNow(), todayStr(), before, todayStr(), defId);
  if (next !== before) db.prepare("INSERT INTO price_history(definition_id, price, source) VALUES (?,?, 'sale')").run(defId, next);
  return { before, after: next };
}

/* معاملة واحدة: يا كله يا ولا حاجة */
function withTx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch (_) {}
    throw e;
  }
}

function executeSale(buyOrder, sellOrder, cardInstanceId) {
  if (buyOrder.user_id === sellOrder.user_id) throw new D.AppError('مش تقدر تشتري عرضك انت', 400, 'self_trade');
  const s = D.getSettings(db);
  const price = sellOrder.price <= buyOrder.price ? sellOrder.price : buyOrder.price;
  const fee = Math.round(price * (s.market_fee_pct || 10) / 100);
  const net = price - fee;
  db.prepare('UPDATE market_orders SET status = ?, coins_held = 0 WHERE id = ?').run('filled', buyOrder.id);
  db.prepare('UPDATE market_orders SET status = ? WHERE id = ?').run('filled', sellOrder.id);
  // الكوينز المحجوزة بتتحرر، والبائع بياخد الصافي
  db.prepare('UPDATE wallets SET coins_held = MAX(0, coins_held - ?) WHERE user_id = ?').run(buyOrder.coins_held || price, buyOrder.user_id);
  db.prepare('UPDATE card_instances SET owner_id = ?, is_locked = 0 WHERE id = ?').run(buyOrder.user_id, cardInstanceId);
  D.walletMove(db, sellOrder.user_id, net, 'market_sale', 'market_sale', sellOrder.id, `بعت كارت بـ ${price} كوين`);
  const pr = bumpPrice(sellOrder.definition_id);
  const saleId = Number(db.prepare('INSERT INTO market_sales(buy_order_id, sell_order_id, card_instance_id, definition_id, buyer_id, seller_id, price, fee, net_to_seller, price_before, price_after) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(buyOrder.id, sellOrder.id, cardInstanceId, sellOrder.definition_id, buyOrder.user_id, sellOrder.user_id, price, fee, net, pr.before, pr.after).lastInsertRowid);
  const def = db.prepare('SELECT name FROM card_definitions WHERE id = ?').get(sellOrder.definition_id);
  D.notify(db, sellOrder.user_id, 'market', 'كارتك اتباع', `«${def.name}» اتباع بـ ${price} كوين، وصلك ${net} بعد العمولة`, '#market');
  D.notify(db, buyOrder.user_id, 'market', 'اشتريت كارت', `«${def.name}» بقى في كروتك`, '#market');
  return { saleId, price, fee, net };
}

function matchOrders(defId) {
  let sales = 0;
  for (let guard = 0; guard < 50; guard++) {
    const sell = db.prepare("SELECT * FROM market_orders WHERE definition_id = ? AND side = 'sell' AND status = 'open' ORDER BY price ASC, created_at ASC LIMIT 1").get(defId);
    if (!sell) break;
    // المشتري لازم يكون حساب تاني: ممنوع تشتري عرضك انت
    const buy = db.prepare("SELECT * FROM market_orders WHERE definition_id = ? AND side = 'buy' AND status = 'open' AND user_id <> ? ORDER BY price DESC, created_at ASC LIMIT 1").get(defId, sell.user_id);
    if (!buy || buy.price < sell.price) break;
    const inst = db.prepare('SELECT * FROM card_instances WHERE id = ?').get(sell.card_instance_id);
    if (!inst) { db.prepare("UPDATE market_orders SET status = 'cancelled' WHERE id = ?").run(sell.id); continue; }
    withTx(() => executeSale(buy, sell, inst.id));
    sales++;
  }
  return sales;
}

/* ================= الماتشات ================= */
function venueUnlocked(points, venue) { return points >= venue.unlock_points; }

function pickQuestion(difficulty, usedIds) {
  const order = difficulty === 'hard' ? ['hard', 'medium', 'easy'] : difficulty === 'medium' ? ['medium', 'easy', 'hard'] : ['easy', 'medium', 'hard'];
  for (const d of order) {
    const rows = db.prepare('SELECT * FROM questions WHERE difficulty = ?').all(d).filter(q => !usedIds.includes(q.id));
    if (rows.length) return rows[Math.floor(Math.random() * rows.length)];
  }
  const all = db.prepare('SELECT * FROM questions').all();
  return all[Math.floor(Math.random() * all.length)];
}

function createRound(matchId, roundIndex, turnUserId) {
  const m = db.prepare('SELECT m.*, v.difficulty FROM matches m JOIN venues v ON v.id = m.venue_id WHERE m.id = ?').get(matchId);
  const used = db.prepare('SELECT question_id FROM match_rounds WHERE match_id = ?').all(matchId).map(r => r.question_id);
  const q = pickQuestion(m.difficulty, used);
  db.prepare('INSERT INTO match_rounds(match_id, round_index, question_id, turn_user_id, started_at) VALUES (?,?,?,?,?)')
    .run(matchId, roundIndex, q.id, turnUserId, sqlNow());
  db.prepare('UPDATE matches SET round_index = ?, turn_user_id = ?, last_round_at = ? WHERE id = ?').run(roundIndex, turnUserId, sqlNow(), matchId);
  return q;
}

/* ===== عدّاد المكان: فوز +1، خسارة −1، الهدف 20 = كارت المكان مجانًا ===== */
const VENUE_TARGET = D.VENUE_CARD_TARGET;

function venueProgress(userId, venueId) {
  const row = db.prepare('SELECT wins, earned_at FROM venue_wins WHERE venue_id = ? AND user_id = ?').get(venueId, userId);
  const raw = row ? Number(row.wins) || 0 : 0;
  const earned = !!(row && row.earned_at) || raw >= VENUE_TARGET;
  const progress = Math.max(0, Math.min(VENUE_TARGET, raw));
  return { progress, target: VENUE_TARGET, earned };
}

function bumpVenueProgress(userId, venueId, delta) {
  const before = venueProgress(userId, venueId);
  if (before.earned) return { ...before, delta: 0, changed: false };
  const next = Math.max(0, Math.min(VENUE_TARGET, before.progress + delta));
  db.prepare('INSERT INTO venue_wins(venue_id, user_id, wins) VALUES (?,?,?) ON CONFLICT(venue_id, user_id) DO UPDATE SET wins = excluded.wins')
    .run(venueId, userId, next);
  return { progress: next, target: VENUE_TARGET, earned: next >= VENUE_TARGET, delta: next - before.progress, changed: next !== before.progress };
}

function grantVenueRewards(userId, venueId, matchId) {
  const vw = db.prepare('SELECT wins FROM venue_wins WHERE venue_id = ? AND user_id = ?').get(venueId, userId);
  if (!vw) return [];
  const rewards = db.prepare('SELECT * FROM venue_rewards WHERE venue_id = ? AND threshold <= ? ORDER BY threshold').all(venueId, VENUE_TARGET);
  const venue = db.prepare('SELECT * FROM venues WHERE id = ?').get(venueId);
  const granted = [];
  for (const r of rewards) {
    if (vw.wins < r.threshold) continue;
    try {
      db.prepare('INSERT INTO reward_claims(user_id, venue_id, threshold) VALUES (?,?,?)').run(userId, venueId, r.threshold);
    } catch { continue; }
    let kind = 'coins';
    let def = null;
    if (r.reward_type === 'coins' || r.reward_type === 'coins_badge') {
      kind = 'coins';
      if (r.coins) D.walletMove(db, userId, r.coins, 'venue_reward', 'venue', venueId, `مكافأة ${r.threshold} فوز في ${venue.name}`);
    }
    if ((r.reward_type === 'card' || r.reward_type === 'venue_card') && r.card_definition_id) {
      kind = r.reward_type === 'venue_card' ? 'venue_card' : 'card';
      db.prepare('INSERT INTO card_instances(definition_id, owner_id, source) VALUES (?,?,?)').run(r.card_definition_id, userId, 'venue_reward');
      def = db.prepare('SELECT id, name, slug, rarity, power, emoji, category FROM card_definitions WHERE id = ?').get(r.card_definition_id);
    }
    if (kind === 'venue_card') {
      db.prepare('UPDATE venue_wins SET earned_at = ? WHERE venue_id = ? AND user_id = ?').run(sqlNow(), venueId, userId);
      db.prepare('UPDATE venue_wins SET wins = ? WHERE venue_id = ? AND user_id = ?').run(VENUE_TARGET, venueId, userId);
    }
    const label = def ? def.name : (r.label || '');
    db.prepare('INSERT INTO match_rewards(match_id, user_id, venue_id, threshold, kind, card_definition_id, coins, label) VALUES (?,?,?,?,?,?,?,?)')
      .run(matchId || null, userId, venueId, r.threshold, kind, r.card_definition_id || null, Number(r.coins) || 0, label);
    D.notify(db, userId, 'venue_reward',
      kind === 'venue_card' ? `كارت المكان بقى معاك 🏅` : `فتحت مكافأة ${venue.name} 🏅`,
      def ? `كارت «${def.name}» بقى معاك` : `${label}`, '#/cards');
    granted.push({
      threshold: r.threshold, kind, label, coins: Number(r.coins) || 0,
      card: def ? { name: def.name, rarity: def.rarity, power: def.power, emoji: def.emoji, category: def.category } : null
    });
  }
  return granted;
}

function refundEntry(matchId) {
  const parts = db.prepare('SELECT * FROM match_participants WHERE match_id = ?').all(matchId);
  for (const p of parts) {
    const paid = Number(p.entry_paid) || 0;
    if (paid <= 0) continue;
    D.walletMove(db, p.user_id, paid, 'venue_entry_refund', 'match', matchId, 'رجوع رسوم الدخول');
    db.prepare('UPDATE match_participants SET entry_paid = 0 WHERE id = ?').run(p.id);
  }
}

function finishMatch(matchId) {
  const m = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  const parts = db.prepare('SELECT * FROM match_participants WHERE match_id = ? ORDER BY side').all(matchId);
  const s = D.getSettings(db);
  const [a, b] = parts;
  let winnerId = null;
  if (a.points > b.points) winnerId = a.user_id;
  else if (b.points > a.points) winnerId = b.user_id;
  db.prepare("UPDATE matches SET status = 'finished', ended_at = ?, winner_id = ? WHERE id = ?").run(sqlNow(), winnerId, matchId);
  const rewards = [];
  const venue = db.prepare('SELECT * FROM venues WHERE id = ?').get(m.venue_id);
  const prize = venue ? (Number(venue.prize) || 0) : 0;
  if (winnerId) {
    D.addPoints(db, winnerId, null, 'match.win', s.match_win_points || 10, 'كسبت ماتش', { uniqKey: `match:${matchId}` });
    if (prize > 0) D.walletMove(db, winnerId, prize, 'venue_prize', 'match', matchId, `جايزة ${venue.name}`);
    const won = bumpVenueProgress(winnerId, m.venue_id, +1);
    const granted = grantVenueRewards(winnerId, m.venue_id, matchId);
    const after = venueProgress(winnerId, m.venue_id);
    D.notify(db, winnerId, 'match', 'كسبت الماتش 🎉',
      `+${s.match_win_points} نقطة${prize > 0 ? ` و +${prize} كوين جايزة` : ''}. عدّاد ${venue.name} بقى ${after.progress}/${VENUE_TARGET}`, '#match');
    const loserId = winnerId === a.user_id ? b.user_id : a.user_id;
    const lost = { delta: 0, changed: false };
    const lostAfter = venueProgress(loserId, m.venue_id);
    D.notify(db, loserId, 'match', 'خيرها في غيرها',
      lost.delta < 0 ? `نزل واحد من عدّاد ${venue.name}: ${lostAfter.progress}/${VENUE_TARGET}. اكسب ماتش وترجّعه` : 'جرّب تاني، النقاط لسه في صالحك', '#match');
    rewards.push(...granted);
  }
  return { winnerId, rewards };
}

function advanceAfterAnswer(matchId) {
  const m = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  const parts = db.prepare('SELECT * FROM match_participants WHERE match_id = ? ORDER BY side').all(matchId);
  const nextIndex = m.round_index + 1;
  if (nextIndex >= m.question_count) {
    if (parts[0].points === parts[1].points) {
      // تعادل: سؤال فاصل
      db.prepare('UPDATE matches SET question_count = question_count + 1 WHERE id = ?').run(matchId);
      const turn = parts[0].user_id === m.turn_user_id ? parts[1].user_id : parts[0].user_id;
      createRound(matchId, nextIndex, turn);
      return { tiebreak: true };
    }
    const res = finishMatch(matchId);
    return { finished: true, ...res };
  }
  const other = parts.find(p => p.user_id !== m.turn_user_id);
  createRound(matchId, nextIndex, other.user_id);
  return {};
}

function matchState(matchId, viewerId) {
  const m = db.prepare('SELECT m.*, v.name AS venue_name, v.table_color, v.felt_color, v.accent_color, v.slug AS venue_slug, v.difficulty, v.entry_fee AS venue_fee, v.prize AS venue_prize FROM matches m JOIN venues v ON v.id = m.venue_id WHERE m.id = ?').get(matchId);
  if (!m) return null;
  const parts = db.prepare('SELECT p.*, u.full_name, u.avatar FROM match_participants p JOIN users u ON u.id = p.user_id WHERE p.match_id = ? ORDER BY p.side').all(matchId);
  const allPts = Array.from(D.pointsMap(db).values());
  const players = parts.map(p => ({ ...p, points: p.points, total: D.pointsOf(db, p.user_id), coins: D.walletRow(db, p.user_id).coins_balance, rank: D.rankFor(db, D.pointsOf(db, p.user_id), allPts) }));
  const round = db.prepare('SELECT r.*, q.text, q.options, q.difficulty AS qdiff, q.points AS qpoints, q.correct_index FROM match_rounds r JOIN questions q ON q.id = r.question_id WHERE r.match_id = ? ORDER BY r.round_index DESC LIMIT 1').get(matchId);
  const me = players.find(p => p.user_id === viewerId);
  const s = D.getSettings(db);
  const limit = (s.match_question_seconds || 30) * 1000;
  let question = null;
  if (round) {
    const answered = round.answered_by != null;
    question = {
      roundIndex: round.round_index,
      text: round.text,
      options: JSON.parse(round.options),
      difficulty: round.qdiff,
      points: round.qpoints,
      answered,
      correctIndex: answered ? round.correct_index : null,
      answeredBy: round.answered_by,
      isCorrect: answered ? !!round.is_correct : null,
      earned: round.points,
      turnUserId: round.turn_user_id,
      secondsLeft: answered ? 0 : Math.max(0, Math.round((limit - (Date.now() - new Date(round.started_at.replace(' ', 'T') + 'Z').getTime())) / 1000))
    };
  }
  return {
    id: m.id,
    status: m.status,
    venue: {
      id: m.venue_id, name: m.venue_name, table: m.table_color, felt: m.felt_color, accent: m.accent_color,
      slug: m.venue_slug, difficulty: m.difficulty, entry_fee: Number(m.venue_fee) || 0, prize: Number(m.venue_prize) || 0,
      reward_card: db.prepare(`SELECT cd.name, cd.rarity, cd.power, cd.emoji, cd.category FROM venue_rewards vr
          JOIN card_definitions cd ON cd.id = vr.card_definition_id
          WHERE vr.venue_id = ? AND vr.reward_type = 'venue_card' LIMIT 1`).get(m.venue_id) || null
    },
    questionCount: m.question_count,
    roundIndex: m.round_index,
    turnUserId: m.turn_user_id,
    isMyTurn: m.turn_user_id === viewerId && m.status === 'active',
    roomCode: m.room_code,
    players,
    me,
    question,
    winnerId: m.winner_id,
    winPoints: s.match_win_points || 10,
    mySide: me ? me.side : null,
    venueProgress: venueProgress(viewerId, m.venue_id),
    rewards: db.prepare(`SELECT mr.threshold, mr.kind, mr.coins, mr.label, cd.name AS card_name, cd.rarity, cd.power, cd.emoji, cd.category
        FROM match_rewards mr LEFT JOIN card_definitions cd ON cd.id = mr.card_definition_id
        WHERE mr.match_id = ? AND mr.user_id = ? AND mr.seen_at IS NULL ORDER BY mr.id`).all(matchId, viewerId)
  };
}

/* ================= الراوتر ================= */
const routes = [];
function route(method, pattern, handler) {
  const keys = [];
  const rx = new RegExp('^' + pattern.replace(/:[a-zA-Z]+/g, m => { keys.push(m.slice(1)); return '([^/]+)'; }) + '$');
  routes.push({ method, rx, keys, handler });
}

function requireUser(ctx) {
  if (!ctx.user) throw new D.AppError('لازم تدخل الأول', 401, 'unauthorized');
  touchPresence(ctx.user);
  return ctx.user;
}

/* آخر ظهور: بيتحدث مرة في الدقيقة كحد أقصى، ومنه بيتحسب "لاعبين أونلاين" */
function touchPresence(u) {
  const last = u.last_seen_at ? new Date(String(u.last_seen_at).replace(' ', 'T') + 'Z').getTime() : 0;
  if (Date.now() - last < 60000) return;
  const now = sqlNow();
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(now, u.id);
  u.last_seen_at = now;
}
const ONLINE_WINDOW_MIN = 5;
function onlineSince() { return new Date(Date.now() - ONLINE_WINDOW_MIN * 60000).toISOString().replace('T', ' ').slice(0, 19); }
function playersOnline(minPoints = 0) {
  return db.prepare(`SELECT COUNT(*) AS c FROM (
      SELECT u.id, COALESCE(SUM(p.delta),0) AS pts FROM users u
      LEFT JOIN point_events p ON p.student_id = u.id
      WHERE u.role = 'student' AND u.is_active = 1 AND u.last_seen_at IS NOT NULL AND u.last_seen_at >= ?
      GROUP BY u.id) WHERE pts >= ?`).get(onlineSince(), minPoints).c;
}
/* نهاية إيفنت المكان: أقرب يوم أسبوع محدد الساعة 23:59 (بيتكرر كل أسبوع لوحده) */
function eventEnd(weekday) {
  const d = new Date();
  d.setHours(23, 59, 0, 0);
  const wd = Number(weekday);
  const diff = ((Number.isFinite(wd) ? wd : 6) - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 7);
  return d.toISOString();
}
function eventStart(weekday) {
  return new Date(new Date(eventEnd(weekday)).getTime() - 7 * 86400000).toISOString();
}
/* نهاية أسبوع الدوري (السبت 23:59) */
function seasonEnd() { return eventEnd(6); }
function featuredVenue(rows) {
  const open = rows.filter(v => v.unlocked);
  return (open.length ? open[open.length - 1] : rows[0]) || null;
}
function boxState(userId, key, coins, lastClaim, endsAt) {
  const now = Date.now();
  let ready = true, nextAt = null;
  if (key === 'event') {
    const winStart = endsAt ? new Date(new Date(endsAt).getTime() - 7 * 86400000).getTime() : 0;
    const last = lastClaim ? new Date(lastClaim).getTime() : 0;
    ready = last < winStart;
    nextAt = endsAt || null;
  } else {
    const span = (key === 'daily' ? 24 : 168) * 3600000;
    const last = lastClaim ? new Date(lastClaim).getTime() : 0;
    ready = now - last >= span;
    nextAt = last ? new Date(last + span).toISOString() : new Date(now).toISOString();
  }
  return { key, coins, claimable: ready, next_at: nextAt, ends_at: endsAt || null };
}
function requireAdmin(ctx) {
  const u = requireUser(ctx);
  if (u.role !== 'admin' && u.role !== 'assistant') throw new D.AppError('مش مسموح', 403, 'forbidden');
  return u;
}
function publicUser(u) {
  return { id: u.id, name: u.full_name, avatar: u.avatar || '🙂' };
}

/* ---------- مصادقة ---------- */
route('POST', '/api/auth/register', async (ctx) => {
  const s = D.getSettings(db);
  if (!s.registration_open) throw new D.AppError('التسجيل مقفول دلوقتي. كلّم المدرّس.', 403, 'registration_closed');
  const { name, email, password, group_code, birthdate, guardian_name, guardian_phone } = ctx.body;
  if (!name || String(name).trim().length < 3) throw new D.AppError('اكتب اسمك كامل', 400);
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new D.AppError('الإيميل مش مظبوط', 400);
  if (!password || String(password).length < 6) throw new D.AppError('كلمة السر لازم 6 حروف على الأقل', 400);
  const group = db.prepare('SELECT * FROM groups WHERE join_code = ?').get(String(group_code || '').trim().toUpperCase());
  if (!group) throw new D.AppError('كود المجموعة مش مظبوط. خده من المدرّس.', 400, 'bad_group');
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(String(email).toLowerCase());
  if (exists) throw new D.AppError('الإيميل ده متسجل قبل كده. جرّب تدخل.', 400, 'email_taken');
  let age = null;
  if (birthdate) {
    const b = new Date(birthdate);
    age = Math.floor((Date.now() - b.getTime()) / (365.25 * 86400000));
    if (age < 13) throw new D.AppError('الموقع لطلاب من 13 سنة وطالع.', 400, 'too_young');
    if (age < 15 && (!guardian_name || !guardian_phone)) throw new D.AppError('محتاجين موافقة ولي أمرك عشان تكمل', 400, 'guardian_required');
  }
  const id = Number(db.prepare('INSERT INTO users(role, full_name, email, password_hash, birthdate, group_id, avatar, guardian_name, guardian_phone, guardian_consent_at, consent_text) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run('student', String(name).trim(), String(email).toLowerCase(), D.hashPassword(password), birthdate || null, group.id, '🙂',
      guardian_name || null, guardian_phone || null, guardian_name ? sqlNow() : null,
      guardian_name ? 'أوافق على إن ابني/بنتي يستخدم منصة دوري البايثون، وبياناته (الاسم وتاريخ الميلاد والإيميل) بتتخزن عند المدرّس.' : null).lastInsertRowid);
  db.prepare('INSERT INTO wallets(user_id) VALUES (?)').run(id);
  const token = crypto.randomBytes(24).toString('hex');
  const expires = new Date(Date.now() + 30 * 86400000).toISOString().replace('T', ' ').slice(0, 19);
  db.prepare('INSERT INTO auth_sessions(token, user_id, expires_at) VALUES (?,?,?)').run(token, id, expires);
  ctx.res.setHeader('Set-Cookie', `ppl_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  json(ctx.res, 200, { ok: true, user: userBundle(u), newUser: true });
});

route('POST', '/api/auth/login', async (ctx) => {
  const ip = ctx.req.socket.remoteAddress || 'x';
  if (!checkLoginRate(ip)) throw new D.AppError('محاولات كتير. استنى 10 دقايق وجرّب تاني.', 429, 'rate_limited');
  const { email, password } = ctx.body;
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').toLowerCase().trim());
  if (!u || !D.verifyPassword(password || '', u.password_hash)) { noteLoginFail(ip); throw new D.AppError('الإيميل أو كلمة السر مش مظبوطين. جرّب تاني.', 401, 'bad_credentials'); }
  if (!u.is_active) throw new D.AppError('حسابك موقوف. كلّم المدرّس.', 403, 'inactive');
  loginAttempts.delete(ip);
  const token = crypto.randomBytes(24).toString('hex');
  const expires = new Date(Date.now() + 30 * 86400000).toISOString().replace('T', ' ').slice(0, 19);
  db.prepare('INSERT INTO auth_sessions(token, user_id, expires_at) VALUES (?,?,?)').run(token, u.id, expires);
  ctx.res.setHeader('Set-Cookie', `ppl_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`);
  json(ctx.res, 200, { ok: true, user: userBundle(u) });
});

route('POST', '/api/auth/logout', async (ctx) => {
  const token = parseCookies(ctx.req).ppl_session;
  if (token) db.prepare('DELETE FROM auth_sessions WHERE token = ?').run(token);
  ctx.res.setHeader('Set-Cookie', 'ppl_session=; HttpOnly; Path=/; Max-Age=0');
  json(ctx.res, 200, { ok: true });
});

route('GET', '/api/me', async (ctx) => {
  if (!ctx.user) return json(ctx.res, 200, { user: null });
  json(ctx.res, 200, { user: userBundle(ctx.user) });
});

route('POST', '/api/me/avatar', async (ctx) => {
  const u = requireUser(ctx);
  const { avatar } = ctx.body;
  if (!avatar || String(avatar).length > 4) throw new D.AppError('اختار أفاتار من اللي موجودين', 400);
  db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(String(avatar), u.id);
  json(ctx.res, 200, { ok: true, user: userBundle(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) });
});

/* ---------- الرئيسية ---------- */
route('GET', '/api/home', async (ctx) => {
  const u = requireUser(ctx);
  const bundle = userBundle(u);
  const nextSession = db.prepare('SELECT * FROM class_sessions WHERE starts_at > ? ORDER BY starts_at ASC LIMIT 1').get(sqlNow());
  const openHw = db.prepare(`SELECT a.*, s.title AS session_title FROM assignments a
     LEFT JOIN class_sessions s ON s.id = a.session_id
     WHERE a.closes_at > ? AND (a.opens_at IS NULL OR a.opens_at <= ?)
     AND NOT EXISTS (SELECT 1 FROM submissions sub WHERE sub.assignment_id = a.id AND sub.student_id = ?)
     ORDER BY a.closes_at ASC LIMIT 1`).get(sqlNow(), sqlNow(), u.id);
  const cards = db.prepare(`SELECT ci.id, ci.definition_id, cd.name, cd.rarity, cd.power, cd.emoji, cd.color1, cd.color2, cd.category
     FROM card_instances ci JOIN card_definitions cd ON cd.id = ci.definition_id
     WHERE ci.owner_id = ? ORDER BY cd.power DESC LIMIT 5`).all(u.id);
  const lastSession = db.prepare("SELECT * FROM class_sessions WHERE starts_at < ? AND attendance_final = 1 ORDER BY starts_at DESC LIMIT 1").get(sqlNow());
  let leaderboard = [];
  if (lastSession) {
    leaderboard = db.prepare(`SELECT u.id, u.full_name, u.avatar, pe.delta AS pts FROM point_events pe
      JOIN users u ON u.id = pe.student_id WHERE pe.session_id = ? AND pe.rule_code = 'leaderboard.top'
      ORDER BY pe.delta DESC LIMIT 5`).all(lastSession.id);
  }
  if (!leaderboard.length) {
    const pts = D.pointsMap(db);
    leaderboard = db.prepare("SELECT id, full_name, avatar FROM users WHERE role = 'student' ORDER BY id").all()
      .map(x => ({ ...x, pts: pts.get(x.id) || 0 })).sort((a, b) => b.pts - a.pts).slice(0, 5);
  }
  const market = db.prepare(`SELECT cd.id, cd.name, cd.rarity, cd.emoji, cd.color1, cd.color2, cm.market_price, cm.prev_price,
      (SELECT COUNT(*) FROM market_orders o WHERE o.definition_id = cd.id AND o.side = 'sell' AND o.status = 'open') AS sells,
      (SELECT COUNT(*) FROM market_orders o WHERE o.definition_id = cd.id AND o.side = 'buy' AND o.status = 'open') AS buys
      FROM card_market cm JOIN card_definitions cd ON cd.id = cm.definition_id
      WHERE cm.definition_id <= 20
      ORDER BY (SELECT COUNT(*) FROM market_orders o WHERE o.definition_id = cd.id AND o.status = 'open') DESC LIMIT 3`).all();
  const unread = db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0').get(u.id).c;
  json(ctx.res, 200, { user: bundle, nextSession, homework: openHw || null, cards, leaderboard, market, unread });
});

/* ---------- الحصص والواجبات ---------- */
route('GET', '/api/sessions', async (ctx) => {
  const u = requireUser(ctx);
  const rows = db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM assignments a WHERE a.session_id = s.id) AS hw_count,
      (SELECT status FROM attendance at WHERE at.session_id = s.id AND at.student_id = ?) AS my_attendance
      FROM class_sessions s ORDER BY s.session_no DESC`).all(u.id);
  const sessions = rows.map(s => {
    const lock = lockInfo(u.id, s);
    const pr = progressRow(u.id, s.id);
    return { ...s, locked: lock.locked, lock_missing: lock.missing, lock_prev: lock.prev, progress: pr };
  });
  json(ctx.res, 200, { sessions });
});

route('GET', '/api/sessions/:id', async (ctx) => {
  const u = requireUser(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  const lock = lockInfo(u.id, s);
  if (lock.locked) return json(ctx.res, 200, { locked: true, session: s, lock });
  const assignments = db.prepare(`SELECT a.*, (SELECT status FROM submissions sub WHERE sub.assignment_id = a.id AND sub.student_id = ?) AS my_status,
     (SELECT score FROM submissions sub WHERE sub.assignment_id = a.id AND sub.student_id = ?) AS my_score
     FROM assignments a WHERE a.session_id = ? ORDER BY a.id`).all(u.id, u.id, s.id);
  const myPoints = db.prepare('SELECT rule_code, delta, reason, created_at FROM point_events WHERE student_id = ? AND session_id = ? ORDER BY id').all(u.id, s.id);
  const pr = progressRow(u.id, s.id);
  const att = db.prepare('SELECT status FROM attendance WHERE session_id = ? AND student_id = ?').get(s.id, u.id);
  const cert = db.prepare('SELECT code FROM certificates WHERE session_id = ? AND user_id = ?').get(s.id, u.id);
  const settings = D.getSettings(db);
  json(ctx.res, 200, {
    locked: false, session: s, assignments, myPoints, progress: pr,
    attendance: att ? att.status : null,
    questions: sessionQuestions(s.id, 'normal').map(q => ({ id: q.id, text: q.text, options: q.options, difficulty: q.difficulty, points: q.points })),
    lucky: { minutes: settings.lucky_minutes || 10, points: settings.lucky_points || 5, done: !!pr.lucky_at, score: pr.lucky_score },
    penalty: { count: settings.penalty_questions || 3, done: !!pr.penalty_at, score: pr.penalty_score },
    secret: { points: settings.secret_points || 10, done: !!pr.secret_at, live: sessionLive(s) },
    live: sessionLive(s), certificate: cert ? cert.code : null,
    lock
  });
});

route('POST', '/api/sessions/:id/summary-read', async (ctx) => {
  const u = requireUser(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  if (lockInfo(u.id, s).locked) throw new D.AppError('لازم تخلّص الحصة اللي قبلها الأول', 403, 'locked_session');
  progressRow(u.id, s.id);
  db.prepare('UPDATE session_progress SET summary_read_at = ? WHERE user_id = ? AND session_id = ?').run(sqlNow(), u.id, s.id);
  json(ctx.res, 200, { ok: true });
});

/* إجابة سؤال من أسئلة الحصة (normal / lucky / penalty) */
route('POST', '/api/sessions/:id/quiz', async (ctx) => {
  const u = requireUser(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  if (lockInfo(u.id, s).locked) throw new D.AppError('لازم تخلّص الحصة اللي قبلها الأول', 403, 'locked_session');
  const mode = String(ctx.body.mode || 'normal');
  if (!['normal', 'lucky', 'penalty'].includes(mode)) throw new D.AppError('نوع الأسئلة مش معروف', 400);
  const q = db.prepare('SELECT * FROM questions WHERE id = ? AND session_id = ? AND mode = ?').get(Number(ctx.body.question_id), s.id, mode);
  if (!q) throw new D.AppError('السؤال مش موجود', 404);
  const pr = progressRow(u.id, s.id);
  const settings = D.getSettings(db);
  if (mode === 'lucky') {
    if (!pr.lucky_at) throw new D.AppError('ابدأ الدقيقة المحظوظة الأول', 400, 'lucky_not_started');
    const left = new Date(String(pr.lucky_at).replace(' ', 'T') + 'Z').getTime() + (settings.lucky_minutes || 10) * 60000 - Date.now();
    if (left <= 0) throw new D.AppError('وقت الدقيقة المحظوظة خلص', 400, 'lucky_over');
  }
  if (mode === 'penalty' && !pr.penalty_at) throw new D.AppError('ابدأ ضربات الجزاء الأول', 400, 'penalty_not_started');
  const correct = Number(ctx.body.answer_index) === q.correct_index;
  const pts = mode === 'lucky' ? (settings.lucky_points || 5) : q.points;
  let awarded = 0;
  if (correct) {
    const key = `sq:${s.id}:${u.id}:${mode}:${q.id}`;
    const ok = D.addPoints(db, u.id, s.id, `session.${mode}`, pts, `إجابة صح — ${mode === 'lucky' ? 'الدقيقة المحظوظة' : mode === 'penalty' ? 'ضربة جزاء' : 'سؤال الحصة'}`, { uniqKey: key, refType: 'question', refId: q.id });
    if (ok) awarded = pts;
    if (mode === 'lucky') db.prepare('UPDATE session_progress SET lucky_score = lucky_score + ? WHERE user_id = ? AND session_id = ?').run(awarded, u.id, s.id);
    if (mode === 'penalty') db.prepare('UPDATE session_progress SET penalty_score = penalty_score + ? WHERE user_id = ? AND session_id = ?').run(awarded, u.id, s.id);
  }
  if (mode === 'normal') {
    const all = db.prepare("SELECT id FROM questions WHERE session_id = ? AND mode = 'normal'").all(s.id).map(x => x.id);
    if (all.length) {
      const answered = db.prepare(`SELECT COUNT(DISTINCT ref_id) c FROM point_events WHERE student_id = ? AND rule_code = 'session.normal' AND ref_id IN (${all.map(() => '?').join(',')})`).get(u.id, ...all).c;
      if (answered >= all.length) db.prepare('UPDATE session_progress SET quiz_done_at = ? WHERE user_id = ? AND session_id = ?').run(sqlNow(), u.id, s.id);
    }
  }
  json(ctx.res, 200, { ok: true, correct, awarded, correct_index: q.correct_index, points: pts });
});

route('POST', '/api/sessions/:id/lucky/start', async (ctx) => {
  const u = requireUser(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  const pr = progressRow(u.id, s.id);
  if (pr.lucky_at) throw new D.AppError('لعبت الدقيقة المحظوظة في الحصة دي', 400, 'lucky_used');
  const settings = D.getSettings(db);
  db.prepare('UPDATE session_progress SET lucky_at = ?, lucky_score = 0 WHERE user_id = ? AND session_id = ?').run(sqlNow(), u.id, s.id);
  json(ctx.res, 200, {
    ok: true, ends_at: new Date(Date.now() + (settings.lucky_minutes || 10) * 60000).toISOString(),
    questions: sessionQuestions(s.id, 'lucky').map(q => ({ id: q.id, text: q.text, options: q.options }))
  });
});

route('POST', '/api/sessions/:id/penalty/start', async (ctx) => {
  const u = requireUser(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  const pr = progressRow(u.id, s.id);
  if (pr.penalty_at) throw new D.AppError('لعبت ضربات الجزاء في الحصة دي', 400, 'penalty_used');
  db.prepare('UPDATE session_progress SET penalty_at = ?, penalty_score = 0 WHERE user_id = ? AND session_id = ?').run(sqlNow(), u.id, s.id);
  json(ctx.res, 200, { ok: true, questions: sessionQuestions(s.id, 'penalty').map(q => ({ id: q.id, text: q.text, options: q.options, points: q.points })) });
});

/* الكود السري: مرة واحدة، وجوه وقت الحصة بس */
route('POST', '/api/sessions/:id/secret', async (ctx) => {
  const u = requireUser(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  if (lockInfo(u.id, s).locked) throw new D.AppError('لازم تخلّص الحصة اللي قبلها الأول', 403, 'locked_session');
  if (!sessionLive(s)) throw new D.AppError('الكود السري شغال وقت الحصة بس', 400, 'not_live');
  const sec = db.prepare('SELECT * FROM session_secrets WHERE session_id = ?').get(s.id);
  if (!sec) throw new D.AppError('مفيش كود سري للحصة دي', 404, 'no_secret');
  const pr = progressRow(u.id, s.id);
  if (pr.secret_at) throw new D.AppError('انت خدت نقط الكود السري خلاص', 400, 'secret_used');
  const code = String(ctx.body.code || '').trim().toUpperCase();
  const hash = crypto.createHash('sha256').update(code).digest('hex');
  if (hash !== sec.code_hash) throw new D.AppError('الكود مش صح', 400, 'wrong_secret');
  const settings = D.getSettings(db);
  db.prepare('UPDATE session_progress SET secret_at = ? WHERE user_id = ? AND session_id = ?').run(sqlNow(), u.id, s.id);
  D.addPoints(db, u.id, s.id, 'session.secret', settings.secret_points || 10, 'الكود السري', { uniqKey: `secret:${s.id}:${u.id}` });
  json(ctx.res, 200, { ok: true, points: settings.secret_points || 10 });
});

/* التقرير الأسبوعي (قابل للطباعة) */
function weekRange(offset = 0) {
  const now = new Date();
  const day = (now.getDay() + 1) % 7; // السبت بداية الأسبوع
  const start = new Date(now); start.setDate(now.getDate() - day - offset * 7); start.setHours(0, 0, 0, 0);
  const end = new Date(start); end.setDate(start.getDate() + 7);
  return { start, end };
}
route('GET', '/api/reports/weekly', async (ctx) => {
  const u = requireUser(ctx);
  const studentId = ctx.query.student ? Number(ctx.query.student) : u.id;
  if (studentId !== u.id && u.role === 'student') throw new D.AppError('مش مسموح', 403);
  const student = db.prepare('SELECT id, full_name, avatar FROM users WHERE id = ?').get(studentId);
  if (!student) throw new D.AppError('الطالب مش موجود', 404);
  const offset = Number(ctx.query.week || 0);
  const { start, end } = weekRange(offset);
  const fmt = (d) => d.toISOString().replace('T', ' ').slice(0, 19);
  const events = db.prepare('SELECT rule_code, delta, reason, created_at FROM point_events WHERE student_id = ? AND created_at >= ? AND created_at < ? ORDER BY id').all(studentId, fmt(start), fmt(end));
  const points = events.reduce((a, e) => a + e.delta, 0);
  const att = db.prepare(`SELECT s.title, s.session_no, a.status FROM attendance a JOIN class_sessions s ON s.id = a.session_id
      WHERE a.student_id = ? AND s.starts_at >= ? AND s.starts_at < ? ORDER BY s.session_no`).all(studentId, fmt(start), fmt(end));
  const hw = db.prepare(`SELECT a.title, sub.status, sub.score FROM assignments a
      LEFT JOIN submissions sub ON sub.assignment_id = a.id AND sub.student_id = ?
      WHERE a.closes_at >= ? AND a.closes_at < ? ORDER BY a.id`).all(studentId, fmt(start), fmt(end));
  const all = db.prepare('SELECT student_id, SUM(delta) p FROM point_events GROUP BY student_id ORDER BY p DESC').all();
  const rank = all.findIndex(r => r.student_id === studentId) + 1;
  const weekEvents = db.prepare('SELECT student_id, SUM(delta) p FROM point_events WHERE created_at >= ? AND created_at < ? GROUP BY student_id ORDER BY p DESC').all(fmt(start), fmt(end));
  const weekRank = weekEvents.findIndex(r => r.student_id === studentId) + 1;
  const pts = D.pointsOf(db, studentId);
  json(ctx.res, 200, {
    student, from: fmt(start), to: fmt(end), points, events, attendance: att, homework: hw,
    rank, weekRank, students: all.length, total: pts, rankLabel: D.rankFor(db, pts, all.map(r => r.p))
  });
});

route('GET', '/api/certificate/:code', async (ctx) => {
  const row = db.prepare(`SELECT c.*, s.title, s.session_no, s.starts_at, u.full_name, g.name AS group_name
      FROM certificates c JOIN class_sessions s ON s.id = c.session_id JOIN users u ON u.id = c.user_id
      LEFT JOIN groups g ON g.id = u.group_id WHERE c.code = ?`).get(ctx.params.code);
  if (!row) throw new D.AppError('الشهادة مش موجودة', 404);
  json(ctx.res, 200, { certificate: row });
});

/* ---------- المدفوعات (تحويلات إنستاباي يدوية) ---------- */
route('POST', '/api/payments', async (ctx) => {
  const u = requireUser(ctx);
  const amount = Number(ctx.body.amount_egp);
  const coins = Number(ctx.body.coins);
  if (!(amount > 0)) throw new D.AppError('اكتب المبلغ اللي حوّلته', 400);
  if (!(coins > 0)) throw new D.AppError('اكتب عدد الكوينز المطلوب', 400);
  const ref = String(ctx.body.reference || '').trim();
  if (ref.length < 4) throw new D.AppError('اكتب رقم عملية التحويل', 400);
  const id = Number(db.prepare('INSERT INTO payments(user_id, amount_egp, coins, method, reference, note) VALUES (?,?,?,?,?,?)')
    .run(u.id, amount, coins, String(ctx.body.method || 'instapay'), ref, String(ctx.body.note || '')).lastInsertRowid);
  D.notify(db, u.id, 'payment', 'استلمنا طلب التحويل', `هنراجعه ونضيف ${coins} كوين بعد التأكيد`, '#/wallet');
  json(ctx.res, 200, { ok: true, id });
});

route('GET', '/api/payments/mine', async (ctx) => {
  const u = requireUser(ctx);
  json(ctx.res, 200, { payments: db.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(u.id) });
});

route('GET', '/api/admin/payments', async (ctx) => {
  requireAdmin(ctx);
  const rows = db.prepare(`SELECT p.*, u.full_name, u.email FROM payments p JOIN users u ON u.id = p.user_id ORDER BY (p.status = 'pending') DESC, p.id DESC LIMIT 100`).all();
  json(ctx.res, 200, { payments: rows });
});

route('POST', '/api/admin/payments/:id/approve', async (ctx) => {
  const admin = requireAdmin(ctx);
  const p = db.prepare('SELECT * FROM payments WHERE id = ?').get(ctx.params.id);
  if (!p) throw new D.AppError('الطلب مش موجود', 404);
  if (p.status !== 'pending') throw new D.AppError('الطلب ده اتراجع قبل كده', 400);
  db.prepare("UPDATE payments SET status = 'approved', reviewed_by = ?, reviewed_at = ? WHERE id = ?").run(admin.id, sqlNow(), p.id);
  D.walletMove(db, p.user_id, p.coins, 'payment_approved', 'payment', p.id, `تحويل إنستاباي ${p.amount_egp} ج.م`);
  D.notify(db, p.user_id, 'payment', 'اتأكد التحويل ✅', `اتضاف ${p.coins} كوين لمحفظتك`, '#/wallet');
  D.audit(db, admin.id, 'payment.approve', 'payment', p.id, null, { coins: p.coins, amount: p.amount_egp });
  json(ctx.res, 200, { ok: true });
});

route('POST', '/api/admin/payments/:id/reject', async (ctx) => {
  const admin = requireAdmin(ctx);
  const p = db.prepare('SELECT * FROM payments WHERE id = ?').get(ctx.params.id);
  if (!p) throw new D.AppError('الطلب مش موجود', 404);
  if (p.status !== 'pending') throw new D.AppError('الطلب ده اتراجع قبل كده', 400);
  const reason = String(ctx.body.reason || 'التحويل مش واضح').slice(0, 200);
  db.prepare("UPDATE payments SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, reject_reason = ? WHERE id = ?").run(admin.id, sqlNow(), reason, p.id);
  D.notify(db, p.user_id, 'payment', 'التحويل اترفض', reason, '#/wallet');
  D.audit(db, admin.id, 'payment.reject', 'payment', p.id, null, { reason });
  json(ctx.res, 200, { ok: true });
});

route('GET', '/api/assignments/:id', async (ctx) => {
  const u = requireUser(ctx);
  const a = db.prepare('SELECT a.*, s.title AS session_title, s.session_no FROM assignments a LEFT JOIN class_sessions s ON s.id = a.session_id WHERE a.id = ?').get(ctx.params.id);
  if (!a) throw new D.AppError('الواجب مش موجود', 404);
  const sub = db.prepare('SELECT * FROM submissions WHERE assignment_id = ? AND student_id = ?').get(a.id, u.id);
  json(ctx.res, 200, { assignment: a, submission: sub || null });
});

route('POST', '/api/assignments/:id/submit', async (ctx) => {
  const u = requireUser(ctx);
  const a = db.prepare('SELECT * FROM assignments WHERE id = ?').get(ctx.params.id);
  if (!a) throw new D.AppError('الواجب مش موجود', 404);
  const now = sqlNow();
  if (a.opens_at && a.opens_at > now) throw new D.AppError('الواجب لسه مفتحش', 400);
  const late = !!(a.closes_at && a.closes_at < now);
  const existing = db.prepare('SELECT * FROM submissions WHERE assignment_id = ? AND student_id = ?').get(a.id, u.id);
  if (existing) throw new D.AppError('سلّمت الواجب ده قبل كده', 400, 'already_submitted');
  const content = String(ctx.body.content || '').trim();
  if (content.length < 5) throw new D.AppError('اكتب إجابتك الأول (5 حروف على الأقل)', 400);
  db.prepare('INSERT INTO submissions(assignment_id, student_id, content, status, is_late) VALUES (?,?,?,?,?)').run(a.id, u.id, content, 'submitted', late ? 1 : 0);
  const s = D.getSettings(db);
  const pts = late ? Math.max(1, Math.round((s.homework_submit || 5) * (s.homework_late_ratio || 0.5))) : (s.homework_submit || 5);
  D.addPoints(db, u.id, a.session_id, 'homework.submitted', pts, `سلّمت واجب ${a.title}${late ? ' (متأخر)' : ''}`, { uniqKey: `hw:${a.id}:${u.id}`, refType: 'assignment', refId: a.id });
  json(ctx.res, 200, { ok: true, message: late ? `استلمناه متأخر — خدت ${pts} نقطة` : 'استلمنا واجبك ✅ هيتصحح قبل الحصة الجاية', points: pts, late });
});

/* ================= الحصص: التتابع والأسئلة ================= */
function progressRow(userId, sessionId) {
  let r = db.prepare('SELECT * FROM session_progress WHERE user_id = ? AND session_id = ?').get(userId, sessionId);
  if (!r) {
    db.prepare('INSERT INTO session_progress(user_id, session_id) VALUES (?,?)').run(userId, sessionId);
    r = db.prepare('SELECT * FROM session_progress WHERE user_id = ? AND session_id = ?').get(userId, sessionId);
  }
  return r;
}
function sessionQuestions(sessionId, mode) {
  return db.prepare('SELECT id, text, type, options, difficulty, points FROM questions WHERE session_id = ? AND mode = ? ORDER BY id').all(sessionId, mode)
    .map(q => ({ ...q, options: JSON.parse(q.options) }));
}
/* الحصة مقفولة لو اللي قبلها مش مخلص (ملخص + واجب + أسئلة) */
function lockInfo(userId, session) {
  const prev = db.prepare('SELECT * FROM class_sessions WHERE group_id = ? AND session_no < ? ORDER BY session_no DESC LIMIT 1').get(session.group_id, session.session_no);
  if (!prev) return { locked: false, prev: null, missing: [] };
  const pr = progressRow(userId, prev.id);
  const hw = db.prepare(`SELECT COUNT(*) c FROM assignments a WHERE a.session_id = ? AND a.type = 'homework'`).get(prev.id).c;
  const hwDone = db.prepare(`SELECT COUNT(*) c FROM submissions sub JOIN assignments a ON a.id = sub.assignment_id WHERE a.session_id = ? AND sub.student_id = ?`).get(prev.id, userId).c;
  const qCount = db.prepare("SELECT COUNT(*) c FROM questions WHERE session_id = ? AND mode = 'normal'").get(prev.id).c;
  const missing = [];
  if (!pr.summary_read_at) missing.push('summary');
  if (hw > 0 && hwDone < hw) missing.push('homework');
  if (qCount > 0 && !pr.quiz_done_at) missing.push('quiz');
  return { locked: missing.length > 0, prev: { id: prev.id, session_no: prev.session_no, title: prev.title }, missing };
}
function sessionOpen(session) {
  // الحصة متاحة للكويز/الكود من ساعة قبل بدايتها لحد 3 ساعات بعدها
  const start = new Date(String(session.starts_at).replace(' ', 'T') + 'Z').getTime();
  const end = session.ends_at ? new Date(String(session.ends_at).replace(' ', 'T') + 'Z').getTime() : start + 3 * 3600000;
  return { start, end: Math.max(end, start + 3600000), now: Date.now() };
}
function sessionLive(session) {
  const w = sessionOpen(session);
  return w.now >= w.start - 3600000 && w.now <= w.end;
}

/* ---------- النقاط والترتيب ---------- */
route('GET', '/api/points', async (ctx) => {
  const u = requireUser(ctx);
  const rows = db.prepare('SELECT rule_code, delta, reason, created_at FROM point_events WHERE student_id = ? ORDER BY id DESC LIMIT 100').all(u.id);
  json(ctx.res, 200, { events: rows, total: D.pointsOf(db, u.id) });
});

route('GET', '/api/leaderboard', async (ctx) => {
  const u = requireUser(ctx);
  const period = ctx.query.get('period') || 'term';
  const pts = D.pointsMap(db);
  const users = db.prepare("SELECT id, full_name, avatar FROM users WHERE role = 'student' AND is_active = 1").all();
  let rows = users.map(x => ({ ...x, points: Math.max(0, pts.get(x.id) || 0) }));
  if (period !== 'term') {
    const since = period === 'week' ? 7 : 30;
    const cutoff = new Date(Date.now() - since * 86400000).toISOString().replace('T', ' ').slice(0, 19);
    const map = new Map();
    for (const r of db.prepare('SELECT student_id, SUM(delta) d FROM point_events WHERE created_at >= ? GROUP BY student_id').all(cutoff)) map.set(r.student_id, r.d);
    rows = rows.map(x => ({ ...x, points: Math.max(0, map.get(x.id) || 0) }));
  }
  rows.sort((a, b) => b.points - a.points);
  const all = rows.map(r => r.points);
  rows = rows.map((r, i) => ({ ...r, position: i + 1, rank: D.rankFor(db, r.points, all), isMe: r.id === u.id }));
  const mine = rows.find(r => r.isMe);
  json(ctx.res, 200, { rows, me: mine, period, showLeaderboard: !!D.getSettings(db).show_leaderboard });
});

/* ---------- المحفظة ---------- */
route('GET', '/api/wallet', async (ctx) => {
  const u = requireUser(ctx);
  const w = D.walletRow(db, u.id);
  const txs = db.prepare('SELECT delta, kind, note, balance_after, created_at FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 60').all(u.id);
  json(ctx.res, 200, { balance: w.coins_balance, held: w.coins_held, transactions: txs });
});

route('POST', '/api/codes/redeem', async (ctx) => {
  const u = requireUser(ctx);
  const raw = String(ctx.body.code || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!raw) throw new D.AppError('اكتب الكود الأول', 400);
  // حد المحاولات: 5 في الساعة
  const recent = db.prepare("SELECT COUNT(*) c FROM code_attempts WHERE user_id = ? AND ok = 0 AND created_at > datetime('now','-1 hour')").get(u.id).c;
  if (recent >= 5) throw new D.AppError('محاولات كتير. استنى 15 دقيقة وجرّب تاني.', 429, 'rate_limited');
  const hash = crypto.createHash('sha256').update('ppl:' + raw).digest('hex');
  const code = db.prepare('SELECT * FROM coin_codes WHERE code_hash = ?').get(hash);
  const fail = (msg, code2) => { db.prepare('INSERT INTO code_attempts(user_id, ok) VALUES (?,0)').run(u.id); throw new D.AppError(msg, 400, code2); };
  if (!code) fail('الكود مش مظبوط. اتأكد من الحروف وجرّب تاني.', 'invalid');
  if (code.status === 'used') {
    const when = code.used_at ? new Date(code.used_at.replace(' ', 'T') + 'Z').toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo' }) : '';
    fail(`الكود ده اتستخدم قبل كده${when ? ' يوم ' + when : ''}.`, 'used');
  }
  if (code.status === 'revoked') fail('الكود ده ملغي. كلّم المدرّس.', 'revoked');
  if (code.status === 'expired' || code.expires_at < sqlNow()) {
    db.prepare("UPDATE coin_codes SET status = 'expired' WHERE id = ?").run(code.id);
    fail('الكود ده انتهت صلاحيته. كلّم المدرّس.', 'expired');
  }
  db.prepare("UPDATE coin_codes SET status = 'used', used_by = ?, used_at = ? WHERE id = ? AND status = 'active'").run(u.id, sqlNow(), code.id);
  const bal = D.walletMove(db, u.id, code.coins, 'code_redeem', 'coin_code', code.id, `استخدمت كود بقيمة ${code.coins}`);
  db.prepare('INSERT INTO code_attempts(user_id, ok) VALUES (?,1)').run(u.id);
  D.notify(db, u.id, 'coins', `اتضاف ${code.coins} كوين لمحفظتك 🎉`, 'تقدر تشتري بيه كروت من السوق', '#wallet');
  json(ctx.res, 200, { ok: true, coins: code.coins, balance: bal, message: `اتضاف ${code.coins} كوين لمحفظتك 🎉` });
});

/* ---------- الكروت ---------- */
const VENUE_CARD_SLUG = {
  'Cairo Star': 'cairo', 'Rome Star': 'rome', 'Dubai Star': 'dubai', 'London Star': 'london', 'Tokyo Star': 'tokyo',
  'Vegas Star': 'vegas', 'Sydney Star': 'sydney', 'Rio Star': 'rio', 'New York Star': 'newyork', 'Paris Star': 'paris'
};

function cardView(row) {
  return {
    id: row.id,
    definitionId: row.definition_id,
    name: row.name,
    rarity: row.rarity,
    category: row.category,
    power: row.power,
    description: row.description,
    emoji: row.emoji,
    color1: row.color1,
    color2: row.color2,
    tradeable: !!row.is_tradeable,
    source: row.source,
    locked: !!row.is_locked,
    acquiredAt: row.acquired_at,
    tier: row.tier || null,
    venue: VENUE_CARD_SLUG[row.name] || null,
    marketPrice: row.market_price || null
  };
}

route('GET', '/api/cards', async (ctx) => {
  const u = requireUser(ctx);
  const rows = db.prepare(`SELECT ci.*, cd.name, cd.rarity, cd.category, cd.power, cd.description, cd.emoji, cd.color1, cd.color2, cd.is_tradeable, cd.tier,
     cm.market_price FROM card_instances ci JOIN card_definitions cd ON cd.id = ci.definition_id
     LEFT JOIN card_market cm ON cm.definition_id = cd.id WHERE ci.owner_id = ? ORDER BY cd.power DESC, ci.id DESC`).all(u.id);
  json(ctx.res, 200, { cards: rows.map(cardView) });
});

route('GET', '/api/cards/:id', async (ctx) => {
  const u = requireUser(ctx);
  const row = db.prepare(`SELECT ci.*, cd.name, cd.rarity, cd.category, cd.power, cd.description, cd.emoji, cd.color1, cd.color2, cd.is_tradeable,
     cm.market_price, cm.min_price, cm.max_price FROM card_instances ci JOIN card_definitions cd ON cd.id = ci.definition_id
     LEFT JOIN card_market cm ON cm.definition_id = cd.id WHERE ci.id = ?`).get(ctx.params.id);
  if (!row) throw new D.AppError('الكارت مش موجود', 404);
  if (row.owner_id !== u.id) throw new D.AppError('الكارت ده مش بتاعك', 403);
  const order = db.prepare("SELECT * FROM market_orders WHERE card_instance_id = ? AND status = 'open'").get(row.id);
  const s = D.getSettings(db);
  let band = null;
  if (row.market_price) {
    const b = priceBand({ market_price: row.market_price, min_price: row.min_price, max_price: row.max_price }, s);
    band = { low: b.low, high: b.high, fee: s.market_fee_pct };
  }
  json(ctx.res, 200, { card: cardView(row), order: order || null, band });
});

route('POST', '/api/cards/:id/sell', async (ctx) => {
  const u = requireUser(ctx);
  const s = D.getSettings(db);
  expireOrders();
  const inst = db.prepare('SELECT ci.*, cd.is_tradeable, cd.name FROM card_instances ci JOIN card_definitions cd ON cd.id = ci.definition_id WHERE ci.id = ?').get(ctx.params.id);
  if (!inst || inst.owner_id !== u.id) throw new D.AppError('الكارت مش بتاعك', 403);
  if (!inst.is_tradeable) throw new D.AppError('الكارت ده مش للتداول', 400, 'untradeable');
  if (inst.is_locked) throw new D.AppError('الكارت معروض للبيع بالفعل', 400, 'locked');
  const openCount = db.prepare("SELECT COUNT(*) c FROM market_orders WHERE user_id = ? AND status = 'open'").get(u.id).c;
  if (openCount >= (s.open_orders_limit || 5)) throw new D.AppError('وصلت للحد الأقصى من الأوامر المفتوحة (5). اقفل أمر الأول.', 400);
  const m = db.prepare('SELECT * FROM card_market WHERE definition_id = ?').get(inst.definition_id);
  if (!m) throw new D.AppError('الكارت ده مش في السوق', 400);
  const price = Math.round(Number(ctx.body.price || 0));
  if (!price) throw new D.AppError('حدد سعر للكارت', 400);
  const band = priceBand(m, s);
  if (price < band.low || price > band.high) throw new D.AppError(`السعر لازم يكون بين ${band.low} و ${band.high} كوين (${s.price_band_pct}% من سعر السوق)`, 400, 'out_of_band');
  const hours = [24, 48, 72].includes(Number(ctx.body.hours)) ? Number(ctx.body.hours) : 72;
  const orderId = withTx(() => {
    db.prepare('UPDATE card_instances SET is_locked = 1 WHERE id = ?').run(inst.id);
    return Number(db.prepare('INSERT INTO market_orders(definition_id, side, user_id, price, card_instance_id, status, expires_at) VALUES (?,?,?,?,?,?,?)')
      .run(inst.definition_id, 'sell', u.id, price, inst.id, 'open', D.addHoursIso(hours)).lastInsertRowid);
  });
  // العرض بيفضل ظاهر في «كروت اللاعبين» لحد ما حد يشتريه بنفسه (مش بيتنفذ تلقائي على طلب شراء قديم)
  const after = db.prepare('SELECT * FROM market_orders WHERE id = ?').get(orderId);
  json(ctx.res, 200, {
    ok: true,
    order: after,
    sold: after.status === 'filled',
    message: after.status === 'filled' ? `اتباع على طول! «${inst.name}» راح لحساب حد تاني` : `تم، العرض بتاعك بقى في السوق بـ ${price} كوين`
  });
});

route('POST', '/api/cards/:id/quick-sell', async (ctx) => {
  const u = requireUser(ctx);
  const s = D.getSettings(db);
  const inst = db.prepare('SELECT ci.*, cd.is_tradeable, cd.name, cd.quick_sell FROM card_instances ci JOIN card_definitions cd ON cd.id = ci.definition_id WHERE ci.id = ?').get(ctx.params.id);
  if (!inst || inst.owner_id !== u.id) throw new D.AppError('الكارت مش بتاعك', 403);
  if (!inst.is_tradeable) throw new D.AppError('الكارت ده مش للتداول', 400);
  if (inst.is_locked) throw new D.AppError('الكارت معروض للبيع بالفعل', 400);
  const m = db.prepare('SELECT * FROM card_market WHERE definition_id = ?').get(inst.definition_id);
  const bestBuy = db.prepare("SELECT * FROM market_orders WHERE definition_id = ? AND side = 'buy' AND status = 'open' ORDER BY price DESC LIMIT 1").get(inst.definition_id);
  if (bestBuy) {
    const sellOrder = { id: 0, price: bestBuy.price, definition_id: inst.definition_id, user_id: u.id, coins_held: 0 };
    const res = executeSale(bestBuy, sellOrder, inst.id);
    return json(ctx.res, 200, { ok: true, sold: true, price: res.price, net: res.net, message: `اتباع على طول بـ ${res.price} كوين، وصلك ${res.net}` });
  }
  const systemPrice = Math.max(1, Math.round((m.market_price * (s.quick_sell_ratio || 70)) / 100));
  db.prepare('UPDATE card_instances SET owner_id = NULL, is_locked = 0 WHERE id = ?').run(inst.id);
  D.walletMove(db, u.id, systemPrice, 'quick_sell', 'card', inst.id, `بيع سريع لكارت ${inst.name}`);
  db.prepare("INSERT INTO price_history(definition_id, price, source) VALUES (?,?, 'quick_sell')").run(inst.definition_id, systemPrice);
  json(ctx.res, 200, { ok: true, sold: true, price: systemPrice, net: systemPrice, message: `اتباع للنظام بـ ${systemPrice} كوين` });
});

route('POST', '/api/cards/craft', async (ctx) => {
  const u = requireUser(ctx);
  const s = D.getSettings(db);
  const ids = (ctx.body.card_ids || []).map(Number).filter(Boolean);
  if (ids.length < (s.craft_min_cards || 3)) throw new D.AppError(`محتاج ${s.craft_min_cards || 3} كروت على الأقل`, 400);
  const insts = ids.map(id => db.prepare('SELECT ci.*, cd.rarity, cd.is_tradeable FROM card_instances ci JOIN card_definitions cd ON cd.id = ci.definition_id WHERE ci.id = ?').get(id));
  if (insts.some(i => !i || i.owner_id !== u.id)) throw new D.AppError('فيه كارت مش بتاعك', 403);
  if (insts.some(i => i.is_locked)) throw new D.AppError('فيه كارت معروض للبيع. اقفل العرض الأول.', 400);
  if (insts.some(i => !i.is_tradeable)) throw new D.AppError('كروت الأماكن مش بتتصنّع', 400);
  const w = D.walletRow(db, u.id);
  if (w.coins_balance < (s.craft_coins_cost || 150)) throw new D.AppError(`محتاج ${s.craft_coins_cost} كوين للتصنيع`, 400);
  const order = ['common', 'rare', 'epic', 'legendary'];
  const maxRarity = insts.reduce((acc, i) => Math.max(acc, order.indexOf(i.rarity)), 0);
  const targetRarity = order[Math.min(order.length - 1, maxRarity + 1)];
  D.walletMove(db, u.id, -(s.craft_coins_cost || 150), 'craft', 'craft', null, 'تصنيع كارت');
  for (const i of insts) db.prepare('DELETE FROM card_instances WHERE id = ?').run(i.id);
  const pool = db.prepare('SELECT id, name FROM card_definitions WHERE rarity = ? AND is_tradeable = 1').all(targetRarity);
  const pickDef = pool[Math.floor(Math.random() * pool.length)];
  db.prepare('INSERT INTO card_instances(definition_id, owner_id, source) VALUES (?,?,?)').run(pickDef.id, u.id, 'craft');
  json(ctx.res, 200, { ok: true, card: { name: pickDef.name, rarity: targetRarity }, message: `طلعلك «${pickDef.name}» ${targetRarity} 🎉` });
});

/* ---------- السوق ---------- */
route('GET', '/api/market/my/orders', async (ctx) => {
  const u = requireUser(ctx);
  expireOrders();
  const rows = db.prepare(`SELECT o.*, cd.name, cd.rarity, cd.emoji, cd.color1, cd.color2 FROM market_orders o
     JOIN card_definitions cd ON cd.id = o.definition_id WHERE o.user_id = ? ORDER BY o.id DESC LIMIT 60`).all(u.id);
  const watch = db.prepare('SELECT definition_id FROM watchlist WHERE user_id = ?').all(u.id).map(r => r.definition_id);
  json(ctx.res, 200, { orders: rows, watch });
});

route('POST', '/api/market/watch/:defId', async (ctx) => {
  const u = requireUser(ctx);
  const id = Number(ctx.params.defId);
  const has = db.prepare('SELECT id FROM watchlist WHERE user_id = ? AND definition_id = ?').get(u.id, id);
  if (has) db.prepare('DELETE FROM watchlist WHERE id = ?').run(has.id);
  else db.prepare('INSERT INTO watchlist(user_id, definition_id) VALUES (?,?)').run(u.id, id);
  json(ctx.res, 200, { ok: true, watching: !has });
});

route('GET', '/api/market', async (ctx) => {
  const u = requireUser(ctx);
  expireOrders();
  decayPrices();
  const s = D.getSettings(db);
  const q = (ctx.query.get('q') || '').trim();
  const rarity = ctx.query.get('rarity') || '';
  const sort = ctx.query.get('sort') || 'price_asc';
  const onlyBuys = ctx.query.get('has_buys') === '1';
  let rows = db.prepare(`SELECT cd.id, cd.name, cd.rarity, cd.category, cd.power, cd.emoji, cd.color1, cd.color2, cd.image,
      cm.market_price, cm.prev_price, cm.min_price, cm.max_price, cm.last_sale_price,
      (SELECT COUNT(*) FROM market_orders o WHERE o.definition_id = cd.id AND o.side = 'sell' AND o.status = 'open') AS sells,
      (SELECT COUNT(*) FROM market_orders o WHERE o.definition_id = cd.id AND o.side = 'buy' AND o.status = 'open') AS buys,
      (SELECT MIN(o.price) FROM market_orders o WHERE o.definition_id = cd.id AND o.side = 'sell' AND o.status = 'open') AS lowest_ask,
      (SELECT MAX(o.price) FROM market_orders o WHERE o.definition_id = cd.id AND o.side = 'buy' AND o.status = 'open') AS highest_bid
      FROM card_market cm JOIN card_definitions cd ON cd.id = cm.definition_id WHERE cd.is_tradeable = 1`).all();
  if (q) rows = rows.filter(r => r.name.includes(q));
  if (rarity) rows = rows.filter(r => r.rarity === rarity);
  if (onlyBuys) rows = rows.filter(r => r.buys > 0);
  const order = { common: 1, rare: 2, epic: 3, legendary: 4 };
  if (sort === 'price_asc') rows.sort((a, b) => a.market_price - b.market_price);
  else if (sort === 'price_desc') rows.sort((a, b) => b.market_price - a.market_price);
  else if (sort === 'rarity') rows.sort((a, b) => order[b.rarity] - order[a.rarity]);
  else rows.sort((a, b) => b.sells - a.sells);
  const histRows = db.prepare('SELECT definition_id, price FROM price_history ORDER BY id DESC').all();
  const histMap = new Map();
  for (const h of histRows) {
    const arr = histMap.get(h.definition_id) || [];
    if (arr.length < 12) arr.push(h.price);
    histMap.set(h.definition_id, arr);
  }
  const decayRows = db.prepare("SELECT definition_id, MAX(created_at) AS last FROM price_history WHERE source = 'decay' GROUP BY definition_id").all();
  const decayMap = new Map(decayRows.map(d => [d.definition_id, d.last]));
  rows = rows.map(r => {
    const last = decayMap.get(r.id);
    let refreshAt = null;
    if (last) {
      const t = new Date(String(last).replace(' ', 'T') + 'Z').getTime() + 24 * 3600 * 1000;
      refreshAt = new Date(t).toISOString();
    }
    return { ...r, spark: (histMap.get(r.id) || []).reverse(), refresh_at: refreshAt };
  });
  const watch = db.prepare('SELECT definition_id FROM watchlist WHERE user_id = ?').all(u.id).map(r => r.definition_id);
  json(ctx.res, 200, { items: rows, watch, feePct: s.market_fee_pct, bandPct: s.price_band_pct, coins: D.walletRow(db, u.id).coins_balance });
});

route('GET', '/api/market/:defId', async (ctx) => {
  const u = requireUser(ctx);
  expireOrders();
  const id = Number(ctx.params.defId);
  const def = db.prepare('SELECT * FROM card_definitions WHERE id = ?').get(id);
  if (!def) throw new D.AppError('الكارت مش موجود', 404);
  const m = db.prepare('SELECT * FROM card_market WHERE definition_id = ?').get(id);
  const s = D.getSettings(db);
  const history = db.prepare('SELECT price, source, created_at FROM price_history WHERE definition_id = ? ORDER BY id DESC LIMIT 40').all(id).reverse();
  const bestSell = db.prepare("SELECT price FROM market_orders WHERE definition_id = ? AND side = 'sell' AND status = 'open' ORDER BY price ASC LIMIT 1").get(id);
  const bestBuy = db.prepare("SELECT price FROM market_orders WHERE definition_id = ? AND side = 'buy' AND status = 'open' ORDER BY price DESC LIMIT 1").get(id);
  const sales = db.prepare('SELECT price, created_at FROM market_sales WHERE definition_id = ? ORDER BY id DESC LIMIT 5').all(id);
  const myCards = db.prepare('SELECT ci.id, ci.is_locked FROM card_instances ci WHERE ci.owner_id = ? AND ci.definition_id = ?').all(u.id, id);
  const band = priceBand(m, s);
  const watching = !!db.prepare('SELECT id FROM watchlist WHERE user_id = ? AND definition_id = ?').get(u.id, id);
  json(ctx.res, 200, {
    definition: def, market: m, history,
    bestSell: bestSell ? bestSell.price : null,
    bestBuy: bestBuy ? bestBuy.price : null,
    sales, myCards, band: { ...band, fee: s.market_fee_pct }, watching,
    coins: D.walletRow(db, u.id).coins_balance
  });
});

route('GET', '/api/market/:defId/book', async (ctx) => {
  const u = requireUser(ctx);
  expireOrders();
  const id = Number(ctx.params.defId);
  const def = db.prepare('SELECT * FROM card_definitions WHERE id = ?').get(id);
  if (!def) throw new D.AppError('الكارت مش موجود', 404);
  const m = db.prepare('SELECT * FROM card_market WHERE definition_id = ?').get(id);
  const s = D.getSettings(db);
  const sells = db.prepare("SELECT price, COUNT(*) qty FROM market_orders WHERE definition_id = ? AND side = 'sell' AND status = 'open' GROUP BY price ORDER BY price DESC").all(id);
  const buys = db.prepare("SELECT price, COUNT(*) qty FROM market_orders WHERE definition_id = ? AND side = 'buy' AND status = 'open' GROUP BY price ORDER BY price DESC").all(id);
  const band = priceBand(m, s);
  const openCount = db.prepare("SELECT COUNT(*) c FROM market_orders WHERE user_id = ? AND status = 'open'").get(u.id).c;
  const spark = db.prepare('SELECT price FROM price_history WHERE definition_id = ? ORDER BY id DESC LIMIT 14').all(id).map(r => r.price).reverse();
  json(ctx.res, 200, {
    definition: def, market: m, sells, buys,
    band: { ...band, fee: s.market_fee_pct },
    coins: D.walletRow(db, u.id).coins_balance,
    openCount, openLimit: s.open_orders_limit || 5, spark
  });
});

route('POST', '/api/market/orders', async (ctx) => {
  const u = requireUser(ctx);
  const s = D.getSettings(db);
  expireOrders();
  const side = ctx.body.side;
  const defId = Number(ctx.body.definition_id);
  const price = Math.round(Number(ctx.body.price));
  const def = db.prepare('SELECT * FROM card_definitions WHERE id = ?').get(defId);
  if (!def) throw new D.AppError('الكارت مش موجود', 404);
  if (!def.is_tradeable) throw new D.AppError('الكارت ده مش للتداول', 400);
  const m = db.prepare('SELECT * FROM card_market WHERE definition_id = ?').get(defId);
  const band = priceBand(m, s);
  if (!price || price < band.low || price > band.high) throw new D.AppError(`السعر لازم يكون بين ${band.low} و ${band.high} كوين`, 400, 'out_of_band');
  const openCount = db.prepare("SELECT COUNT(*) c FROM market_orders WHERE user_id = ? AND status = 'open'").get(u.id).c;
  if (openCount >= (s.open_orders_limit || 5)) throw new D.AppError('وصلت للحد الأقصى من الأوامر المفتوحة (5)', 400);
  if (side === 'buy') {
    const w = D.walletRow(db, u.id);
    if (w.coins_balance < price) throw new D.AppError('كوينزك مش كفاية للطلب ده', 400, 'insufficient_coins');
    const orderId = withTx(() => {
      D.walletMove(db, u.id, -price, 'buy_order_hold', 'market_order', null, `حجز ${price} كوين لطلب شراء ${def.name}`);
      db.prepare('UPDATE wallets SET coins_held = coins_held + ? WHERE user_id = ?').run(price, u.id);
      return Number(db.prepare("INSERT INTO market_orders(definition_id, side, user_id, price, coins_held, status, expires_at) VALUES (?, 'buy', ?, ?, ?, 'open', ?)")
        .run(defId, u.id, price, price, D.addHoursIso(s.order_expiry_hours || 72)).lastInsertRowid);
    });
    matchOrders(defId);
    const after = db.prepare('SELECT * FROM market_orders WHERE id = ?').get(orderId);
    return json(ctx.res, 200, { ok: true, order: after, filled: after.status === 'filled', message: after.status === 'filled' ? `تم، اشتريت «${def.name}»` : `تم، طلبك محجوز في السوق بـ ${price} كوين` });
  }
  const instId = Number(ctx.body.card_instance_id);
  const inst = db.prepare('SELECT * FROM card_instances WHERE id = ?').get(instId);
  if (!inst || inst.owner_id !== u.id) throw new D.AppError('اختار كارت من كروتك', 400);
  if (inst.is_locked) throw new D.AppError('الكارت معروض للبيع بالفعل', 400);
  if (inst.definition_id !== defId) throw new D.AppError('الكارت مش مطابق', 400);
  const orderId = withTx(() => {
    db.prepare('UPDATE card_instances SET is_locked = 1 WHERE id = ?').run(inst.id);
    return Number(db.prepare("INSERT INTO market_orders(definition_id, side, user_id, price, card_instance_id, status, expires_at) VALUES (?,?,?,?,?,'open',?)")
      .run(defId, 'sell', u.id, price, inst.id, D.addHoursIso(s.order_expiry_hours || 72)).lastInsertRowid);
  });
  const after = db.prepare('SELECT * FROM market_orders WHERE id = ?').get(orderId);
  json(ctx.res, 200, { ok: true, order: after, filled: after.status === 'filled', message: after.status === 'filled' ? `اتباع على طول! «${def.name}» خرج من كروتك` : `تم، العرض بقى في السوق بـ ${price} كوين` });
});

route('DELETE', '/api/market/orders/:id', async (ctx) => {
  const u = requireUser(ctx);
  const o = db.prepare('SELECT * FROM market_orders WHERE id = ?').get(ctx.params.id);
  if (!o) throw new D.AppError('الأمر مش موجود', 404);
  if (o.user_id !== u.id && u.role === 'student') throw new D.AppError('الأمر ده مش بتاعك', 403);
  if (o.status !== 'open') throw new D.AppError('الأمر خلص خلاص', 400);
  db.prepare("UPDATE market_orders SET status = 'cancelled' WHERE id = ?").run(o.id);
  if (o.side === 'buy') {
    D.walletMove(db, o.user_id, o.coins_held, 'buy_order_refund', 'market_order', o.id, 'رجوع كوينز طلب ملغي');
    db.prepare('UPDATE wallets SET coins_held = MAX(0, coins_held - ?) WHERE user_id = ?').run(o.coins_held, o.user_id);
  } else if (o.card_instance_id) {
    db.prepare('UPDATE card_instances SET is_locked = 0 WHERE id = ?').run(o.card_instance_id);
  }
  json(ctx.res, 200, { ok: true, message: 'اتلغى الأمر ورجعلك كل حاجة' });
});

/* ---------- كروت اللاعبين: كارت معيّن معروض بسعر، وشراء مباشر ---------- */
route('GET', '/api/player-cards', async (ctx) => {
  const u = requireUser(ctx);
  expireOrders();
  const rows = db.prepare(`SELECT o.id AS order_id, o.price, o.expires_at, o.created_at, o.user_id AS seller_id,
      u2.full_name AS seller_name, u2.avatar AS seller_avatar,
      ci.id AS instance_id, cd.id AS definition_id, cd.name, cd.rarity, cd.category, cd.power, cd.emoji, cd.color1, cd.color2, cd.image
    FROM market_orders o
    JOIN card_instances ci ON ci.id = o.card_instance_id
    JOIN card_definitions cd ON cd.id = o.definition_id
    JOIN users u2 ON u2.id = o.user_id
    WHERE o.side = 'sell' AND o.status = 'open' AND o.card_instance_id IS NOT NULL
    ORDER BY o.price ASC, o.id ASC LIMIT 60`).all();
  json(ctx.res, 200, {
    listings: rows.map(r => ({ ...r, mine: r.seller_id === u.id })),
    coins: D.walletRow(db, u.id).coins_balance,
    feePct: D.getSettings(db).market_fee_pct
  });
});

/* شراء عرض معيّن: كله جوّه معاملة واحدة، والفحص جوّه القفل */
route('POST', '/api/player-cards/:id/buy', async (ctx) => {
  const u = requireUser(ctx);
  const orderId = Number(ctx.params.id);
  if (!orderId) throw new D.AppError('العرض مش موجود', 404);
  expireOrders();
  const out = withTx(() => {
    const o = db.prepare("SELECT * FROM market_orders WHERE id = ? AND side = 'sell'").get(orderId);
    if (!o || !o.card_instance_id) throw new D.AppError('العرض مش موجود', 404, 'gone');
    if (o.status !== 'open') throw new D.AppError('العرض خلص خلاص، حد سبقك', 409, 'gone');
    if (o.user_id === u.id) throw new D.AppError('مش تقدر تشتري كارتَك انت', 400, 'self_trade');
    const inst = db.prepare('SELECT * FROM card_instances WHERE id = ?').get(o.card_instance_id);
    if (!inst || inst.owner_id !== o.user_id || !inst.is_locked) {
      db.prepare("UPDATE market_orders SET status = 'cancelled' WHERE id = ?").run(o.id);
      throw new D.AppError('العرض بقى مش صالح', 409, 'stale');
    }
    const s = D.getSettings(db);
    const price = o.price;
    const w = D.walletRow(db, u.id);
    if (w.coins_balance < price) throw new D.AppError(`رصيدك ${w.coins_balance} كوين، والسعر ${price}`, 400, 'insufficient_coins');
    const fee = Math.round((price * (s.market_fee_pct || 0)) / 100);
    const net = price - fee;
    D.walletMove(db, u.id, -price, 'market_buy', 'market_order', o.id, `اشتريت كارت بـ ${price} كوين`);
    db.prepare("UPDATE market_orders SET status = 'filled' WHERE id = ?").run(o.id);
    db.prepare('UPDATE card_instances SET owner_id = ?, is_locked = 0 WHERE id = ?').run(u.id, inst.id);
    D.walletMove(db, o.user_id, net, 'market_sale', 'market_order', o.id, `بعت كارت بـ ${price} كوين`);
    const pr = bumpPrice(o.definition_id);
    const saleId = Number(db.prepare('INSERT INTO market_sales(buy_order_id, sell_order_id, card_instance_id, definition_id, buyer_id, seller_id, price, fee, net_to_seller, price_before, price_after) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(null, o.id, inst.id, o.definition_id, u.id, o.user_id, price, fee, net, pr.before, pr.after).lastInsertRowid);
    const def = db.prepare('SELECT name FROM card_definitions WHERE id = ?').get(o.definition_id);
    D.notify(db, o.user_id, 'market', 'كارتك اتباع', `«${def.name}» اتباع بـ ${price} كوين، وصلك ${net} بعد العمولة`, '#market');
    D.notify(db, u.id, 'market', 'اشتريت كارت', `«${def.name}» بقى في كروتك`, '#cards');
    return { saleId, price, fee, net, name: def.name, coins: D.walletRow(db, u.id).coins_balance };
  });
  json(ctx.res, 200, { ok: true, ...out, message: `اشتريت «${out.name}» بـ ${out.price} كوين` });
});

/* ---------- الباقات ---------- */
route('GET', '/api/packages', async (ctx) => {
  const u = requireUser(ctx);
  const rows = db.prepare('SELECT * FROM packages WHERE is_active = 1 ORDER BY price_coins').all();
  json(ctx.res, 200, { packages: rows, coins: D.walletRow(db, u.id).coins_balance });
});

route('POST', '/api/packages/:id/buy', async (ctx) => {
  const u = requireUser(ctx);
  const p = db.prepare('SELECT * FROM packages WHERE id = ? AND is_active = 1').get(ctx.params.id);
  if (!p) throw new D.AppError('الباقة مش موجودة', 404);
  const w = D.walletRow(db, u.id);
  if (w.coins_balance < p.price_coins) throw new D.AppError('كوينزك مش كافية للباقة دي', 400, 'insufficient_coins');
  D.walletMove(db, u.id, -p.price_coins, 'package_purchase', 'package', p.id, `اشتريت ${p.name}`);
  const pool = p.rarity_pool.split(',');
  const got = [];
  for (const rarity of pool) {
    const defs = db.prepare('SELECT * FROM card_definitions WHERE rarity = ? AND is_tradeable = 1').all(rarity);
    const d = defs[Math.floor(Math.random() * defs.length)];
    db.prepare('INSERT INTO card_instances(definition_id, owner_id, source) VALUES (?,?,?)').run(d.id, u.id, 'package');
    got.push({ name: d.name, rarity: d.rarity, emoji: d.emoji, color1: d.color1, color2: d.color2, power: d.power });
  }
  json(ctx.res, 200, { ok: true, cards: got, coins: D.walletRow(db, u.id).coins_balance, message: `فتحت ${got.length} كروت 🎉` });
});

/* ---------- البروفايل: إحصائيات اللاعب ---------- */
function uniqueId(id) {
  const n = Number(id) * 2654435761 % 1000000000;
  const s = String(n).padStart(9, '0');
  return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6, 9)}-${id}`;
}
route('GET', '/api/profile', async (ctx) => {
  const u = requireUser(ctx);
  const b = userBundle(u);
  const played = db.prepare('SELECT COUNT(*) c FROM match_participants p JOIN matches m ON m.id = p.match_id WHERE p.user_id = ? AND m.status = ?').get(u.id, 'finished').c;
  const won = db.prepare('SELECT COUNT(*) c FROM matches WHERE winner_id = ? AND status = ?').get(u.id, 'finished').c;
  const winPct = played ? Math.round((won / played) * 100) : 0;
  const recent = db.prepare(`SELECT m.id, m.winner_id FROM matches m JOIN match_participants p ON p.match_id = m.id
     WHERE p.user_id = ? AND m.status = 'finished' ORDER BY m.id DESC LIMIT 30`).all(u.id);
  let streak = 0;
  for (const m of recent) { if (m.winner_id === u.id) streak++; else break; }
  const answers = db.prepare("SELECT COUNT(*) c FROM point_events WHERE student_id = ? AND (rule_code LIKE 'question%' OR rule_code LIKE 'session.%') AND delta > 0").get(u.id).c;
  const days = Math.max(1, Math.ceil((Date.now() - new Date(String(u.created_at).replace(' ', 'T') + 'Z').getTime()) / 86400000));
  const venues = db.prepare('SELECT id, name, slug, accent_color FROM venues WHERE is_active = 1 ORDER BY sort_order').all();
  const winsByVenue = {};
  db.prepare('SELECT venue_id, wins, earned_at FROM venue_wins WHERE user_id = ?').all(u.id).forEach(r => { winsByVenue[r.venue_id] = r; });
  const venueCards = {};
  db.prepare(`SELECT vr.venue_id, cd.id, cd.name, cd.slug, cd.rarity, cd.power, cd.emoji, cd.category
      FROM venue_rewards vr JOIN card_definitions cd ON cd.id = vr.card_definition_id
      WHERE vr.reward_type = 'venue_card'`).all().forEach(r => { venueCards[r.venue_id] = r; });
  const badges = venues.map(v => {
    const row = winsByVenue[v.id];
    const w = row ? Number(row.wins) || 0 : 0;
    const vp = venueProgress(u.id, v.id);
    return {
      ...v, wins: w, tier: vp.progress, unlocked: vp.progress > 0,
      next: vp.progress < VENUE_TARGET ? VENUE_TARGET : null,
      progress: vp.progress, target: vp.target, earned: vp.earned, reward_card: venueCards[v.id] || null
    };
  });
  const lvl = Math.floor(b.points / 100) + 1;
  const intoLvl = b.points % 100;
  json(ctx.res, 200, {
    user: b, unique_id: uniqueId(u.id), days, played, won, winPct, streak, answers,
    level: { value: lvl, into: intoLvl, need: 100 },
    trophies: { value: won * 10 + b.points, need: (Math.floor((won * 10 + b.points) / 100) + 1) * 100 },
    badges
  });
});

/* ---------- الأماكن ---------- */
route('GET', '/api/venues', async (ctx) => {
  const u = requireUser(ctx);
  const pts = D.pointsOf(db, u.id);
  const rows = db.prepare('SELECT * FROM venues WHERE is_active = 1 ORDER BY sort_order').all();
  const venues = rows.map(v => {
    const vw = db.prepare('SELECT wins, earned_at FROM venue_wins WHERE venue_id = ? AND user_id = ?').get(v.id, u.id);
    const wins = vw ? vw.wins : 0;
    const rewards = db.prepare('SELECT * FROM venue_rewards WHERE venue_id = ? ORDER BY threshold').all(v.id);
    const claimed = db.prepare('SELECT threshold FROM reward_claims WHERE venue_id = ? AND user_id = ?').all(v.id, u.id).map(r => r.threshold);
    const nextReward = rewards.find(r => wins < r.threshold) || null;
    const stamp = rewards.every(r => claimed.includes(r.threshold));
    const unlocked = pts >= v.unlock_points;
    const vp = venueProgress(u.id, v.id);
    const cardReward = rewards.find(r => r.reward_type === 'venue_card' && r.card_definition_id)
      || rewards.find(r => r.card_definition_id) || null;
    const rewardCard = cardReward ? db.prepare('SELECT id, name, slug, rarity, power, emoji, category FROM card_definitions WHERE id = ?').get(cardReward.card_definition_id) : null;
    return {
      ...v, wins, unlocked, rewards, claimed, nextReward, stamp, points: pts,
      progress: vp.progress, target: vp.target, earned: vp.earned, reward_card: rewardCard,
      event_ends_at: eventEnd(v.event_weekday),
      players_online: playersOnline(v.unlock_points)
    };
  });
  const feat = featuredVenue(venues);
  const s = D.getSettings(db);
  const claims = db.prepare('SELECT box_key, claimed_at FROM reward_box_claims WHERE user_id = ?').all(u.id);
  const claimOf = k => (claims.find(c => c.box_key === k) || {}).claimed_at || null;
  const boxes = [
    boxState(u.id, 'daily', Number(s.box_daily_coins) || 0, claimOf('daily')),
    boxState(u.id, 'weekly', Number(s.box_weekly_coins) || 0, claimOf('weekly')),
    feat ? boxState(u.id, 'event', Number(s.box_event_coins) || 0, claimOf('event:' + feat.id), feat.event_ends_at) : null
  ].filter(Boolean).map(b => ({ ...b, venue_id: b.key === 'event' && feat ? feat.id : null }));
  json(ctx.res, 200, {
    venues, points: pts, coins: D.walletRow(db, u.id).coins_balance,
    rank: D.rankFor(db, pts, Array.from(D.pointsMap(db).values())),
    online: playersOnline(0), season_ends_at: seasonEnd(), boxes,
    featured_id: feat ? feat.id : null
  });
});

/* صندوق مكافأة بوقت حقيقي: يومي / أسبوعي / إيفنت المكان */
route('POST', '/api/venues/boxes/:key/claim', async (ctx) => {
  const u = requireUser(ctx);
  const key = String(ctx.params.key);
  if (!['daily', 'weekly', 'event'].includes(key)) throw new D.AppError('الصندوق مش موجود', 404);
  const s = D.getSettings(db);
  const rows = db.prepare('SELECT * FROM venues WHERE is_active = 1 ORDER BY sort_order').all();
  const pts = D.pointsOf(db, u.id);
  const feat = featuredVenue(rows.map(v => ({ ...v, unlocked: pts >= v.unlock_points })));
  const boxKey = key === 'event' ? 'event:' + (feat ? feat.id : 0) : key;
  const coins = Number(key === 'daily' ? s.box_daily_coins : key === 'weekly' ? s.box_weekly_coins : s.box_event_coins) || 0;
  const last = db.prepare('SELECT claimed_at FROM reward_box_claims WHERE user_id = ? AND box_key = ?').get(u.id, boxKey);
  const st = boxState(u.id, key, coins, last ? last.claimed_at : null, feat ? eventEnd(feat.event_weekday) : null);
  if (!st.claimable) throw new D.AppError('الصندوق ده لسه مقفول', 400, 'box_locked');
  db.prepare('INSERT INTO reward_box_claims(user_id, box_key, claimed_at) VALUES (?,?,?) ON CONFLICT(user_id, box_key) DO UPDATE SET claimed_at = excluded.claimed_at')
    .run(u.id, boxKey, new Date().toISOString());
  if (coins > 0) D.walletMove(db, u.id, coins, 'reward_box', 'box', null, `صندوق ${key === 'daily' ? 'يومي' : key === 'weekly' ? 'أسبوعي' : 'إيفنت'}`);
  json(ctx.res, 200, { ok: true, coins, balance: D.walletRow(db, u.id).coins_balance });
});

/* ---------- الطابور الأونلاين ---------- */
route('POST', '/api/matchmaking/join', async (ctx) => {
  const u = requireUser(ctx);
  const v = db.prepare('SELECT * FROM venues WHERE id = ?').get(Number(ctx.body.venue_id));
  if (!v) throw new D.AppError('اختار مكان الأول', 400);
  const pts = D.pointsOf(db, u.id);
  if (!venueUnlocked(pts, v)) throw new D.AppError(`المكان ده بيفتح لما توصل ${v.unlock_points} نقطة`, 403, 'locked_venue');
  const fee = Number(v.entry_fee) || 0;
  if (fee > 0 && D.walletRow(db, u.id).coins_balance < fee) throw new D.AppError(`محتاج ${fee} كوين عشان تدخل`, 400, 'insufficient_coins');
  const rival = db.prepare('SELECT * FROM match_queue WHERE venue_id = ? AND user_id != ? ORDER BY created_at LIMIT 1').get(v.id, u.id);
  if (rival) {
    db.prepare('DELETE FROM match_queue WHERE user_id IN (?,?)').run(rival.user_id, u.id);
    const room = String(crypto.randomInt(1000, 9999));
    const qCount = Math.max(3, Math.min(10, Number(ctx.body.question_count) || D.getSettings(db).match_default_questions || 5));
    const id = Number(db.prepare("INSERT INTO matches(mode, venue_id, status, question_count, turn_user_id, seed, room_code) VALUES ('online',?, 'waiting', ?, ?, ?, ?)")
      .run(v.id, qCount, rival.user_id, crypto.randomInt(1, 1e9), room).lastInsertRowid);
    db.prepare('INSERT INTO match_participants(match_id, user_id, side, entry_paid) VALUES (?,?,1,?)').run(id, rival.user_id, fee);
    db.prepare('INSERT INTO match_participants(match_id, user_id, side, entry_paid) VALUES (?,?,2,?)').run(id, u.id, fee);
    if (fee > 0) {
      D.walletMove(db, rival.user_id, -fee, 'venue_entry', 'venue', v.id, `ستيك ${v.name}`);
      D.walletMove(db, u.id, -fee, 'venue_entry', 'venue', v.id, `ستيك ${v.name}`);
    }
    const first = crypto.randomInt(0, 2) ? rival.user_id : u.id;
    db.prepare("UPDATE matches SET status = 'active', started_at = ?, turn_user_id = ? WHERE id = ?").run(sqlNow(), first, id);
    createRound(id, 0, first);
    return json(ctx.res, 200, { ok: true, matched: true, match: matchState(id, u.id) });
  }
  db.prepare('INSERT INTO match_queue(user_id, venue_id, created_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET venue_id = excluded.venue_id, created_at = excluded.created_at')
    .run(u.id, v.id, sqlNow());
  json(ctx.res, 200, { ok: true, matched: false, waiting: true, venue: { id: v.id, name: v.name, entry_fee: fee, prize: v.prize } });
});

route('GET', '/api/matchmaking/status', async (ctx) => {
  const u = requireUser(ctx);
  const q = db.prepare('SELECT * FROM match_queue WHERE user_id = ?').get(u.id);
  const m = db.prepare(`SELECT m.id FROM matches m JOIN match_participants p ON p.match_id = m.id
     WHERE p.user_id = ? AND m.status = 'active' AND m.mode = 'online' AND m.id > COALESCE(?, 0) ORDER BY m.id DESC LIMIT 1`).get(u.id, Number(ctx.query.since) || 0);
  if (m) { db.prepare('DELETE FROM match_queue WHERE user_id = ?').run(u.id); return json(ctx.res, 200, { matched: true, match_id: m.id }); }
  json(ctx.res, 200, { matched: false, waiting: !!q, since: q ? q.created_at : null, online: playersOnline(0) });
});

route('POST', '/api/matchmaking/cancel', async (ctx) => {
  const u = requireUser(ctx);
  db.prepare('DELETE FROM match_queue WHERE user_id = ?').run(u.id);
  json(ctx.res, 200, { ok: true });
});

/* ---------- الماتشات ---------- */
route('GET', '/api/matches/current', async (ctx) => {
  const u = requireUser(ctx);
  const row = db.prepare(`SELECT m.* FROM matches m JOIN match_participants p ON p.match_id = m.id
     WHERE p.user_id = ? AND m.status IN ('waiting','active') ORDER BY m.id DESC LIMIT 1`).get(u.id);
  if (!row) return json(ctx.res, 200, { match: null });
  json(ctx.res, 200, { match: matchState(row.id, u.id) });
});

route('GET', '/api/matches/history', async (ctx) => {
  const u = requireUser(ctx);
  const rows = db.prepare(`SELECT m.id, m.status, m.winner_id, m.ended_at, v.name AS venue,
     (SELECT points FROM match_participants WHERE match_id = m.id AND user_id = ?) AS my_points,
     (SELECT points FROM match_participants WHERE match_id = m.id AND user_id != ? LIMIT 1) AS opp_points
     FROM matches m JOIN venues v ON v.id = m.venue_id JOIN match_participants p ON p.match_id = m.id
     WHERE p.user_id = ? AND m.status = 'finished' ORDER BY m.id DESC LIMIT 30`).all(u.id, u.id, u.id);
  const wins = rows.filter(r => r.winner_id === u.id).length;
  json(ctx.res, 200, { matches: rows, wins, losses: rows.length - wins });
});

route('POST', '/api/matches', async (ctx) => {
  const u = requireUser(ctx);
  const v = db.prepare('SELECT * FROM venues WHERE id = ?').get(ctx.body.venue_id);
  if (!v) throw new D.AppError('اختار مكان الأول', 400);
  const pts = D.pointsOf(db, u.id);
  if (!venueUnlocked(pts, v)) throw new D.AppError(`المكان ده بيفتح لما توصل ${v.unlock_points} نقطة`, 403, 'locked_venue');
  const fee = Number(v.entry_fee) || 0;
  if (fee > 0 && D.walletRow(db, u.id).coins_balance < fee) throw new D.AppError(`ستيك اللاعب ${fee} كوين ورصيدك مش كفاية`, 400, 'insufficient_coins');
  // ماتش قديم مستني بيتلغي — نرجّع رسوم الدخول اللي اتدفعت فيه
  const stale = db.prepare("SELECT id FROM matches WHERE status = 'waiting' AND turn_user_id = ?").all(u.id);
  for (const sm of stale) refundEntry(sm.id);
  db.prepare("UPDATE matches SET status = 'cancelled' WHERE status = 'waiting' AND turn_user_id = ?").run(u.id);
  let room = '';
  for (let i = 0; i < 20; i++) {
    room = String(crypto.randomInt(1000, 9999));
    if (!db.prepare("SELECT id FROM matches WHERE room_code = ? AND status = 'waiting'").get(room)) break;
  }
  const qCount = Math.max(3, Math.min(10, Number(ctx.body.question_count) || D.getSettings(db).match_default_questions || 5));
  const id = Number(db.prepare("INSERT INTO matches(mode, venue_id, status, question_count, turn_user_id, seed, room_code) VALUES ('friend',?, 'waiting', ?, ?, ?, ?)")
    .run(v.id, qCount, u.id, crypto.randomInt(1, 1e9), room).lastInsertRowid);
  db.prepare('INSERT INTO match_participants(match_id, user_id, side, entry_paid) VALUES (?,?,1,?)').run(id, u.id, fee);
  if (fee > 0) D.walletMove(db, u.id, -fee, 'venue_entry', 'venue', v.id, `ستيك ${v.name}`);
  json(ctx.res, 200, { ok: true, match: matchState(id, u.id) });
});

route('POST', '/api/matches/join', async (ctx) => {
  const u = requireUser(ctx);
  const room = String(ctx.body.room_code || '').trim();
  const m = db.prepare("SELECT * FROM matches WHERE room_code = ? AND status = 'waiting' ORDER BY id DESC LIMIT 1").get(room);
  if (!m) throw new D.AppError('مفيش ماتش بالكود ده. اتأكد من الرقم.', 404, 'no_match');
  if (db.prepare('SELECT id FROM match_participants WHERE match_id = ? AND user_id = ?').get(m.id, u.id)) return json(ctx.res, 200, { ok: true, match: matchState(m.id, u.id) });
  const v = db.prepare('SELECT * FROM venues WHERE id = ?').get(m.venue_id);
  const pts = D.pointsOf(db, u.id);
  if (!venueUnlocked(pts, v)) throw new D.AppError(`المكان ده بيفتح لما توصل ${v.unlock_points} نقطة`, 403);
  const fee = Number(v.entry_fee) || 0;
  if (fee > 0 && D.walletRow(db, u.id).coins_balance < fee) throw new D.AppError(`ستيك اللاعب ${fee} كوين ورصيدك مش كفاية`, 400, 'insufficient_coins');
  db.prepare('INSERT INTO match_participants(match_id, user_id, side, entry_paid) VALUES (?,?,2,?)').run(m.id, u.id, fee);
  if (fee > 0) D.walletMove(db, u.id, -fee, 'venue_entry', 'venue', v.id, `ستيك ${v.name}`);
  const parts = db.prepare('SELECT user_id FROM match_participants WHERE match_id = ? ORDER BY side').all(m.id);
  const first = parts[crypto.randomInt(0, parts.length)].user_id;
  db.prepare("UPDATE matches SET status = 'active', started_at = ?, turn_user_id = ? WHERE id = ?").run(sqlNow(), first, m.id);
  createRound(m.id, 0, first);
  json(ctx.res, 200, { ok: true, match: matchState(m.id, u.id) });
});

route('GET', '/api/matches/:id', async (ctx) => {
  const u = requireUser(ctx);
  const m = db.prepare('SELECT * FROM matches WHERE id = ?').get(ctx.params.id);
  if (!m) throw new D.AppError('الماتش مش موجود', 404);
  if (!db.prepare('SELECT id FROM match_participants WHERE match_id = ? AND user_id = ?').get(m.id, u.id)) throw new D.AppError('الماتش ده مش بتاعك', 403);
  applyTimeout(m.id);
  json(ctx.res, 200, { match: matchState(m.id, u.id) });
});

/* شاشة استلام كارت المكافأة: بتتقفل بعد ما اللاعب يشوفها */
route('POST', '/api/matches/:id/rewards/seen', async (ctx) => {
  const u = requireUser(ctx);
  const m = db.prepare('SELECT * FROM matches WHERE id = ?').get(ctx.params.id);
  if (!m) throw new D.AppError('الماتش مش موجود', 404);
  if (!db.prepare('SELECT id FROM match_participants WHERE match_id = ? AND user_id = ?').get(m.id, u.id)) throw new D.AppError('الماتش ده مش بتاعك', 403);
  db.prepare("UPDATE match_rewards SET seen_at = ? WHERE match_id = ? AND user_id = ? AND seen_at IS NULL").run(sqlNow(), m.id, u.id);
  json(ctx.res, 200, { ok: true });
});

function applyTimeout(matchId) {
  const m = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  if (!m || m.status !== 'active') return;
  const round = db.prepare('SELECT * FROM match_rounds WHERE match_id = ? ORDER BY round_index DESC LIMIT 1').get(matchId);
  if (!round || round.answered_by != null) return;
  const s = D.getSettings(db);
  const elapsed = (Date.now() - new Date(round.started_at.replace(' ', 'T') + 'Z').getTime()) / 1000;
  if (elapsed < (s.match_question_seconds || 30)) return;
  db.prepare('UPDATE match_rounds SET answered_by = ?, answer_index = NULL, is_correct = 0, points = 0, answered_at = ? WHERE id = ?')
    .run(round.turn_user_id, sqlNow(), round.id);
  advanceAfterAnswer(matchId);
}

route('POST', '/api/matches/:id/answer', async (ctx) => {
  const u = requireUser(ctx);
  const m = db.prepare('SELECT * FROM matches WHERE id = ?').get(ctx.params.id);
  if (!m) throw new D.AppError('الماتش مش موجود', 404);
  if (m.status !== 'active') throw new D.AppError('الماتش خلص', 400, 'not_active');
  if (!db.prepare('SELECT id FROM match_participants WHERE match_id = ? AND user_id = ?').get(m.id, u.id)) throw new D.AppError('الماتش ده مش بتاعك', 403);
  const roundIndex = Number(ctx.body.round_index);
  const answerId = String(ctx.body.answer_id || '');
  const round = db.prepare('SELECT * FROM match_rounds WHERE match_id = ? AND round_index = ?').get(m.id, roundIndex);
  if (!round) throw new D.AppError('السؤال مش موجود', 400);
  if (round.answered_by != null) {
    if (round.answer_id && round.answer_id === answerId) return json(ctx.res, 200, { ok: true, match: matchState(m.id, u.id), duplicate: true });
    throw new D.AppError('السؤال ده اتجاوب خلاص', 409, 'already_answered');
  }
  if (round.turn_user_id !== u.id) throw new D.AppError('مش دورك', 409, 'not_your_turn');
  const s = D.getSettings(db);
  const elapsed = (Date.now() - new Date(round.started_at.replace(' ', 'T') + 'Z').getTime()) / 1000;
  const q = db.prepare('SELECT * FROM questions WHERE id = ?').get(round.question_id);
  const timedOut = elapsed >= (s.match_question_seconds || 30);
  const idx = Number(ctx.body.answer_index);
  const correct = !timedOut && idx === q.correct_index;
  const points = correct ? q.points : 0;
  try {
    db.prepare('UPDATE match_rounds SET answered_by = ?, answer_index = ?, is_correct = ?, points = ?, answer_id = ?, answered_at = ? WHERE id = ?')
      .run(u.id, timedOut ? null : idx, correct ? 1 : 0, points, answerId || null, sqlNow(), round.id);
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return json(ctx.res, 200, { ok: true, match: matchState(m.id, u.id), duplicate: true });
    throw e;
  }
  db.prepare('UPDATE match_participants SET points = points + ?, answered = answered + 1 WHERE match_id = ? AND user_id = ?').run(points, m.id, u.id);
  const adv = advanceAfterAnswer(m.id);
  json(ctx.res, 200, { ok: true, correct, points, timedOut, match: matchState(m.id, u.id), ...adv });
});

/* ---------- الإشعارات ---------- */
route('GET', '/api/notifications', async (ctx) => {
  const u = requireUser(ctx);
  const rows = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 40').all(u.id);
  json(ctx.res, 200, { notifications: rows });
});
route('POST', '/api/notifications/read', async (ctx) => {
  const u = requireUser(ctx);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(u.id);
  json(ctx.res, 200, { ok: true });
});

/* ================= لوحة الأدمن ================= */
route('GET', '/api/admin/overview', async (ctx) => {
  requireAdmin(ctx);
  const students = db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'student'").get().c;
  const activeStudents = db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'student' AND is_active = 1").get().c;
  const sessions = db.prepare('SELECT COUNT(*) c FROM class_sessions').get().c;
  const granted = db.prepare("SELECT COALESCE(SUM(coins),0) c FROM coin_codes WHERE status = 'used'").get().c;
  const usedCodes = db.prepare("SELECT COUNT(*) c FROM coin_codes WHERE status = 'used'").get().c;
  const activeCodes = db.prepare("SELECT COUNT(*) c FROM coin_codes WHERE status = 'active'").get().c;
  const pts = D.pointsMap(db);
  const top = db.prepare("SELECT id, full_name, avatar FROM users WHERE role = 'student'").all()
    .map(x => ({ ...x, points: Math.max(0, pts.get(x.id) || 0) })).sort((a, b) => b.points - a.points).slice(0, 5);
  const absentees = db.prepare("SELECT u.full_name, COUNT(*) c FROM attendance a JOIN users u ON u.id = a.student_id WHERE a.status = 'absent' GROUP BY a.student_id HAVING c >= 2 ORDER BY c DESC LIMIT 5").all();
  const openOrders = db.prepare("SELECT COUNT(*) c FROM market_orders WHERE status = 'open'").get().c;
  json(ctx.res, 200, { students, activeStudents, sessions, granted, usedCodes, activeCodes, top, absentees, openOrders });
});

route('GET', '/api/admin/students', async (ctx) => {
  requireAdmin(ctx);
  const pts = D.pointsMap(db);
  const rows = db.prepare(`SELECT u.id, u.full_name, u.email, u.avatar, u.is_active, u.birthdate, g.name AS group_name,
     (SELECT coins_balance FROM wallets WHERE user_id = u.id) AS coins,
     (SELECT COUNT(*) FROM card_instances WHERE owner_id = u.id) AS cards
     FROM users u LEFT JOIN groups g ON g.id = u.group_id WHERE u.role = 'student' ORDER BY u.id`).all();
  json(ctx.res, 200, { students: rows.map(r => ({ ...r, points: Math.max(0, pts.get(r.id) || 0) })) });
});

route('POST', '/api/admin/students', async (ctx) => {
  const admin = requireAdmin(ctx);
  const { name, email, password, group_id, birthdate } = ctx.body;
  if (!name || !email || !password) throw new D.AppError('الاسم والإيميل وكلمة السر مطلوبين', 400);
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(String(email).toLowerCase())) throw new D.AppError('الإيميل متسجل قبل كده', 400);
  const id = Number(db.prepare("INSERT INTO users(role, full_name, email, password_hash, birthdate, group_id, avatar) VALUES ('student',?,?,?,?,?,?)")
    .run(String(name), String(email).toLowerCase(), D.hashPassword(password), birthdate || null, group_id || null, '🙂').lastInsertRowid);
  db.prepare('INSERT INTO wallets(user_id) VALUES (?)').run(id);
  D.audit(db, admin.id, 'student.create', 'user', id, null, { name, email });
  json(ctx.res, 200, { ok: true, id });
});

route('POST', '/api/admin/students/:id/toggle', async (ctx) => {
  const admin = requireAdmin(ctx);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.params.id);
  if (!u) throw new D.AppError('الطالب مش موجود', 404);
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(u.is_active ? 0 : 1, u.id);
  D.audit(db, admin.id, 'student.toggle', 'user', u.id, { is_active: u.is_active }, { is_active: !u.is_active });
  json(ctx.res, 200, { ok: true, is_active: !u.is_active });
});

route('POST', '/api/admin/students/:id/reset-password', async (ctx) => {
  const admin = requireAdmin(ctx);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.params.id);
  if (!u) throw new D.AppError('الطالب مش موجود', 404);
  const pw = 'Ppl' + crypto.randomInt(1000, 9999) + '@';
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(D.hashPassword(pw), u.id);
  db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(u.id);
  D.audit(db, admin.id, 'student.reset_password', 'user', u.id, null, null);
  json(ctx.res, 200, { ok: true, password: pw, message: `كلمة السر الجديدة: ${pw}` });
});

route('GET', '/api/admin/sessions', async (ctx) => {
  requireAdmin(ctx);
  const rows = db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM attendance a WHERE a.session_id = s.id AND a.status = 'present') AS present,
     (SELECT COUNT(*) FROM attendance a WHERE a.session_id = s.id AND a.status = 'absent') AS absent
     FROM class_sessions s ORDER BY s.starts_at DESC`).all();
  const groups = db.prepare('SELECT * FROM groups').all();
  json(ctx.res, 200, { sessions: rows, groups });
});

route('POST', '/api/admin/sessions', async (ctx) => {
  const admin = requireAdmin(ctx);
  const { title, group_id, starts_at, summary } = ctx.body;
  if (!title || !starts_at) throw new D.AppError('اكتب عنوان الحصة ووقتها', 400);
  const maxNo = db.prepare('SELECT COALESCE(MAX(session_no),0) m FROM class_sessions').get().m;
  const id = Number(db.prepare('INSERT INTO class_sessions(group_id, title, session_no, starts_at, ends_at, summary) VALUES (?,?,?,?,?,?)')
    .run(group_id || 1, String(title), maxNo + 1, String(starts_at).replace('T', ' ').slice(0, 19), null, summary || null).lastInsertRowid);
  db.prepare('INSERT INTO assignments(session_id, type, title, body, opens_at, closes_at, max_points) VALUES (?,?,?,?,?,?,?)')
    .run(id, 'homework', `واجب الحصة ${maxNo + 1}: ${title}`, 'اكتب الحل هنا وسلّمه قبل القفل.', String(starts_at).replace('T', ' ').slice(0, 19), D.addDaysIso(7), 5);
  const made = attachSessionQuestions(id);
  D.audit(db, admin.id, 'session.create', 'class_session', id, null, { title, starts_at, questions: made });
  json(ctx.res, 200, { ok: true, id, questions: made });
});

route('GET', '/api/admin/sessions/:id/attendance', async (ctx) => {
  requireAdmin(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  const rows = db.prepare(`SELECT u.id, u.full_name, u.avatar, a.status FROM users u
     LEFT JOIN attendance a ON a.student_id = u.id AND a.session_id = ?
     WHERE u.role = 'student' AND u.group_id = ? ORDER BY u.full_name`).all(s.id, s.group_id);
  json(ctx.res, 200, { session: s, students: rows.map(r => ({ ...r, status: r.status || 'none' })) });
});

route('POST', '/api/admin/sessions/:id/attendance', async (ctx) => {
  const admin = requireAdmin(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  const studentId = Number(ctx.body.student_id);
  const status = ctx.body.status;
  if (!['present', 'absent'].includes(status)) throw new D.AppError('اختار حاضر أو غايب', 400);
  awardAttendance(db, s.id, studentId, status, admin.id);
  D.audit(db, admin.id, 'attendance.mark', 'attendance', s.id, null, { student_id: studentId, status });
  json(ctx.res, 200, { ok: true });
});

route('POST', '/api/admin/sessions/:id/finalize', async (ctx) => {
  const admin = requireAdmin(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  const s2 = D.getSettings(db);
  const rows = db.prepare(`SELECT student_id, SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END) AS score FROM point_events
     WHERE session_id = ? GROUP BY student_id ORDER BY score DESC LIMIT 5`).all(s.id);
  const lb = s2.leaderboard_points || [5, 3, 2, 1, 1];
  let awarded = 0;
  rows.forEach((r, i) => {
    if (D.addPoints(db, r.student_id, s.id, 'leaderboard.top', lb[i] || 1, `لوحة شرف الحصة ${s.session_no} — المركز ${i + 1}`, { uniqKey: `lb:${s.id}:${r.student_id}`, createdBy: admin.id })) awarded++;
  });
  db.prepare('UPDATE class_sessions SET attendance_final = 1, is_locked = 1 WHERE id = ?').run(s.id);
  D.audit(db, admin.id, 'session.finalize', 'class_session', s.id, null, { awarded });
  json(ctx.res, 200, { ok: true, awarded, message: `تم اعتماد الحصة، واتوزعت نقاط لوحة الشرف على ${awarded} طلاب` });
});

/* أسئلة الحصة: 3 عادي (سهل/متوسط) + 5 للدقيقة المحظوظة + 3 ضربات جزاء */
function attachSessionQuestions(sessionId) {
  const settings = D.getSettings(db);
  const bank = (diff) => db.prepare("SELECT * FROM questions WHERE (session_id IS NULL OR session_id = 0) AND difficulty = ? ORDER BY RANDOM() LIMIT 8").all(diff);
  const used = new Set();
  const clone = (q, mode) => {
    if (!q || used.has(q.id)) return null;
    used.add(q.id);
    const nid = Number(db.prepare('INSERT INTO questions(text, type, options, correct_index, difficulty, points, category, session_id, mode) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(q.text, q.type, q.options, q.correct_index, q.difficulty, q.points, q.category, sessionId, mode).lastInsertRowid);
    return nid;
  };
  const normals = [];
  const easy = bank('easy'), med = bank('medium'), hard = bank('hard');
  const nCount = Math.max(1, Number(settings.session_questions) || 3);
  for (let i = 0; i < nCount; i++) {
    const pick = clone(i === nCount - 1 ? (med[i] || easy[i]) : (easy[i] || med[i]), 'normal');
    if (pick) normals.push(pick);
  }
  for (let i = 0; i < 5; i++) clone(easy[i] || med[i], 'lucky');
  const pCount = Math.max(1, Number(settings.penalty_questions) || 3);
  const pool = [easy[0], med[0], hard[0], med[1], easy[1]];
  for (let i = 0; i < pCount; i++) clone(pool[i], 'penalty');
  return { normal: normals.length };
}

route('POST', '/api/admin/sessions/:id/secret-code', async (ctx) => {
  const admin = requireAdmin(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[crypto.randomInt(0, alphabet.length)];
  const hash = crypto.createHash('sha256').update(code).digest('hex');
  db.prepare('INSERT INTO session_secrets(session_id, code_hash, created_at, created_by) VALUES (?,?,?,?) ON CONFLICT(session_id) DO UPDATE SET code_hash = excluded.code_hash, created_at = excluded.created_at, created_by = excluded.created_by')
    .run(s.id, hash, sqlNow(), admin.id);
  D.audit(db, admin.id, 'session.secret', 'class_session', s.id, null, {});
  json(ctx.res, 200, { ok: true, code, message: 'الكود ظاهر مرة واحدة بس — اكتبه على السبورة' });
});

route('GET', '/api/admin/sessions/:id/grades', async (ctx) => {
  requireAdmin(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  const rows = db.prepare(`SELECT u.id, u.full_name, u.avatar,
      COALESCE((SELECT status FROM attendance a WHERE a.session_id = ? AND a.student_id = u.id), 'none') AS status,
      COALESCE((SELECT SUM(delta) FROM point_events p WHERE p.session_id = ? AND p.student_id = u.id), 0) AS points,
      COALESCE((SELECT SUM(delta) FROM point_events p WHERE p.session_id = ? AND p.student_id = u.id AND p.rule_code = 'session.normal'), 0) AS quiz,
      COALESCE((SELECT SUM(delta) FROM point_events p WHERE p.session_id = ? AND p.student_id = u.id AND p.rule_code = 'session.lucky'), 0) AS lucky,
      COALESCE((SELECT SUM(delta) FROM point_events p WHERE p.session_id = ? AND p.student_id = u.id AND p.rule_code = 'session.penalty'), 0) AS penalty,
      COALESCE((SELECT SUM(delta) FROM point_events p WHERE p.session_id = ? AND p.student_id = u.id AND p.rule_code = 'homework.submitted'), 0) AS homework
    FROM users u WHERE u.role = 'student' AND u.group_id = ? ORDER BY points DESC, u.full_name`)
    .all(s.id, s.id, s.id, s.id, s.id, s.id, s.group_id);
  json(ctx.res, 200, { session: s, grades: rows });
});

route('POST', '/api/admin/sessions/:id/certificates', async (ctx) => {
  const admin = requireAdmin(ctx);
  const s = db.prepare('SELECT * FROM class_sessions WHERE id = ?').get(ctx.params.id);
  if (!s) throw new D.AppError('الحصة مش موجودة', 404);
  const present = db.prepare("SELECT student_id FROM attendance WHERE session_id = ? AND status = 'present'").all(s.id);
  let issued = 0;
  for (const p of present) {
    const exists = db.prepare('SELECT id FROM certificates WHERE session_id = ? AND user_id = ?').get(s.id, p.student_id);
    if (exists) continue;
    const code = 'CERT-' + String(s.session_no).padStart(2, '0') + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    db.prepare('INSERT INTO certificates(session_id, user_id, code) VALUES (?,?,?)').run(s.id, p.student_id, code);
    D.notify(db, p.student_id, 'certificate', 'شهادة الحصة جاهزة 🎓', `شهادة الحصة ${s.session_no}: ${s.title}`, '#/session/' + s.id);
    issued++;
  }
  D.audit(db, admin.id, 'session.certificates', 'class_session', s.id, null, { issued });
  json(ctx.res, 200, { ok: true, issued });
});

route('GET', '/api/admin/questions', async (ctx) => {
  requireAdmin(ctx);
  const rows = db.prepare('SELECT * FROM questions ORDER BY id DESC LIMIT 200').all();
  json(ctx.res, 200, { questions: rows.map(q => ({ ...q, options: JSON.parse(q.options) })) });
});

route('POST', '/api/admin/questions', async (ctx) => {
  const admin = requireAdmin(ctx);
  const { text, options, correct_index, difficulty, category } = ctx.body;
  if (!text || !Array.isArray(options) || options.length < 2) throw new D.AppError('السؤال محتاج نص واختيارين على الأقل', 400);
  const ci = Number(correct_index) || 0;
  if (ci < 0 || ci >= options.length) throw new D.AppError('اختار الإجابة الصح', 400);
  const s = D.getSettings(db);
  const pts = difficulty === 'hard' ? s.question_hard : difficulty === 'medium' ? s.question_medium : s.question_easy;
  const id = Number(db.prepare('INSERT INTO questions(text, type, options, correct_index, difficulty, points, category) VALUES (?,?,?,?,?,?,?)')
    .run(String(text), 'mcq', JSON.stringify(options), ci, difficulty || 'easy', pts, category || 'بايثون').lastInsertRowid);
  D.audit(db, admin.id, 'question.create', 'question', id, null, { text });
  json(ctx.res, 200, { ok: true, id });
});

route('GET', '/api/admin/codes', async (ctx) => {
  requireAdmin(ctx);
  const rows = db.prepare(`SELECT c.id, c.code_prefix, c.coins, c.status, c.note, c.expires_at, c.created_at, c.used_at,
     u.full_name AS used_by_name FROM coin_codes c LEFT JOIN users u ON u.id = c.used_by ORDER BY c.id DESC LIMIT 200`).all();
  json(ctx.res, 200, { codes: rows });
});

function makeCodeString() {
  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let body = '';
  for (let i = 0; i < 8; i++) body += ALPHABET[crypto.randomInt(0, ALPHABET.length)];
  return `PPL-${body.slice(0, 4)}-${body.slice(4)}`;
}
function hashCode(code) { return crypto.createHash('sha256').update('ppl:' + code).digest('hex'); }

route('POST', '/api/admin/codes', async (ctx) => {
  const admin = requireAdmin(ctx);
  const coins = Math.round(Number(ctx.body.coins));
  const count = Math.min(50, Math.max(1, Number(ctx.body.count) || 1));
  const days = Math.max(1, Number(ctx.body.days) || 30);
  const note = String(ctx.body.note || '').slice(0, 120);
  if (!coins || coins <= 0) throw new D.AppError('اكتب قيمة الكود بالكوينز', 400);
  if (coins > 5000 && !ctx.body.confirm_big) throw new D.AppError('الكود أكتر من 5000 كوين. محتاج تأكيد إضافي.', 400, 'confirm_big');
  const batchId = 'b' + Date.now();
  const created = [];
  const stmt = db.prepare('INSERT INTO coin_codes(code_hash, code_prefix, coins, expires_at, status, note, created_by, batch_id) VALUES (?,?,?,?,?,?,?,?)');
  for (let i = 0; i < count; i++) {
    const code = makeCodeString();
    stmt.run(hashCode(code), code.slice(0, 8), coins, D.addDaysIso(days), 'active', note, admin.id, batchId);
    created.push(code);
  }
  D.audit(db, admin.id, 'codes.create', 'coin_code', null, null, { count, coins, days, note });
  json(ctx.res, 200, { ok: true, codes: created, note: 'الأكواد دي بتظهر مرة واحدة بس. انسخها وابعتها للطلاب.' });
});

route('POST', '/api/admin/codes/:id/revoke', async (ctx) => {
  const admin = requireAdmin(ctx);
  const c = db.prepare('SELECT * FROM coin_codes WHERE id = ?').get(ctx.params.id);
  if (!c) throw new D.AppError('الكود مش موجود', 404);
  if (c.status !== 'active') throw new D.AppError('الكود مش متاح عشان يتلغي', 400);
  db.prepare("UPDATE coin_codes SET status = 'revoked' WHERE id = ?").run(c.id);
  D.audit(db, admin.id, 'codes.revoke', 'coin_code', c.id, { status: c.status }, { status: 'revoked' });
  json(ctx.res, 200, { ok: true });
});

route('GET', '/api/admin/codes/export', async (ctx) => {
  requireAdmin(ctx);
  const rows = db.prepare(`SELECT c.code_prefix, c.coins, c.status, c.note, c.expires_at, c.created_at, u.full_name
     FROM coin_codes c LEFT JOIN users u ON u.id = c.used_by ORDER BY c.id DESC`).all();
  const lines = ['الكود,القيمة,الحالة,ملاحظة,ينتهي,اتعمل,استخدمه'];
  for (const r of rows) lines.push([r.code_prefix + '****', r.coins, r.status, (r.note || '').replace(/,/g, ' '), r.expires_at, r.created_at, r.full_name || ''].join(','));
  const body = '\uFEFF' + lines.join('\n');
  ctx.res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ppl-codes.csv"' });
  ctx.res.end(body);
});

route('GET', '/api/admin/settings', async (ctx) => {
  requireAdmin(ctx);
  json(ctx.res, 200, { settings: D.getSettings(db), defaults: D.DEFAULT_SETTINGS, tiers: db.prepare('SELECT * FROM rank_tiers ORDER BY sort_order').all() });
});

route('PUT', '/api/admin/settings', async (ctx) => {
  const admin = requireAdmin(ctx);
  const incoming = ctx.body.settings || ctx.body;
  const changed = {};
  for (const [k, v] of Object.entries(incoming)) {
    if (!(k in D.DEFAULT_SETTINGS)) continue;
    if (JSON.stringify(D.getSettings(db)[k]) === JSON.stringify(v)) continue;
    const before = D.setSetting(db, k, v);
    changed[k] = { before, after: v };
  }
  if (Object.keys(changed).length) D.audit(db, admin.id, 'settings.update', 'settings', null, null, changed);
  json(ctx.res, 200, { ok: true, changed: Object.keys(changed), settings: D.getSettings(db) });
});

route('GET', '/api/admin/orders', async (ctx) => {
  requireAdmin(ctx);
  const rows = db.prepare(`SELECT o.*, cd.name, u.full_name FROM market_orders o JOIN card_definitions cd ON cd.id = o.definition_id
     JOIN users u ON u.id = o.user_id WHERE o.status = 'open' ORDER BY o.id DESC LIMIT 200`).all();
  json(ctx.res, 200, { orders: rows });
});

route('POST', '/api/admin/orders/:id/cancel', async (ctx) => {
  const admin = requireAdmin(ctx);
  const o = db.prepare('SELECT * FROM market_orders WHERE id = ?').get(ctx.params.id);
  if (!o) throw new D.AppError('الأمر مش موجود', 404);
  if (o.status !== 'open') throw new D.AppError('الأمر خلص خلاص', 400);
  db.prepare("UPDATE market_orders SET status = 'cancelled' WHERE id = ?").run(o.id);
  if (o.side === 'buy') {
    D.walletMove(db, o.user_id, o.coins_held, 'buy_order_refund', 'market_order', o.id, 'الأدمن لغى الأمر');
    db.prepare('UPDATE wallets SET coins_held = MAX(0, coins_held - ?) WHERE user_id = ?').run(o.coins_held, o.user_id);
  } else if (o.card_instance_id) {
    db.prepare('UPDATE card_instances SET is_locked = 0 WHERE id = ?').run(o.card_instance_id);
  }
  D.audit(db, admin.id, 'order.cancel', 'market_order', o.id, null, null);
  json(ctx.res, 200, { ok: true });
});

route('POST', '/api/admin/grant-card', async (ctx) => {
  const admin = requireAdmin(ctx);
  const { user_id, definition_id, count } = ctx.body;
  const def = db.prepare('SELECT * FROM card_definitions WHERE id = ?').get(definition_id);
  if (!def) throw new D.AppError('الكارت مش موجود', 404);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(user_id);
  if (!u) throw new D.AppError('الطالب مش موجود', 404);
  const n = Math.min(10, Math.max(1, Number(count) || 1));
  for (let i = 0; i < n; i++) db.prepare('INSERT INTO card_instances(definition_id, owner_id, source) VALUES (?,?,?)').run(def.id, u.id, 'admin');
  D.notify(db, u.id, 'card', `المدرّس إداك كارت «${def.name}»`, 'شوفه في كروتك', '#cards');
  D.audit(db, admin.id, 'card.grant', 'user', u.id, null, { definition_id: def.id, count: n });
  json(ctx.res, 200, { ok: true, message: `اتوزع ${n} كارت على ${u.full_name}` });
});

route('GET', '/api/admin/cards', async (ctx) => {
  requireAdmin(ctx);
  const defs = db.prepare('SELECT * FROM card_definitions ORDER BY id').all();
  const market = db.prepare('SELECT * FROM card_market').all();
  json(ctx.res, 200, { definitions: defs, market });
});

route('POST', '/api/admin/points', async (ctx) => {
  const admin = requireAdmin(ctx);
  const studentId = Number(ctx.body.student_id);
  const delta = Math.round(Number(ctx.body.delta));
  const reason = String(ctx.body.reason || '').trim();
  if (!delta) throw new D.AppError('اكتب عدد النقاط (بالسالب لو خصم)', 400);
  if (reason.length < 3) throw new D.AppError('اكتب سبب التعديل (إجباري)', 400);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(studentId);
  if (!u) throw new D.AppError('الطالب مش موجود', 404);
  D.addPoints(db, studentId, null, 'admin.adjust', delta, reason, { createdBy: admin.id, uniqKey: `adj:${admin.id}:${Date.now()}` });
  D.audit(db, admin.id, 'points.adjust', 'user', studentId, null, { delta, reason });
  D.notify(db, studentId, 'points', 'المدرّس عدّل نقاطك', `${delta > 0 ? '+' : ''}${delta} — ${reason}`, '#points');
  json(ctx.res, 200, { ok: true, points: D.pointsOf(db, studentId) });
});

route('GET', '/api/admin/reports', async (ctx) => {
  requireAdmin(ctx);
  const coinsSum = db.prepare('SELECT COALESCE(SUM(coins_balance),0) c FROM wallets').get().c;
  const txSum = db.prepare('SELECT COALESCE(SUM(delta),0) c FROM wallet_transactions').get().c;
  const ptsRows = db.prepare('SELECT student_id, SUM(delta) p FROM point_events GROUP BY student_id').all();
  const ptsTotal = db.prepare('SELECT COALESCE(SUM(delta),0) c FROM point_events').get().c;
  const attendance = db.prepare(`SELECT s.title, s.session_no,
     SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) present, SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END) absent
     FROM class_sessions s LEFT JOIN attendance a ON a.session_id = s.id GROUP BY s.id ORDER BY s.session_no`).all();
  const topCards = db.prepare(`SELECT cd.name, COUNT(ms.id) c FROM market_sales ms JOIN card_definitions cd ON cd.id = ms.definition_id
     GROUP BY cd.id ORDER BY c DESC LIMIT 5`).all();
  const venueWins = db.prepare(`SELECT v.name, SUM(vw.wins) w FROM venue_wins vw JOIN venues v ON v.id = vw.venue_id GROUP BY v.id ORDER BY w DESC`).all();
  const codesByStatus = db.prepare('SELECT status, COUNT(*) c, COALESCE(SUM(coins),0) coins FROM coin_codes GROUP BY status').all();
  json(ctx.res, 200, {
    coins: { wallets: coinsSum, transactions: txSum, diff: coinsSum - txSum },
    points: { events: ptsTotal, students: ptsRows.length },
    attendance, topCards, venueWins, codesByStatus,
    salesCount: db.prepare('SELECT COUNT(*) c FROM market_sales').get().c
  });
});

route('GET', '/api/admin/audit', async (ctx) => {
  requireAdmin(ctx);
  const rows = db.prepare(`SELECT a.*, u.full_name FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.id DESC LIMIT 100`).all();
  json(ctx.res, 200, { audit: rows });
});

route('GET', '/api/admin/venues', async (ctx) => {
  requireAdmin(ctx);
  const venues = db.prepare('SELECT * FROM venues ORDER BY sort_order').all();
  const rewards = db.prepare('SELECT vr.*, cd.name AS card_name FROM venue_rewards vr LEFT JOIN card_definitions cd ON cd.id = vr.card_definition_id ORDER BY vr.venue_id, vr.threshold').all();
  json(ctx.res, 200, { venues, rewards });
});

route('PUT', '/api/admin/venues/:id', async (ctx) => {
  const admin = requireAdmin(ctx);
  const v = db.prepare('SELECT * FROM venues WHERE id = ?').get(ctx.params.id);
  if (!v) throw new D.AppError('المكان مش موجود', 404);
  const fields = ['name', 'description', 'table_color', 'felt_color', 'accent_color', 'unlock_points', 'difficulty', 'entry_fee', 'prize', 'event_weekday', 'venue_type'];
  const next = { ...v };
  for (const f of fields) if (ctx.body[f] !== undefined) next[f] = ctx.body[f];
  const fee = Math.max(0, Number(next.entry_fee) || 0);
  const prize = ctx.body.prize !== undefined ? Math.max(0, Number(next.prize) || 0) : fee * 2;
  db.prepare('UPDATE venues SET name = ?, description = ?, table_color = ?, felt_color = ?, accent_color = ?, unlock_points = ?, difficulty = ?, entry_fee = ?, prize = ?, event_weekday = ?, venue_type = ? WHERE id = ?')
    .run(next.name, next.description, next.table_color, next.felt_color, next.accent_color, Number(next.unlock_points) || 0, next.difficulty,
      fee, prize, Math.min(6, Math.max(0, Number(next.event_weekday) || 0)), next.venue_type === 'online' ? 'online' : 'friend', v.id);
  D.audit(db, admin.id, 'venue.update', 'venue', v.id, v, next);
  json(ctx.res, 200, { ok: true });
});

route('PUT', '/api/admin/venue-rewards/:id', async (ctx) => {
  const admin = requireAdmin(ctx);
  const r = db.prepare('SELECT * FROM venue_rewards WHERE id = ?').get(ctx.params.id);
  if (!r) throw new D.AppError('المكافأة مش موجودة', 404);
  const coins = ctx.body.coins !== undefined ? Number(ctx.body.coins) : r.coins;
  const threshold = ctx.body.threshold !== undefined ? Number(ctx.body.threshold) : r.threshold;
  db.prepare('UPDATE venue_rewards SET coins = ?, threshold = ? WHERE id = ?').run(coins, threshold, r.id);
  D.audit(db, admin.id, 'venue_reward.update', 'venue_reward', r.id, r, { coins, threshold });
  json(ctx.res, 200, { ok: true });
});

/* ================= الملفات الثابتة ================= */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.gif': 'image/gif', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
      });
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

/* ================= التشغيل ================= */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);
  try {
    const user = currentUser(req);
    const ctx = { req, res, params: {}, body: {}, user, query: url.searchParams };
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.rx.exec(url.pathname);
      if (!m) continue;
      r.keys.forEach((k, i) => { ctx.params[k] = decodeURIComponent(m[i + 1]); });
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) ctx.body = await readBody(req);
      await r.handler(ctx);
      return;
    }
    json(res, 404, { error: 'مش موجود', code: 'not_found' });
  } catch (e) {
    if (e instanceof D.AppError) return json(res, e.status, { error: e.message, code: e.code });
    console.error(e);
    json(res, 500, { error: 'مش قادرين نجيب بياناتك دلوقتي. جرّب تاني.', code: 'server_error' });
  }
});

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  }
  return out;
}

if (require.main === module) {
  const empty = db.prepare('SELECT COUNT(*) c FROM users').get().c === 0;
  if (empty) {
    console.log('الداتابيز فاضية — بجهّز البيانات التجريبية...');
    require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'seed.js'), '--force'], { stdio: 'inherit' });
    /* السيد بيحترم الكتالوج، وبنعيد تطبيقه برضه عشان الأسعار والعروض مضمونة بعد أي سيد */
    try { require('./lib/market-catalog').applyCatalog(db); } catch (e) { console.error('market-catalog:', e.message); }
  }
  server.listen(PORT, HOST, () => {
    console.log('\n  ⚽ دوري البايثون شغّال');
    console.log(`  على الجهاز ده:   http://localhost:${PORT}`);
    for (const ip of lanAddresses()) console.log(`  من الموبايل:     http://${ip}:${PORT}   (الموبايل لازم يكون على نفس الواي فاي)`);
    console.log('\n  دخول الأدمن:  admin@ppl.local / Admin@1234');
    console.log('  دخول طالب:    student@ppl.local / Student@1234\n');
  });
}

module.exports = { server, db };
