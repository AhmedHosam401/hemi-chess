/* the analysis screen of 1 vs 1: tools box, review from the board, take back of tried moves, layout measures */
const { chromium } = require('playwright');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const br = await chromium.launch();
  async function open(v, moves) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9199'; localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); });
    const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
    await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.enter, null, { timeout: 15000 });
    await pg.evaluate(([v, m]) => window.__hc.enter({ mode: 'analysis', v, ana: true }, m), [v, moves]); await pg.waitForTimeout(1500);
    return pg;
  }
  for (const [v, mv, name] of [['f', ['e2e4', 'e7e5', 'g1f3'], '8x8'], ['h', ['a2a4', 'a7a5', 'c1b3'], '4x8']]) {
    const pg = await open(v, mv);
    const m = await pg.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left * 10) / 10, Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10]; }; return { board: r('#board'), ev: r('#evalbar'), top: r('#pbTop'), nav: r('#navrow'), rail: r('#rail'), mv: r('#mvPanel'), ana: r('#anaPanel'), w: document.documentElement.scrollWidth, tools: [...document.querySelectorAll('#rail .rb')].map(e => e.textContent.trim()).join('|'), nb: document.querySelector('.nb').getBoundingClientRect().height }; });
    console.log(name, JSON.stringify(m));
    ok(m.w <= 360, name + ' no horizontal scroll');
    ok(v === 'f' ? Math.abs(m.board[1] - 328) < 1.5 && Math.abs(m.top[1] - 345) < 1.5 : Math.abs(m.board[1] - 224) < 1.5 && Math.abs(m.top[1] - 340) < 1.5, name + ' board and bar widths: ' + m.board[1] + ' / ' + m.top[1]);
    ok(Math.abs(m.nb - 32) < 0.6, name + ' nav arrows 32px high');
    ok(m.tools === 'اقلب' + '|' + 'عرض' + '|' + 'تحليل' + '|' + 'عدّل' + '|' + 'تراجع' + '|' + 'جديد' + '|' + 'PGN' + '|' + 'اعمل مراجعة', name + ' 8 tools: ' + m.tools);
    ok(!/لوحة التحليل|المحرك/.test(await pg.$eval('#game', e => e.innerText)), name + ' no old wording');
    // undo
    await pg.click('#rail [data-act=undo]'); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => window.__hc.S().game.moves.length) === 2, name + ' undo takes the last move back');
    // review from the board
    await pg.click('#rail [data-act=mkrev]'); await pg.waitForTimeout(1500);
    ok(await pg.evaluate(() => window.__hc.S().mode) === 'review', name + ' "run a review" opens the review');
    const t2 = await pg.$eval('#rail', e => [...e.querySelectorAll('.rb')].map(x => x.textContent.trim()).join('|'));
    ok(/المراجعة/.test(t2) && !/جديد/.test(t2), name + ' review tools: ' + t2);
    await pg.waitForTimeout(3000);
    // try a line then take it back
    const line = await pg.$('#anaPanel .aline.try');
    if (line) {
      await line.click(); await pg.waitForTimeout(600);
      ok(await pg.evaluate(() => !!window.__hc.S().vr), name + ' trying a move opens a side line');
      await pg.click('#rail [data-act=undo]'); await pg.waitForTimeout(400); await pg.click('#rail [data-act=undo]'); await pg.waitForTimeout(500);
      ok(await pg.evaluate(() => !window.__hc.S().vr), name + ' take back goes back to the game');
    } else console.log('(no engine line yet, skipped)');
    await pg.context().close();
  }
  await br.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
