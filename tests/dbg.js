const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9'; });
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', String(e)));
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.varFns);
  await pg.evaluate(() => window.__hc.varFns.openReview({ id: 1, ts: 1, mode: 'cpu', level: 3, v: 'f', names: { w: 'A', b: 'B' }, me: 1, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], result: '0-1', reason: 'checkmate' }));
  await pg.waitForTimeout(400);
  await pg.evaluate(() => window.__hc.goPly(4)); await pg.waitForTimeout(1700);
  console.log(JSON.stringify(await pg.evaluate(() => { const S = window.__hc.S(); return { over: S.over, res: S.result, vp: S.viewPly, n: S.game.moves.length, mode: S.mode, vr: !!S.vr, badges: [...document.querySelectorAll('.badge.mk')].map(e => ({ h: e.hidden, kdn: !!e.querySelector('.kdn'), cls: e.className, rects: e.getClientRects().length, html: e.innerHTML.slice(0, 80) })) }; })));
  await br.close();
})();
