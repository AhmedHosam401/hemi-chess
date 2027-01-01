/* 12 Dec: watching a game = the normal play screen, without the draw and resign buttons */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const now = Date.now();
  const pl = { 0: { id: 'u:tester', name: 'Tester', k: 'tester', r: 1200, t: 1 }, 1: { id: 'u:sara', name: 'Sara', k: 'sara', r: 1250, t: 2 }, 2: { id: 'u:omar', name: 'Omar', k: 'omar', r: 1180, t: 1 }, 3: { id: 'u:mona', name: 'Mona', k: 'mona', r: 1300, t: 2 } };
  const rooms = {
    W8: { v: 1, bd: 'f', created: now - 20000, n: 4, k: 1, tm: 'rand', go: now - 15000, mv: 'e2e4 e7e5 g1f3 b8c6', p: pl },
    W4: { v: 1, bd: 'h', created: now - 20000, n: 4, k: 1, tm: 'rand', go: now - 15000, mv: 'e2e3 e7e6 d2d3 d7d6', p: pl }
  };
  const plB = Object.assign({}, pl, { 3: { id: 'bot:3', name: 'Bot', r: 900, t: 2, lv: 2 } });
  rooms.B8 = Object.assign({}, rooms.W8, { p: plB }); rooms.B4 = Object.assign({}, rooms.W4, { p: plB });
  const rp = { w: { id: 'u:sara', name: 'Sara', r: 1250 }, b: { id: 'u:omar', name: 'Omar', r: 1180 }, mv: 'e2e3 e7e6 d2d3 d7d6', created: now - 20000, tc: { base: 600, inc: 0 }, rt: { w: 1250, b: 1180 } };
  const db = await mock.create(9097, { halfchess: { duo: rooms, rooms: { RR: Object.assign({ bd: 'h' }, rp), R4: { bd: 'h', w: { id: 'u:sara', name: 'Sara', r: 1250 }, b: { id: 'u:omar', name: 'Omar', r: 1180 }, mv: 'e2e3 e7e6 d2d3 d7d6', created: now - 20000 } } } });
  const br = await chromium.launch();
  async function open(code, key) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript((k) => { window.__HC_DB = 'http://localhost:9097'; try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'light' })); localStorage.setItem('hc_acct', JSON.stringify({ key: k, name: k })); } catch (e) { } }, key);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL + '#d=' + code); await pg.waitForTimeout(2200);
    return [ctx, pg];
  }
  for (const code of ['B8', 'B4']) {
    // a player sees the buttons; a viewer does not, and keeps everything else
    let [ctx, pg] = await open(code, 'tester');
    let tools = await pg.evaluate(() => [...document.querySelectorAll('#dRail .rb')].map(b => b.getAttribute('data-d')));
    ok(tools.indexOf('resign') >= 0 && tools.indexOf('draw') >= 0, code + ': a player has resign and draw: ' + tools.join());
    await pg.waitForTimeout(2500);
    ok(tools.indexOf('wbar') < 0 && await pg.evaluate(() => !document.querySelector('#dEval.on')), code + ': a player gets no engine bar and no switch for it');
    await ctx.close();
    [ctx, pg] = await open(code, 'viewer');
    ok(await pg.evaluate(() => { const D = window.__hc.duo(); return !!D && D.seat < 0 && !D.over; }), code + ': the viewer is not seated and the game is live');
    tools = await pg.evaluate(() => [...document.querySelectorAll('#dRail .rb')].map(b => b.getAttribute('data-d')));
    ok(tools.indexOf('resign') < 0 && tools.indexOf('draw') < 0 && tools.indexOf('flip') >= 0, code + ': no resign, no draw, flip stays: ' + tools.join());
    ok(await pg.evaluate(() => !!document.querySelector('#dBoard') && document.querySelectorAll('#duoGame .dcard').length === 4 && !!document.querySelector('#dEval')), code + ': board, four player cards and the bar are there');
    ok(await pg.evaluate(() => /بتتفرج/.test(document.querySelector('#dBanners').textContent)), code + ': the "you are watching" line shows');
    ok(await pg.evaluate(() => !document.querySelector('[data-d=dwyes], [data-d=dwoffer], [data-d=dwcancel]')), code + ': no draw-offer controls');
    await pg.waitForSelector('#dEval.on', { timeout: 20000 }).catch(() => { });
    const bar = () => pg.evaluate(() => { const b = document.querySelector('#dEval'), w = document.querySelector('#dBoard').getBoundingClientRect(); return { on: b.classList.contains('on') && getComputedStyle(b).display !== 'none', n: document.querySelector('#dEvnum').textContent, w: Math.round(w.width), over: document.documentElement.scrollWidth - innerWidth }; });
    let b1 = await bar(); ok(b1.on && /\d/.test(b1.n) && b1.over <= 0, code + ': the viewer sees the engine bar ' + JSON.stringify(b1));
    await pg.screenshot({ path: '/home/claude/work/shots12/hdr/watch-' + code + '.png' });
    await pg.click('#dRail .rb[data-d=wbar]'); await pg.waitForTimeout(600);
    let b2 = await bar(); ok(!b2.on && b2.over <= 0, code + ': the switch hides it ' + JSON.stringify(b2));
    ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('hc_settings')).watchBar === false), code + ': the choice is kept');
    await pg.click('#dRail .rb[data-d=wbar]'); await pg.waitForTimeout(2500);
    ok((await bar()).on, code + ': and shows it again');
    ok(pg.errs.length === 0, code + ': no page errors ' + pg.errs.join('|'));
    await ctx.close();
  }
  for (const code of ['W8', 'W4']) {
    const [ctx, pg] = await open(code, 'viewer'); await pg.waitForTimeout(3000);
    ok(await pg.evaluate(() => { const b = document.querySelector('#dRail .rb[data-d=wbar]'); return !!b && b.classList.contains('wlock') && !b.classList.contains('on') && !document.querySelector('#dEval.on'); }), code + ': a rated match keeps the bar closed');
    await pg.click('#dRail .rb[data-d=wbar]'); await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => !document.querySelector('#dEval.on') && /المصنّفة/.test(document.body.innerText)), code + ': tapping the switch says why');
    await pg.screenshot({ path: '/home/claude/work/shots12/hdr/watch-rated-' + code + '.png' });
    ok(pg.errs.length === 0, code + ': no page errors ' + pg.errs.join('|')); await ctx.close();
  }
  { // a rated 2-player match: closed as well
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9097'; try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'dark' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'viewer', name: 'viewer' })); } catch (e) { } });
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL); await pg.waitForTimeout(1800); await pg.evaluate(() => window.__hc.watchRoom('RR')); await pg.waitForTimeout(3500);
    ok(await pg.evaluate(() => { const b = document.querySelector('#rail .rb[data-a=wbar], #rail .rb[data-act=wbar]'); return !!b && b.classList.contains('wlock') && !document.querySelector('#evalbar.on'); }), '1v1 rated: the bar is closed');
    await pg.click('#rail .rb[data-a=wbar], #rail .rb[data-act=wbar]'); await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => !document.querySelector('#evalbar.on') && /المصنّفة/.test(document.body.innerText)), '1v1 rated: tapping the switch says why');
    await pg.screenshot({ path: '/home/claude/work/shots12/hdr/watch-rated-1v1.png' });
    ok(pg.errs.length === 0, '1v1 rated: no page errors ' + pg.errs.join('|')); await ctx.close();
  }
  { // the plain 2-player online game: a viewer enters with no colour
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9097'; try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: 'light' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'viewer', name: 'viewer' })); } catch (e) { } });
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL); await pg.waitForTimeout(1800);
    await pg.evaluate(() => window.__hc.watchRoom('R4')); await pg.waitForTimeout(2200);
    ok(await pg.evaluate(() => { const S = window.__hc.S(); return S.mode === 'online' && S.online && !S.online.color; }), '1v1: the viewer is in the online game with no colour');
    const tools = await pg.evaluate(() => [...document.querySelectorAll('.rail .rb, #rail .rb')].map(b => (b.getAttribute('data-a') || b.getAttribute('data-act') || b.textContent).trim()));
    ok(tools.length > 0 && tools.every(t => !/resign|draw|استسلام|تعادل/.test(t)), '1v1: no resign, no draw: ' + tools.join());
    await pg.waitForSelector('#evalbar.on', { timeout: 20000 }).catch(() => { });
    const bar = () => pg.evaluate(() => { const b = document.querySelector('#evalbar'); return { on: b.classList.contains('on') && getComputedStyle(b).display !== 'none', n: document.querySelector('#evnum').textContent, over: document.documentElement.scrollWidth - innerWidth }; });
    let b1 = await bar(); ok(b1.on && /\d/.test(b1.n) && b1.over <= 0, '1v1: the viewer sees the engine bar ' + JSON.stringify(b1));
    await pg.screenshot({ path: '/home/claude/work/shots12/hdr/watch-1v1.png' });
    ok(await pg.evaluate(() => document.querySelector('#hdrName').textContent === 'مشاهدة'), '1v1: the header says watching');
    await pg.click('#rail .rb[data-a=wbar], #rail .rb[data-act=wbar]'); await pg.waitForTimeout(600);
    ok(!(await bar()).on, '1v1: the switch hides it');
    await pg.click('#rail .rb[data-a=wbar], #rail .rb[data-act=wbar]'); await pg.waitForTimeout(600);
    ok((await bar()).on, '1v1: and shows it again');
    ok(pg.errs.length === 0, '1v1: no page errors ' + pg.errs.join('|'));
    await ctx.close();
  }
  await br.close(); await db.close();
  console.log(fails ? 'FAILS ' + fails : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
