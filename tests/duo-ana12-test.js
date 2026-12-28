/* 12 Dec design: the analysis screen of a finished Duo game (4x8 and 8x8) */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const now = Date.now();
  const MV = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7';
  const pl = { 0: { id: 'u:tester', name: 'Tester', k: 'tester', r: 1200, t: 1 }, 1: { id: 'bot:1', name: 'Bot', r: 1200, t: 2, lv: 1 }, 2: { id: 'bot:2', name: 'Bot', r: 1200, t: 1, lv: 1 }, 3: { id: 'bot:3', name: 'Bot', r: 1200, t: 2, lv: 1 } };
  const rooms = {
    A8: { v: 1, bd: 'f', created: now - 200000, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 150000, mv: MV, res: { r: '1/2-1/2', why: 'agreed' }, p: pl },
    A4: { v: 1, bd: 'h', created: now - 200000, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 150000, mv: 'e2e3 e7e6 d2d3 d7d6 a2a3 a7a6', res: { r: '1/2-1/2', why: 'agreed' }, p: pl }
  };
  const db = await mock.create(9098, { halfchess: { duo: rooms, rooms: {} } });
  const br = await chromium.launch();
  async function open(code) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9098'; try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'light' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'tester', name: 'Tester' })); } catch (e) { } });
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL + '#d=' + code); await pg.waitForTimeout(2200);
    return [ctx, pg];
  }
  const R = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, y: Math.round(r.top * 10) / 10 }; }, sel);
  for (const [code, f8] of [['A8', true], ['A4', false]]) {
    const tag = f8 ? '8x8' : '4x8';
    const [ctx, pg] = await open(code);
    ok(await pg.evaluate(() => { const D = window.__hc.duo(); return !!D && D.over; }), tag + ': the finished game opened');
    ok(await pg.evaluate(() => !document.querySelector('#duoWrap.ana12') && !document.querySelector('#duoWrap.rvscr')) && await pg.$('#duoGame .rail [data-d=drev]') !== null && await pg.$('[data-d=analyse]') === null, tag + ': the game-end screen offers the review, not the analysis');
    await pg.click('#duoGame .rail [data-d=drev]');
    await pg.waitForTimeout(700);
    ok(await pg.evaluate(() => !!document.querySelector('#duoWrap.rvscr') && !document.querySelector('#dReview').hidden && getComputedStyle(document.querySelector('#dBoard')).display === 'none' || getComputedStyle(document.querySelector('#dBoard').closest('.boardrow')).display === 'none'), tag + ': the review opens on its own long screen (no board)');
    ok(await pg.evaluate(() => document.querySelector('#duoGame .dtitle b').textContent.trim()) === 'المراجعة', tag + ': review screen title');
    ok(await pg.evaluate(() => { const D = window.__hc.duo(); return D.rvState === 'running' || D.rvState === 'done'; }), tag + ': the review starts by itself');
    await pg.click('#dReview [data-d=drvana]');
    await pg.waitForTimeout(700);
    ok(await pg.evaluate(() => !!document.querySelector('#duoWrap.ana12')), tag + ': analysis screen class');
    ok(await pg.evaluate(() => document.querySelector('#duoGame .dtitle b').textContent.trim()) === 'التحليل', tag + ': the title is «التحليل»');
    ok(await pg.evaluate(() => document.querySelector('#duoGame .dtitle span').textContent.indexOf(f8 => 0) < 0 && /[48]×8/.test(document.querySelector('#duoGame .dtitle span').textContent)), tag + ': sub-title shows the board');
    ok(await pg.evaluate(() => !document.querySelector('#dBanners .bn.over')), tag + ': no result banner on the analysis screen');
    ok(await pg.evaluate(() => !document.querySelector('#duoWrap.rvscr') && document.querySelector('#dReview').hidden), tag + ': no review card on the analysis screen');
    const tools = await pg.evaluate(() => [...document.querySelectorAll('#dRail .rb')].map(b => b.getAttribute('data-d')));
    ok(tools.join() === 'flip,view,dana,dedit,dundo,drvgo', tag + ': tools right-to-left: ' + tools.join());
    ok(await pg.evaluate(() => document.querySelector('[data-d=dundo]').disabled), tag + ': take back disabled outside a side line');
    const bo = await R(pg, '#dBoard'), ev = await R(pg, '#dEval'), nav = await R(pg, '#dNav'), rail = await R(pg, '#dRail');
    if (f8) {
      ok(Math.abs(bo.w - 328) <= 1, tag + ': board 328: ' + bo.w);
      ok(Math.abs(nav.w - 345) <= 1 && Math.abs(rail.w - 345) <= 1, tag + ': content 345: nav ' + nav.w + ' tools ' + rail.w);
    } else {
      ok(Math.abs(bo.w - 224) <= 1, tag + ': board 224: ' + bo.w);
      ok(Math.abs(nav.w - 340) <= 1 && Math.abs(rail.w - 340) <= 1, tag + ': content 340: nav ' + nav.w + ' tools ' + rail.w);
      const mv = await R(pg, '#duoGame .mvcol .panel');
      ok(mv && Math.abs(mv.w - 94) <= 1 && Math.abs(mv.h - bo.h) <= 1, tag + ': moves column 94 and as tall as the board: ' + JSON.stringify(mv));
    }
    ok(ev && Math.abs(ev.w - 12) <= 1 && ev.h === bo.h, tag + ': eval bar 12px wide, as tall as the board: ' + JSON.stringify(ev));
    ok(Math.abs(nav.h - 32) <= 1, tag + ': nav height 32: ' + nav.h);
    // the cards: the side to move at the position on view is the active one, and its clock is the lit one
    const act = await pg.evaluate(() => ({ cards: [...document.querySelectorAll('.dcard.on')].length, runs: [...document.querySelectorAll('#duoGame .dstrip .clk.run')].map(e => e.getAttribute('data-c')), turn: window.__hc.duo().viewPly % 2 === 0 ? 'w' : 'b' }));
    ok(act.cards === 1 && act.runs.length === 1 && act.runs[0] === act.turn, tag + ': one active card, the clock of the side to move is lit: ' + JSON.stringify(act));
    await pg.evaluate(() => document.querySelector('[aria-label=prev]').click()); await pg.waitForTimeout(300);
    const act2 = await pg.evaluate(() => ({ runs: [...document.querySelectorAll('#duoGame .dstrip .clk.run')].map(e => e.getAttribute('data-c')), turn: window.__hc.duo().viewPly % 2 === 0 ? 'w' : 'b' }));
    ok(act2.runs.length === 1 && act2.runs[0] === act2.turn, tag + ': after a step back the lit clock follows: ' + JSON.stringify(act2));
    // best moves box (engine)
    await pg.waitForFunction(() => document.querySelectorAll('#dAna .aline.try').length > 0, null, { timeout: 30000 }).catch(() => { });
    ok(await pg.evaluate(() => !!document.querySelector('#dAna .atl') && document.querySelectorAll('#dAna .aline.try').length > 0), tag + ': best-moves box with engine lines');
    ok(await pg.evaluate(() => document.querySelector('#dEval').classList.contains('on')), tag + ': the eval bar shows a value');
    // order: tools -> best moves -> moves (8x8)
    if (f8) { const a = await R(pg, '#dRail'), m = await R(pg, '#duoGame .mvcol'), b = await R(pg, '#dAna'); ok(a.y < b.y && b.y < m.y, tag + ': order tools / best moves / moves'); }
    // a side line: try the first engine move, take back
    await pg.evaluate(() => document.querySelector('[aria-label=last]').click()); await pg.waitForTimeout(400);
    await pg.waitForFunction(() => document.querySelectorAll('#dAna .aline.try').length > 0, null, { timeout: 30000 }).catch(() => { });
    await pg.click('#dAna .aline.try'); await pg.waitForTimeout(500);
    ok(await pg.evaluate(() => !!window.__hc.duo().vr), tag + ': a tapped line opens a side line');
    ok(await pg.evaluate(() => !document.querySelector('[data-d=dundo]').disabled), tag + ': take back enabled in the side line');
    await pg.click('[data-d=dundo]'); await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => { const D = window.__hc.duo(); return !!D.vr && D.game.moves.length === D.vr.ply; }), tag + ': the first take back removes the tried move (still on the side line)');
    await pg.click('[data-d=dundo]'); await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => !window.__hc.duo().vr && !document.querySelector('[data-d=dundo]').disabled === false), tag + ': the second take back returns to the game, take back disabled again');
    // toggle the analysis off / on
    await pg.click('[data-d=dana]'); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => document.querySelector('#dAna').hidden && !document.querySelector('#dEval').classList.contains('on')), tag + ': analysis off hides the box and the bar');
    await pg.click('[data-d=dana]'); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => !document.querySelector('#dAna').hidden), tag + ': analysis on again');
    // the review finishes in the background; the tool «المراجعة» returns to the long review screen with the table
    await pg.waitForFunction(() => { const D = window.__hc.duo(); return D && D.rvState === 'done'; }, null, { timeout: 90000 }).catch(() => console.log('review did not finish'));
    await pg.waitForTimeout(300);
    await pg.click('[data-d=drvgo]'); await pg.waitForTimeout(600);
    ok(await pg.evaluate(() => !!document.querySelector('#duoWrap.rvscr') && !document.querySelector('#duoWrap.ana12') && !!document.querySelector('#dReview .rvtb') && document.querySelectorAll('#dReview .rvr').length === 11 && !!document.querySelector('#dReview .rvgo')), tag + ': «المراجعة» -> the review screen: result line, table of 11 classes and the green button');
    ok(await pg.evaluate(() => { const r = document.querySelector('#dReview').getBoundingClientRect(); return r.right <= 360.5 && r.left >= -0.5 && document.documentElement.scrollWidth <= 360; }), tag + ': the review card fits 360');
    await pg.click('#dReview [data-d=drvana]'); await pg.waitForTimeout(600);
    ok(await pg.evaluate(() => !!document.querySelector('#duoWrap.ana12') && window.__hc.duo().viewPly === 0), tag + ': the button leads to the analysis, at the start of the game');
    // back arrow: analysis -> review -> the game
    await pg.click('#duoGame [data-d=back]'); await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => !document.querySelector('#duoWrap.ana12') && !!document.querySelector('#duoWrap.rvscr') && !!window.__hc.duo()), tag + ': back from the analysis goes up to the review screen');
    await pg.click('#duoGame [data-d=back]'); await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => !document.querySelector('#duoWrap.rvscr') && !!window.__hc.duo()), tag + ': back from the review stays in the game');
    ok(await pg.evaluate(() => document.querySelector('#duoGame .dtitle b').textContent.trim() !== 'التحليل' && !!document.querySelector('#dBanners .bn.over')), tag + ': the result banner is back');
    ok(pg.errs.length === 0, tag + ': no page errors' + (pg.errs.length ? ' ' + pg.errs.slice(0, 2).join(' | ') : ''));
    await ctx.close();
  }
  await br.close(); db.close();
  console.log(fails ? ('FAILED ' + fails) : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
