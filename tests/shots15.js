/* screenshots of the 25 Dec batch: width, eval number, side-line light */
const { chromium } = require('playwright');
const OUT = '/home/claude/work/shots15/';
(async () => {
  const br = await chromium.launch();
  for (const [w, h] of [[522, 1087], [360, 780]]) {
    for (const v of ['f', 'h']) {
      const ctx = await br.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
      await ctx.addInitScript((v) => { window.__HC_DB = 'http://localhost:9199'; localStorage.setItem('hc_hb', JSON.stringify(v)); localStorage.setItem('hc_settings', JSON.stringify({ theme: 'dark', lang: 'ar' })); }, v);
      const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', String(e)));
      await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.varFns, null, { timeout: 15000 });
      await pg.screenshot({ path: OUT + 'home-' + w + v + '.png' });
      const mv = v === 'f' ? ['e2e4', 'e7e5', 'g1f3', 'b8c6'] : null;
      await pg.evaluate(([v, mv]) => { const moves = mv || []; window.__hc.varFns.openReview({ id: 5, ts: Date.now(), mode: 'pgn', level: 3, names: { w: 'White', b: 'Black' }, me: 0, moves: moves, result: '*', reason: 'none', tc: null, review: null, v: v }); }, [v, mv]);
      await pg.waitForTimeout(1500);
      if (await pg.$('[data-act=rvana]')) await pg.click('[data-act=rvana]'); else await pg.click('#rail [data-act=ana]');
      await pg.waitForTimeout(3500);
      await pg.screenshot({ path: OUT + 'ana-' + w + v + '.png' });
      await pg.evaluate(() => { window.__hc.goPly(0); try { window.__hc.varFns.forkHere(); window.__hc.varFns.playUci(window.__hc.S().game.pos.legalMoves ? 'a2a3' : 'a2a3', 'human'); } catch (e) { } });
      await pg.waitForTimeout(3500);
      await pg.screenshot({ path: OUT + 'var-' + w + v + '.png' });
      const m = await pg.evaluate(() => { const q = document.querySelector('#game .board').getBoundingClientRect(), n = document.querySelector('#game .evnum'), e = document.querySelector('#game .evalbar'); return { board: [Math.round(q.x), Math.round(q.width), Math.round(q.height)], sw: document.documentElement.scrollWidth, ev: e && Math.round(e.getBoundingClientRect().width), evnum: n && n.textContent, vr: !!window.__hc.S().vr }; });
      console.log(w, v, JSON.stringify(m));
      await ctx.close();
    }
  }
  await br.close();
})();
