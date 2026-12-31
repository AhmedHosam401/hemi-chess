/* every leaderboard (home, team, four-player, card chess) has the same look: podium, rows, tap for the player, back to the board */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const P = {}; ['sara', 'omar', 'nour', 'ziad', 'mona'].forEach((k, i) => P[k] = { n: k, r: 1500 - i * 40, g: 9 - i });
(async () => {
  const db = await mock.create(9184, { halfchess: {} });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9184'; localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar' })); });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  const paths = [];
  pg.on('request', r => { const u = r.url(); if (u.startsWith('http://localhost:9184') && /rank|hbrt|duort|ccr/i.test(u)) paths.push(u.replace('http://localhost:9184/', '').replace(/\.json.*/, '')); });
  const look = async (name) => {
    await pg.waitForTimeout(500);
    const path = paths[paths.length - 1];
    db.put('/' + path, P);
    await pg.evaluate(() => document.querySelector('#dlg [data-v=x], #dlg .dlgx').click()); await pg.waitForTimeout(300);
    return path;
  };
  const check = async (name) => {
    await pg.waitForTimeout(700);
    const r = await pg.evaluate(() => { const d = document.querySelector('#dlg[open]'); return d ? { pod: d.querySelectorAll('.rkp').length, rows: d.querySelectorAll('.rkrow').length, page: d.getBoundingClientRect().width >= window.innerWidth - 2 } : null; });
    ok(r && r.pod === 3 && r.rows === 2 && r.page, name + ' board: podium of three, two rows, full page ' + JSON.stringify(r));
  };
  const modes = [['duo', '[data-d=rank]'], ['quad', '[data-q=rank]'], ['cc', '[data-cc=rank]']];
  for (const [m, sel] of modes) {
    await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(300);
    await pg.evaluate(() => { localStorage.removeItem('hc_view'); localStorage.removeItem('hc_dlg'); sessionStorage.clear(); }); await pg.goto('http://localhost:8765/index.html');
    await pg.click('#bnav [data-tab=modes]'); await pg.click('.mrow[data-act=' + m + ']'); await pg.waitForTimeout(500);
    if (m !== 'cc') { await pg.click('#duoMenu .vcard'); await pg.waitForTimeout(500); }
    await pg.click('#duoMenu ' + sel); await look(m);
    await pg.click('#duoMenu ' + sel); await check(m);
    await pg.screenshot({ path: '/tmp/claude-0/cal2/rank-' + m + '.png' });
    await pg.click('#dlg .rkp.p1'); await pg.waitForTimeout(900);
    ok(await pg.evaluate(() => !!document.querySelector('#dlg[open]') && !document.querySelector('#dlg[open] .rkpod')), m + ': a tap on the first place opens the player');
    await pg.evaluate(() => document.querySelector('#dlg[open] .dlgx, #dlg[open] [data-v=x], #dlg[open] [data-v=ok]').click()); await pg.waitForTimeout(900);
    ok(await pg.evaluate(() => !!document.querySelector('#dlg[open] .rkpod')), m + ': closing the player goes back to the board');
  }
  ok(!errs.length, 'no page errors ' + errs.join(' ; '));
  await br.close(); db.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK ' + n);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', String(e).slice(0, 400)); process.exit(1); });
