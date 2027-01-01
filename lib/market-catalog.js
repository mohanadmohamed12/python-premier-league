'use strict';
/**
 * كتالوج كروت الماركت الحقيقي — مكان واحد للصور والأسماء والأسعار.
 * الأسعار على السلّم: 500 → 500,000، والنجمتين في القمة.
 * تغيير أي اسم أو سعر أو صورة يحصل هنا بس.
 */
const CATALOG = [
  { slug: 'mk-gold',    name: 'كارت ذهبي',   price: 500,     file: 'mkt-01-2648a55b.png', rarity: 'common',    power: 55, note: 'ذهبي/أسود صغير' },
  { slug: 'mk-red',     name: 'كارت أحمر',    price: 1500,    file: 'mkt-02-88dcb2d0.png', rarity: 'common',    power: 62, note: 'أحمر ببرق' },
  { slug: 'mk-purple',  name: 'كارت بنفسجي',  price: 4000,    file: 'mkt-03-5a80bc33.png', rarity: 'rare',      power: 70, note: 'بنفسجي/أزرق باستاد' },
  { slug: 'mk-turq',    name: 'كارت تركواز',  price: 10000,   file: 'mkt-04-a09eda3d.png', rarity: 'rare',      power: 76, note: 'تركواز أرابيسك' },
  { slug: 'mk-green',   name: 'كارت أخضر',    price: 25000,   file: 'mkt-05-43005e37.png', rarity: 'epic',      power: 82, note: 'أخضر/ذهبي كرنفال' },
  { slug: 'mk-silver',  name: 'كارت فضي',     price: 60000,   file: 'mkt-06-9b97e39b.png', rarity: 'epic',      power: 88, note: 'فضي/أسود شيلد' },
  { slug: 'mk-star',    name: 'نجمة ذهبية',   price: 150000,  file: 'mkt-07-a71f3620.png', rarity: 'legendary', power: 94, note: 'نجمة بحواف ذهبية وهولو' },
  { slug: 'mk-diamond', name: 'نجمة الألماس', price: 500000,  file: 'mkt-08-a9777294.png', rarity: 'legendary', power: 99, note: 'نجمة ذهبية بكريستالات — الأغلى' }
];

function applyCatalog(db) {
  const cols = db.prepare('PRAGMA table_info(card_definitions)').all();
  if (!cols.some(c => c.name === 'image')) db.exec('ALTER TABLE card_definitions ADD COLUMN image TEXT');

  const slugs = CATALOG.map(c => c.slug);
  const inList = slugs.map(() => '?').join(',');
  // 1) الكروت المولّدة القابلة للتداول اللي مش في الكتالوج تتشال هي وإعلاناتها
  const old = db.prepare(`SELECT id FROM card_definitions WHERE is_tradeable = 1 AND slug NOT IN (${inList})`).all(...slugs);
  for (const o of old) {
    db.prepare('DELETE FROM market_orders WHERE definition_id = ?').run(o.id);
    db.prepare('DELETE FROM card_instances WHERE definition_id = ?').run(o.id);
    db.prepare('DELETE FROM card_market WHERE definition_id = ?').run(o.id);
    db.prepare('DELETE FROM price_history WHERE definition_id = ?').run(o.id);
    db.prepare('DELETE FROM watchlist WHERE definition_id = ?').run(o.id);
    db.prepare('DELETE FROM market_sales WHERE definition_id = ?').run(o.id);
    db.prepare('DELETE FROM card_definitions WHERE id = ?').run(o.id);
  }
  // 2) الكتالوج نفسه (idempotent)
  const findDef = db.prepare('SELECT * FROM card_definitions WHERE slug = ?');
  const insDef = db.prepare(`INSERT INTO card_definitions(name, slug, category, rarity, power, description, emoji, color1, color2, is_tradeable, quick_sell, tier, image)
    VALUES (?,?,?,?,?,?,?,?,?,1,?,?,?)`);
  const upDef = db.prepare('UPDATE card_definitions SET name=?, category=?, rarity=?, power=?, description=?, image=? WHERE id=?');
  const upMkt = db.prepare(`INSERT INTO card_market(definition_id, base_price, market_price, min_price, max_price)
    VALUES (?,?,?,?,?) ON CONFLICT(definition_id) DO UPDATE SET base_price=excluded.base_price, market_price=excluded.market_price,
    min_price=excluded.min_price, max_price=excluded.max_price`);
  const students = db.prepare("SELECT id FROM users WHERE role = 'student' AND is_active = 1 ORDER BY id").all();
  for (let i = 0; i < CATALOG.length; i++) {
    const c = CATALOG[i];
    const img = '/img/art/market-cards/' + c.file;
    let def = findDef.get(c.slug);
    if (!def) {
      const id = Number(insDef.run(c.name, c.slug, 'لاعب', c.rarity, c.power, c.note, '🃏', '#C9992F', '#1B1206', Math.round(c.price * 0.6), c.rarity === 'legendary' ? 'gold' : null, img).lastInsertRowid);
      def = findDef.get(c.slug);
    } else {
      upDef.run(c.name, 'لاعب', c.rarity, c.power, c.note, img, def.id);
    }
    upMkt.run(def.id, c.price, c.price, Math.round(c.price * 0.5), Math.round(c.price * 2));
    // 3) عرض بيع حقيقي بكارت حقيقي لو مفيش عرض مفتوح
    const open = db.prepare("SELECT id FROM market_orders WHERE definition_id = ? AND side = 'sell' AND status = 'open'").get(def.id);
    if (!open && students.length) {
      const seller = students[i % students.length].id;
      const instId = Number(db.prepare("INSERT INTO card_instances(definition_id, owner_id, source, is_locked) VALUES (?,?,'catalog',1)").run(def.id, seller).lastInsertRowid);
      const exp = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
      db.prepare("INSERT INTO market_orders(definition_id, side, user_id, price, card_instance_id, status, expires_at) VALUES (?, 'sell', ?, ?, ?, 'open', ?)")
        .run(def.id, seller, c.price, instId, exp);
    }
  }
  return CATALOG.length;
}

module.exports = { CATALOG, applyCatalog };
