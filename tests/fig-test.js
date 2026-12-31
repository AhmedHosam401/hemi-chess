/* move lists use piece signs: filled for White's moves, hollow for Black's, none for pawns */
const { chromium } = require('playwright');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
(async () => {
  const br = await chromium.launch();
  for (const theme of ['dark', 'light']) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await ctx.addInitScript(th => { window.__HC_DB = 'http://localhost:9186'; if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: th }));
      localStorage.setItem('hc_resume', JSON.stringify({ rid: 'a1', mode: 'local', v: 'f', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'e1g1', 'f8c5'], ts: Date.now() })); }, theme);
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
    await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(900); await pg.click('#contBox [data-act=resume]'); await pg.waitForTimeout(900);
    const t = await pg.evaluate(() => [...document.querySelectorAll('.movelist button.mv')].filter(b => b.offsetParent).map(b => b.textContent.replace(/\uFE0E/g, '')).join(' '));
    ok(t === 'e4 e5 \u265Ef3 \u2658c6 \u265Dc4 \u2658f6 O-O \u2657c5', theme + ': ' + t);
    await pg.screenshot({ path: '/tmp/claude-0/cal2/fig-' + theme + '.png' });
    ok(!errs.length, 'no page errors ' + errs.join(' ; '));
    await ctx.close();
  }
  await br.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK ' + n);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', String(e).slice(0, 400)); process.exit(1); });
