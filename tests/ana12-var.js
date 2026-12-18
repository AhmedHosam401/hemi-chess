const { chromium } = require('playwright');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9199'; localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); });
  const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.varFns, null, { timeout: 15000 });
  await pg.evaluate(() => window.__hc.varFns.openReview({ id: 5, ts: Date.now(), mode: 'pgn', level: 3, names: { w: 'White', b: 'Black' }, me: 0, moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'], result: '*', reason: 'none', tc: null, review: null, v: 'f' }));
  await pg.waitForTimeout(1500);
  ok(await pg.$eval('#rail [data-act=undo]', e => e.disabled), 'take back is off while there is no side line');
  if (await pg.$('[data-act=rvana]')) { await pg.click('[data-act=rvana]'); await pg.waitForTimeout(400); } else { await pg.click('#rail [data-act=ana]'); await pg.waitForTimeout(400); }
  await pg.evaluate(() => window.__hc.goPly(2)); await pg.waitForTimeout(300);
  const r = await pg.evaluate(() => { try { if (!window.__hc.varFns.forkHere()) return 'nofork'; window.__hc.varFns.playUci('d2d4', 'human'); } catch (e) { return String(e); } const S = window.__hc.S(); return { vr: !!S.vr, n: S.game.moves.length, ply: S.vr && S.vr.ply }; });
  console.log(JSON.stringify(r));
  if (r.vr) {
    ok(!(await pg.$eval('#rail [data-act=undo]', e => e.disabled)), 'take back is on inside a side line');
    await pg.click('#rail [data-act=undo]'); await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => { const S = window.__hc.S(); return !!S.vr && S.game.moves.length === S.vr.ply; }), 'one step back: still in the side line, at the fork');
    await pg.click('#rail [data-act=undo]'); await pg.waitForTimeout(500);
    ok(await pg.evaluate(() => !window.__hc.S().vr), 'then back to the game');
    ok(await pg.evaluate(() => window.__hc.S().game.moves.length) === 5, 'the game is untouched (5 moves)');
  } else ok(false, 'could not open a side line');
  await br.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
