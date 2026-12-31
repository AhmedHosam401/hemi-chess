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
  await pg.evaluate(() => window.__hc.openProfile('sara', 'Sara', 'friends')); await pg.waitForSelector('.pf2 #pfList .gm', { timeout: 10000 }); await pg.waitForTimeout(500);

  const t = s => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, s);
  ok(await t('dialog#dlg h2') === 'بروفايل اللاعب', 'title «بروفايل اللاعب»');
  ok(await t('.pf2 .pfn b') === 'Sara', 'the name');
  const sub = await t('.pf2 .pfs'); ok(sub === '(1400) | صاحبك', 'the line under the name: ' + sub);
  const cells = await pg.$$eval('.pf2 .pfstat > div', ds => ds.map(d => d.innerText.replace(/\s+/g, ' ').trim()));
  ok(cells.join('|') === '12 مباراة|7 فوز|5 خسارة', 'games / wins / losses: ' + cells.join('|'));
  ok(await pg.$$eval('#sgPfg button', bs => bs.map(b => b.textContent.trim()).join('|')) === 'الكل|مبارياتنا', 'the two tabs «الكل | مبارياتنا»');
  ok(await pg.evaluate(() => document.querySelector('#sgPfg button.on').textContent.trim()) === 'الكل', 'starts on «الكل»');

  const R = '.pf2 #pfList .gm';
  const texts = () => pg.$$eval(R, rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  /* rating cards: four of them, the blitz one with today's number, the change over its rated games and a line */
  await pg.waitForFunction(() => document.querySelector('.pfrc.blitz .pfsp.up'), null, { timeout: 8000 });
  ok(await pg.$$eval('.pfrc', c => c.length) === 4, 'four rating cards');
  const bz = await t('.pfrc.blitz'); ok(/^Blitz 12 مباراة 1400\??\s▲ 20$/.test(bz), 'blitz card: ' + bz);
  ok(/لسه ماتلعبش/.test(await t('.pfrc.rapid')) && !!await pg.$('.pfrc.rapid .pfsp.flat'), 'an unplayed category has a flat dashed line');
  await pg.click('#sgPfb button[data-k=f]'); await pg.waitForTimeout(300);
  ok(await pg.$$eval('.pfrc.none', c => c.length) === 4, 'the 8×8 switch shows the other ratings');
  await pg.click('#sgPfb button[data-k=h]'); await pg.waitForTimeout(300);

  /* all: Sara's games, the last 5 of 12, the same rows as the home list */
  let rows = await texts();
  ok(rows.length === 5, '5 rows (' + rows.length + ')');
  ok(/Bob/.test(rows[0]) && /4×8/.test(rows[0]) && /8×8/.test(rows[1]), 'rows: ' + rows.slice(0, 2).join(' / '));
  ok((await t('.pf2 .pffoot')) === 'آخر 5 من 12 مباراة', 'footer: ' + await t('.pf2 .pffoot'));
  ok(!await pg.$('.pf2 #pfList [data-g=del]') && !await pg.$('.pf2 #pfList [data-g=save]'), 'no delete or save on a profile');

  /* ours: my games against Sara, seen from my side, last 5 of 7 */
  await pg.click('#sgPfg button[data-k=us]'); await pg.waitForFunction(() => /بينكم/.test((document.querySelector('.pf2 .pffoot') || {}).textContent || ''), null, { timeout: 8000 });
  rows = await texts();
  ok(rows.length === 5 && rows.every(r => /Sara/.test(r)), 'ours: ' + rows.join(' / '));
  ok((await t('.pf2 .pffoot')) === 'آخر 5 من 7 مباراة بينكم', 'footer: ' + await t('.pf2 .pffoot'));
  const res = await pg.$$eval(R + ' .rsq', e => e.map(x => x.className.replace('rsq ', '')).join(','));
  ok(res === 'win,loss,win,draw,win', 'results: ' + res);
  await pg.evaluate(() => { document.querySelectorAll('dialog *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; }); });
  await pg.waitForTimeout(200); await pg.screenshot({ path: '/home/claude/work/shots12/profile-top-' + THEME + '.png' });
  await pg.click('.pf2 [data-pf=more]'); await pg.waitForTimeout(500);
  ok(await pg.$$eval(R, r => r.length) === 7 && /آخر 7 من 7/.test(await t('.pf2 .pffoot')), 'show more lists all 7');
  await pg.screenshot({ path: '/home/claude/work/shots12/profile-' + THEME + '.png' });

  /* a row opens the game */
  await pg.click(R + '[data-i="0"] .gnm'); await pg.waitForFunction(() => window.__hc.S() && window.__hc.S().rec, null, { timeout: 10000 });
  ok(await pg.evaluate(() => window.__hc.S().rec.moves.join(' ') === 'e2e3 e7e6'), 'the row opens the review of that game');

  /* my own profile: no «مبارياتنا», first person */
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.openProfile, null, { timeout: 15000 });
  await pg.evaluate(() => window.__hc.openProfile('alice', 'Alice', '')); await pg.waitForSelector(R, { timeout: 10000 }); await pg.waitForSelector('#pfFr .fcard', { timeout: 10000 });
  ok(await t('dialog#dlg h2') === 'بروفايلي' && !await pg.$('#sgPfg'), 'my profile: own title and no «مبارياتنا»');
  ok((await texts()).every(r => /Sara|Bob/.test(r)), 'my games list the opponents');
  ok(/Sara/.test(await t('#pfFr .fcard')) && !!await pg.$('[data-pf=edit]'), 'my friends and the edit button');
  await pg.evaluate(() => { document.querySelectorAll('dialog *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; }); });
  await pg.screenshot({ path: '/home/claude/work/shots12/profile-mine-' + THEME + '.png' });
  await pg.evaluate(() => document.querySelector('#pfMore').scrollIntoView({ block: 'end' })); await pg.waitForTimeout(250);
  await pg.screenshot({ path: '/home/claude/work/shots12/profile-low-' + THEME + '.png' });
  ok(await t('.pf2 .pfs') === 'أنت' || await t('.pf2 .pfs') === null, 'the line says «أنت»: ' + await t('.pf2 .pfs'));

  /* the folded full stats still work */
  ok(await pg.evaluate(() => !document.querySelector('#pfMore').open), 'full stats are folded');
  await pg.click('#pfMore summary'); await pg.waitForTimeout(600);
  ok(await pg.evaluate(() => document.querySelector('#stBody').textContent.trim().length > 20), 'the full stats show when opened');
  await br.close(); db.close && db.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
