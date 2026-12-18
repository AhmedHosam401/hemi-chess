/* the end-of-game marks on the kings (winner crown / checkmate king) belong to the game's last position only.
   On a side line (moves tried outside the game) they must show only where that line really ends the game. */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://localhost:8765/index.html';
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9'; });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(URL); await pg.waitForFunction(() => window.__hc && window.__hc.varFns);
  /* the lying king inside the red badge belongs to the end-of-game marks only (move-rating badges never carry it) */
  const marks = () => pg.evaluate(() => [...document.querySelectorAll('.badge.mk')].filter(e => !e.hidden && e.getClientRects().length && e.querySelector('.kdn')).length);
  const settle = () => pg.waitForTimeout(1700);
  async function openRec(v, moves, result, reason) {
    await pg.evaluate(([v, moves, result, reason]) => { window.__hc.varFns.openReview({ id: 1, ts: 1, mode: 'cpu', level: 3, v, names: { w: 'A', b: 'B' }, me: 1, moves, result, reason }); }, [v, moves, result, reason]);
    await pg.waitForFunction(() => { const S = window.__hc.S(); return S && S.rvState === 'done'; }, null, { timeout: 60000 }).catch(() => console.log('review did not finish'));
    await pg.waitForTimeout(500);
    if (await pg.evaluate(() => !!window.__hc.S().rvScr)) { await pg.click('[data-act=rvana]'); await pg.waitForTimeout(500); }
  }
  // ---- 8x8: fool's mate, a real checkmate at the last ply
  const fool = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  await openRec('f', fool, '0-1', 'checkmate');
  await pg.evaluate(() => window.__hc.goPly(4)); await settle();
  ok(await marks() === 1, '8x8: marks (mate king) show at the game\'s last position: ' + await marks());
  await pg.evaluate(() => window.__hc.goPly(3)); await settle();
  ok(await marks() === 0, '8x8: no marks one move before the end');
  await pg.evaluate(() => window.__hc.goPly(2)); await settle();
  await pg.evaluate(() => { window.__hc.varFns.forkHere(); window.__hc.varFns.playUci('g2g3', 'human', true); });
  await settle(); ok(await pg.evaluate(() => !!window.__hc.S().vr), '8x8: now on a side line');
  ok(await marks() === 0, '8x8: side line, first tried move -> no marks: ' + await marks());
  await pg.evaluate(() => window.__hc.varFns.playUci('a7a6', 'human', true)); await settle();
  ok(await marks() === 0, '8x8: side line, second tried move -> no marks: ' + await marks());
  // a side line that really ends in mate: back to ply 2, g4 then Qh4#
  await pg.evaluate(() => { const S = window.__hc.S(); S.game = S.vr.game; S.vr = null; window.__hc.goPly(2); window.__hc.varFns.forkHere(); window.__hc.varFns.playUci('g2g4', 'human', true); });
  await settle(); ok(await marks() === 0, '8x8: side line before the mate -> no marks');
  await pg.evaluate(() => window.__hc.varFns.playUci('d8h4', 'human', true)); await settle();
  ok(await pg.evaluate(() => !!window.__hc.S().game.result), '8x8: the side line delivered a real checkmate');
  ok(await marks() === 1, '8x8: marks appear where the side line gives the mate: ' + await marks());
  // ---- 4x8: a finished game (marks at its end only)
  const half = ['a2a3', 'd7d6', 'a3a4', 'd6d5', 'a4a5'];   // any legal moves: the result is taken from the record
  await pg.evaluate(() => { const S = window.__hc.S(); if (S && S.vr) S.vr = null; });
  await pg.reload(); await pg.waitForFunction(() => window.__hc && window.__hc.varFns);
  const h = await pg.evaluate(() => { const C = window.__hc.cf; return !!C; });
  await openRec('h', half, '1-0', 'checkmate');
  await pg.evaluate(() => window.__hc.goPly(5)); await settle();
  ok(await marks() === 1, '4x8: marks at the game\'s last position: ' + await marks());
  await pg.evaluate(() => window.__hc.goPly(3)); await settle();
  await pg.evaluate(() => { window.__hc.varFns.forkHere(); });
  const mv = await pg.evaluate(() => { const S = window.__hc.S(); const m = S.game.pos.legalMoves(); return S.game.core.moveToUci ? S.game.core.moveToUci(m[0]) : null; });
  const legal = await pg.evaluate(() => { const S = window.__hc.S(); const out = []; const C = S.game.core; S.game.pos.legalMoves().forEach(m => { out.push(C.sqName ? C.sqName(C.mFrom(m)) + C.sqName(C.mTo(m)) : null); }); return out; });
  console.log('legal on 4x8 side line:', legal.slice(0, 4).join(','));
  if (legal[0]) { await pg.evaluate(u => window.__hc.varFns.playUci(u, 'human', true), legal[0]); await settle(); ok(await marks() === 0, '4x8: side line, tried move -> no marks: ' + await marks()); }
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await br.close();
  console.log(fails ? ('FAILED ' + fails) : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
