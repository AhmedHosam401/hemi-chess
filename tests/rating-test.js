/* rating with uncertainty, one time-class formula, provisional mark, the class shown in the time picker */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9151);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const rows = { alice: { n: 'Alice', r: 1200, g: 3, p: 1200, w: 1, d: 0, l: 2 } };
  const db = await mock.create(MP, { halfchess: { rank: { blitz: rows, bullet: { alice: { n: 'Alice', r: 1500, g: 15, p: 1500, w: 8, d: 0, l: 7 } } }, users: { alice: { name: 'Alice', created: 1, stats: { w: 0, l: 0, d: 0 } } } } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(mp => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', stats: { w: 0, l: 0, d: 0 } })); } catch (e) { } }, MP);
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]');
  const H = await pg.evaluateHandle(() => window.__hc.HCX);
  const ev = (f, ...a) => pg.evaluate(([f, a]) => window.__hc.HCX[f](...a), [f, a]);
  /* time class: one formula (start + 40 x increment) */
  const cases = [[60, 0, 'bullet'], [120, 0, 'bullet'], [60, 3, 'blitz'], [60, 5, 'blitz'], [120, 3, 'blitz'], [180, 0, 'blitz'], [300, 5, 'blitz'], [600, 0, 'rapid'], [900, 5, 'rapid'], [1800, 5, 'rapid'], [3600, 0, 'classic'], [5400, 5, 'classic']];
  for (const [b, i, c] of cases) ok(await ev('catOfBase', b, i) === c, 'time ' + b + 's + ' + i + 's counts as ' + c);
  ok(await pg.evaluate(() => { const T = window.__hc.HCX; return T.catOfTc({ base: 180, inc: 2, cat: 'bullet' }) === 'blitz' && T.makeTc(60, 5).cat === 'blitz' && T.catOfTc(null) === null; }), 'a stored class is never trusted: it is always rebuilt from start + increment');
  /* uncertainty: K shrinks with games, a new player cannot jump */
  const ks = await pg.evaluate(() => [0, 1, 2, 5, 10, 14, 15, 30, 100].map(g => window.__hc.HCX.kFactor(g, 1200)));
  ok(ks[0] === 40 && ks[ks.length - 1] === 20 && ks.every((k, i) => i === 0 || k <= ks[i - 1]), 'the rating step goes down with every game: ' + ks.join(','));
  ok(await pg.evaluate(() => window.__hc.HCX.kFactor(40, 2450) === 10 && window.__hc.HCX.kFactor(3, 2450) > 20), 'above 2400 the step is 10 only once the rating is settled');
  ok(await pg.evaluate(() => { const T = window.__hc.HCX; let r = 1200, tot = 0; for (let g = 0; g < 2; g++) { const d = T.eloDelta(r, 1200, 1, g); r += d; tot += d; } return tot < 100; }), 'two wins in a row move a new player by less than 100 points');
  ok(await pg.evaluate(() => { const T = window.__hc.HCX; return T.isProv(0) && T.isProv(14) && !T.isProv(15) && T.prov(14) === '?' && T.prov(15) === ''; }), 'the provisional mark disappears at 15 games');
  ok(await pg.evaluate(() => { const T = window.__hc.HCX; let max = 0; for (let g = 0; g < 60; g++) for (const sc of [0, .5, 1]) for (const d of [-800, -200, 0, 200, 800]) max = Math.max(max, Math.abs(T.eloDelta(1200, 1200 + d, sc, g))); return max <= 40; }), 'a single game never moves a rating by more than 40 (the database limit)');
  /* what the player sees */
  await pg.waitForSelector('[data-rt=blitz]', { timeout: 8000 });
  await pg.waitForFunction(() => /1200/.test((document.querySelector('[data-rt=blitz]') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => { });
  const b = await pg.evaluate(() => ({ blitz: document.querySelector('[data-rt=blitz]').textContent, bullet: document.querySelector('[data-rt=bullet]').textContent, note: !document.querySelector('[data-rtn]').hidden }));
  ok(b.blitz === '1200?' && b.bullet === '1500', 'a rating with 3 games shows "?", one with 15 games does not: ' + JSON.stringify(b));
  ok(b.note, 'the line that explains the mark shows while a box is provisional');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
  await br.close(); db.close && db.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(2); });
