/* Duo (8x8): same rule as the main game - the end marks belong to the game's last position; a side line shows them only where it really ends the game */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const now = Date.now();
  const room = { v: 1, bd: 'f', created: now - 200000, n: 4, k: 1, tm: 'rand', tc: { base: 600, inc: 0 }, go: now - 150000, mv: 'f2f3 e7e5 g2g4 d8h4', res: { r: '0-1', why: 'checkmate' },
    p: { 0: { id: 'u:tester', name: 'Tester', k: 'tester', r: 1200, t: 1 }, 1: { id: 'bot:1', name: 'Bot', r: 1200, t: 2, lv: 1 }, 2: { id: 'bot:2', name: 'Bot', r: 1200, t: 1, lv: 1 }, 3: { id: 'bot:3', name: 'Bot', r: 1200, t: 2, lv: 1 } } };
  const db = await mock.create(9099, { halfchess: { duo: { TEST1: room }, rooms: {} } });
  // where does the game keep Duo rooms?  find the path the page asks for and seed it
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9099'; try { localStorage.setItem('hc_acct', JSON.stringify({ key: 'tester', name: 'Tester' })); } catch (e) { } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  const seen = []; pg.on('request', r => { if (r.url().indexOf(':9099') >= 0) seen.push(r.method() + ' ' + r.url().replace('http://localhost:9099', '')); });
  await pg.goto(URL + '#d=TEST1');
  await pg.waitForTimeout(2500);
  console.log('requests:', seen.slice(0, 6).join(' | '));
  const marks = () => pg.evaluate(() => [...document.querySelectorAll('#duo .badge.mk')].filter(e => !e.hidden && e.getClientRects().length && e.querySelector('.kdn')).length);
  const settle = () => pg.waitForTimeout(1700);
  ok(await pg.evaluate(() => { const D = window.__hc.duo(); return !!D && D.over && D.game.moves.length === 4; }), 'Duo: the finished game opened');
  await pg.click('[data-d=drev]');
  await pg.waitForFunction(() => { const D = window.__hc.duo(); return D && D.rvState === 'done'; }, null, { timeout: 90000 }).catch(() => console.log('review did not finish'));
  await pg.waitForTimeout(500);
  await pg.click('#dReview [data-d=drvana]'); await pg.waitForTimeout(500);
  const go = n => pg.evaluate(n => { const D = window.__hc.duo(); document.querySelector('[aria-label=first]').click(); for (let i = 0; i < n; i++) document.querySelector('[aria-label=next]').click(); return D.viewPly; }, n);
  await go(4); await settle();
  ok(await marks() === 1, 'Duo: the checkmate king badge shows at the game\'s last position: ' + await marks());
  await go(3); await settle();
  ok(await marks() === 0, 'Duo: no end marks one move before the end');
  await go(2); await settle();
  await pg.evaluate(() => { const D = window.__hc.duo(); window.__hc.duoFns.duoTry(D, 'g2g3'); });
  await settle(); ok(await pg.evaluate(() => !!window.__hc.duo().vr), 'Duo: now on a side line');
  ok(await marks() === 0, 'Duo: side line, first tried move -> no end marks: ' + await marks());
  await pg.evaluate(() => { const D = window.__hc.duo(); window.__hc.duoFns.duoTry(D, 'a7a6'); });
  await settle(); ok(await marks() === 0, 'Duo: side line, second tried move -> no end marks: ' + await marks());
  // back to the game, then a side line that really ends in mate (g4, Qh4#)
  await pg.evaluate(() => { const D = window.__hc.duo(); const b = document.querySelector('[data-d=varback]'); if (b) b.click(); });
  await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => !window.__hc.duo().vr), 'Duo: back from the side line');
  await go(2); await settle();
  await pg.evaluate(() => { const D = window.__hc.duo(); window.__hc.duoFns.duoTry(D, 'g2g4'); });
  await settle(); ok(await marks() === 0, 'Duo: side line before the mate -> no end marks: ' + await marks());
  await pg.evaluate(() => { const D = window.__hc.duo(); window.__hc.duoFns.duoTry(D, 'd8h4'); });
  await settle();
  ok(await pg.evaluate(() => !!window.__hc.duo().game.result), 'Duo: the side line delivered a real checkmate');
  ok(await marks() === 1, 'Duo: the mate badge appears where the side line gives the mate: ' + await marks());
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await br.close(); db.close();
  console.log(fails ? ('FAILED ' + fails) : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
