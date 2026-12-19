/* 19 Dec: the player profile card: avatar, name, (rating) | relation, games / wins / losses, «الكل | مبارياتنا», the last 5 games with a result pill and the rating change, the folded full stats */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9157), THEME = process.env.THEME || 'light';
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const now = Date.now(), DAY = 864e5;
  const ent = (i, o) => Object.assign({ ts: now - i * DAY, k: 'on', w: 'Alice', b: 'Sara', r: '1-0', why: 'resign', mv: 'e2e3 e7e6', c: 1 }, o);
  const arc = {}, sara = {}, ali = {};
  /* Sara's own games (7 wins, 5 losses = 12) and Alice's games against Sara */
  for (let i = 0; i < 12; i++) sara['S' + (2222 + i)] = ent(i + 1, { w: 'Sara', b: 'Bob', c: 1, r: i < 7 ? '1-0' : '0-1', o: 'bob', d: i < 7 ? 8 : -6, tc: { base: 180, inc: 2 }, bd: i % 2 ? 'f' : undefined });
  const us = [['1-0', 1, 8, undefined, { base: 180, inc: 2 }], ['0-1', 1, -6, 'f', { base: 600, inc: 5 }], ['1-0', 1, 12, undefined, { base: 60, inc: 0 }], ['1/2-1/2', 1, 0, 'f', { base: 180, inc: 2 }], ['1-0', 1, 5, undefined, { base: 1800, inc: 0 }], ['0-1', -1, 3, undefined, { base: 180, inc: 0 }], ['1-0', 1, 4, undefined, { base: 180, inc: 0 }]];
  us.forEach((x, i) => { ali['A' + (3333 + i)] = ent(i + 1, { w: 'Alice', b: 'Sara', r: x[0], c: x[1], d: x[2], bd: x[3], tc: x[4], o: 'sara' }); });
  ali['A9999'] = ent(20, { o: 'bob', w: 'Alice', b: 'Bob', d: 7, tc: { base: 180, inc: 2 } });
  const rk = (r, g) => ({ n: 'Sara', r, g, w: 7, d: 0, l: 5, p: r });
  const db = await mock.create(MP, { halfchess: { users: { sara: { name: 'Sara', created: now - 90 * DAY, stats: { w: 7, d: 0, l: 5 } }, alice: { name: 'Alice', created: now - 9 * DAY, stats: { w: 3, d: 1, l: 2 } } }, rank: { blitz: { sara: rk(1400, 12) } }, rankf: {}, archive: { sara, alice: ali }, friends: { alice: { sara: { n: 'Sara', ts: now } } } } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
  await ctx.addInitScript(([mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', created: Date.now() - 9 * 864e5 })); }, [MP, THEME]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.openProfile, null, { timeout: 15000 });
  await pg.evaluate(() => window.__hc.openProfile('sara', 'Sara', 'friends')); await pg.waitForSelector('.pf2 .pfr', { timeout: 10000 }); await pg.waitForTimeout(500);

  const t = s => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, s);
  ok(await t('dialog#dlg h2') === 'بروفايل اللاعب', 'title «بروفايل اللاعب»');
  ok(await t('.pf2 .pfn b') === 'Sara', 'the name');
  const sub = await t('.pf2 .pfs'); ok(sub === '(1400) | صاحبك', 'the line under the name: ' + sub);
  const cells = await pg.$$eval('.pf2 .pfstat > div', ds => ds.map(d => d.innerText.replace(/\s+/g, ' ').trim()));
  ok(cells.join('|') === '12 مباراة|7 فوز|5 خسارة', 'games / wins / losses: ' + cells.join('|'));
  ok(await pg.$$eval('#sgPfg button', bs => bs.map(b => b.textContent.trim()).join('|')) === 'الكل|مبارياتنا', 'the two tabs «الكل | مبارياتنا»');
  ok(await pg.evaluate(() => document.querySelector('#sgPfg button.on').textContent.trim()) === 'الكل', 'starts on «الكل»');

  /* all: Sara's games, the last 5 of 12, third person */
  let rows = await pg.$$eval('.pf2 .pfr', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  ok(rows.length === 5, '5 rows (' + rows.length + ')');
  ok(/^فاز 4×8 \| Blitz \| 3\+2 /.test(rows[0]) && /\+8$/.test(rows[0]), 'row 1: ' + rows[0]);
  ok(/8×8 \| Blitz \| 3\+2/.test(rows[1]), 'row 2 is on the 8×8 board: ' + rows[1]);
  ok((await t('.pf2 .pffoot')) === 'آخر 5 من 12 مباراة', 'footer: ' + await t('.pf2 .pffoot'));

  /* ours: my games against Sara, first person, last 5 of 7 */
  await pg.click('#sgPfg button[data-k=us]'); await pg.waitForFunction(() => /بينكم/.test((document.querySelector('.pf2 .pffoot') || {}).textContent || ''), null, { timeout: 8000 });
  rows = await pg.$$eval('.pf2 .pfr', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  ok(rows.length === 5 && /^فزت 4×8 \| Blitz \| 3\+2 .*\+8$/.test(rows[0]) && /^خسرت 8×8 \| Rapid \| 10\+5 .*-6$/.test(rows[1]) && /^فزت 4×8 \| Bullet \| 1\+0 .*\+12$/.test(rows[2]) && /^تعادل 8×8 \| Blitz \| 3\+2 .*0$/.test(rows[3]) && /^فزت 4×8 \| Rapid \| 30\+0 .*\+5$/.test(rows[4]), 'rows like the picture: ' + rows.join(' / '));
  ok((await t('.pf2 .pffoot')) === 'آخر 5 من 7 مباراة بينكم', 'footer: ' + await t('.pf2 .pffoot'));
  ok(await pg.evaluate(() => !document.querySelector('.pf2 .pfr[data-i="5"]')), 'a game against somebody else is not listed');
  const pill = await pg.evaluate(() => [...document.querySelectorAll('.pf2 .pfpill')].map(e => e.className.replace('pfpill ', '')).join(','));
  ok(pill === 'wn,ls,wn,dr,wn', 'pills: ' + pill);
  const col = await pg.evaluate(() => [...document.querySelectorAll('.pf2 .pfd')].map(e => getComputedStyle(e).color).join('|'));
  ok(new Set(col.split('|')).size === 3, 'rating changes in 3 colours: ' + col);
  await pg.evaluate(() => { const d = document.querySelector('dialog'); d.scrollTop = 0; const b = d.querySelector('.dbody'); if (b) b.scrollTop = 0; document.querySelectorAll('dialog *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; }); });
  await pg.waitForTimeout(200); await pg.screenshot({ path: '/home/claude/work/shots12/profile-top-' + THEME + '.png' });
  await pg.click('.pf2 [data-pf=more]'); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => document.querySelectorAll('.pf2 .pfr').length) === 7 && /آخر 7 من 7/.test(await t('.pf2 .pffoot')), 'show more lists all 7');
  await pg.screenshot({ path: '/home/claude/work/shots12/profile-' + THEME + '.png' });

  /* a row opens the game */
  await pg.click('.pf2 .pfr[data-i="0"]'); await pg.waitForFunction(() => window.__hc.S() && window.__hc.S().rec, null, { timeout: 10000 });
  ok(await pg.evaluate(() => window.__hc.S().rec.moves.join(' ') === 'e2e3 e7e6'), 'the row opens the review of that game');

  /* my own profile: no «مبارياتنا», first person */
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.openProfile, null, { timeout: 15000 });
  await pg.evaluate(() => window.__hc.openProfile('alice', 'Alice', '')); await pg.waitForSelector('.pf2 .pfr', { timeout: 10000 });
  ok(await t('dialog#dlg h2') === 'بروفايلي' && !await pg.$('#sgPfg'), 'my profile: own title and no «مبارياتنا»');
  ok(/^فزت /.test((await pg.$$eval('.pf2 .pfr', rs => rs.map(r => r.innerText.replace(/\s+/g,' ').trim())))[0]), 'first person');
  ok(await t('.pf2 .pfs') === 'أنت' || await t('.pf2 .pfs') === null, 'the line says «أنت»: ' + await t('.pf2 .pfs'));

  /* the folded full stats still work */
  ok(await pg.evaluate(() => !document.querySelector('#pfMore').open), 'full stats are folded');
  await pg.click('#pfMore summary'); await pg.waitForTimeout(600);
  ok(await pg.evaluate(() => document.querySelector('#stBody').textContent.trim().length > 20), 'the full stats show when opened');
  await br.close(); db.close && db.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
