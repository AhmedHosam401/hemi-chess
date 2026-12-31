/* 20 Dec: head to head points beside the names (profile card test setup reused). was: the player profile card: avatar, name, (rating) | relation, games / wins / losses, «الكل | مبارياتنا», the last 5 games with a result pill and the rating change, the folded full stats */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9159), THEME = process.env.THEME || 'light';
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

  /* expected points from the seeded games Alice played against Sara */
  let me = 0, opp = 0;
  Object.values(ali).filter(e => e.o === 'sara').forEach(e => { if (e.r === '1/2-1/2') { me += .5; opp += .5; } else if ((e.r === '1-0') === (e.c === 1)) me++; else opp++; });
  await pg.click('#sgPfg button[data-v="us"], #sgPfg button:nth-of-type(2)'); await pg.waitForTimeout(500);
  await pg.click('.pf2 #pfList .gm[data-i="0"] .gnm'); await pg.waitForFunction(() => window.__hc.S() && window.__hc.S().rec, null, { timeout: 10000 });
  await pg.waitForTimeout(400);
  const rec = await pg.evaluate(() => { const r = window.__hc.S().rec; return { me: r.me, opk: r.opk, acct: r.acct, mode: r.mode }; });
  ok(rec.opk === 'sara' && rec.acct === 'alice' && rec.mode === 'online', 'the review has the opponent key: ' + JSON.stringify(rec));
  if (await pg.$('[data-act=rvana]')) { await pg.click('[data-act=rvana]'); await pg.waitForTimeout(500); }
  await pg.waitForSelector('.pbar .h2h', { timeout: 8000 }).catch(() => { });
  const pills = await pg.$$eval('.pbar', bs => bs.map(b => { const h = b.querySelector('.h2h'); return { id: b.id, t: h ? h.textContent.trim() : null, lead: h ? h.classList.contains('lead') : null, ar: h ? h.getAttribute('title') : null }; }));
  console.log(JSON.stringify(pills), 'expected me', me, 'opp', opp);
  const top = pills.find(p => p.id === 'pbTop'), bot = pills.find(p => p.id === 'pbBot');
  ok(top && bot && top.t && bot.t, 'both names have a points pill');
  const mine = rec.me === 1 ? bot : top, theirs = rec.me === 1 ? top : bot;   /* my colour sits at the bottom unless flipped */
  const pair = [top.t, bot.t].sort().join('/'), want = [me.toFixed(1), opp.toFixed(1)].sort().join('/');
  ok(pair === want, 'the points are ' + pair + ' (expected ' + want + ')');
  ok(top.lead !== bot.lead || me === opp, 'only the one ahead is green');
  ok(+(me > opp ? [top, bot].find(p => p.lead).t : 0) === (me > opp ? me : 0) || me <= opp, 'the green one has the higher points');
  await pg.screenshot({ path: '/home/claude/work/shots12/h2h-' + THEME + '.png' });
  await br.close(); await db.close && db.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
