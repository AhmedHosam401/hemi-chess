/* screenshots of the current screens at 360x800 (light, Arabic) to compare with the 12 Dec references.
   usage: node shots12.js [name ...]   (no names = all)   env: THEME=dark  DSF=1 */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const THEME = process.env.THEME || 'light', DSF = +(process.env.DSF || 1), OUT = process.env.OUT || '/home/claude/work/shots12/cur-';
const MP = +(process.env.MP || 9150);
const only = process.argv.slice(2);
(async () => {
  const now = Date.now();
  const db = await mock.create(MP, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r, extra) => Object.assign({ id: 'u:' + id, name, k: id, r }, extra || {});
  const four = (t) => ({ 0: pm('sara', 'Sara', 1310, { t: 1 }), 1: pm('laila', 'Laila', 1240, { t: 1 }), 2: pm('ahmed', 'Ahmed', 1380, { t: 2 }), 3: pm('omar', 'Omar', 1180, { t: 2 }) });
  const MV = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7';
  const rooms = {
    'halfchess/duo/D8F': { v: 1, bd: 'f', created: now - 99999, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 60000, mv: MV, p: four() },
    'halfchess/duo/D4H': { v: 1, bd: 'h', created: now - 99999, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'e2e3 e7e6 f2f3 f7f6', p: four() },
    'halfchess/duo/D8A': { v: 1, bd: 'f', created: now - 99999, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 60000, mv: MV + ' f1e1 b7b5 a4b3 d7d6', res: { r: '1/2-1/2', why: 'agreed' }, p: four() },
    'halfchess/duo/D4A': { v: 1, bd: 'h', created: now - 99999, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'e2e3 e7e6 f2f3 f7f6 g2g3 g7g6 h2h3 h7h6', res: { r: '1/2-1/2', why: 'agreed' }, p: four() },
    'halfchess/duo/HB8': { v: 1, bd: 'f', created: now - 99999, n: 4, k: 1, tm: 'r', hb: true, hbt: { 10: 'n' }, tc: { base: 300, inc: 0 }, go: now - 60000, mv: MV, p: four() },
    'halfchess/duo/HB4': { v: 1, bd: 'h', created: now - 99999, n: 4, k: 1, tm: 'r', hb: true, hbt: { 2: 'n' }, tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'e2e3 e7e6', p: four() },
    'halfchess/duo/DWAIT': { v: 1, bd: 'f', created: now - 5000, n: 4, k: 1, tm: 'rand', tc: { base: 300, inc: 0 }, p: { 0: pm('ahmed', 'Ahmed', 1380, { t: 1 }), 1: pm('sara', 'Sara', 1310, { t: 2 }) } },
    'halfchess/quad/AL8': { v: 1, bd: 't', created: now - 99999, tc: { base: 300, inc: 0 }, go: now - 60000, mv: 'b2b4 b7b6 f2f4 g8f6 c2c4 d7d6 h2h4 e8d7 b1c3 d8e8 g1f3 f6g4 c4c5 b6c5 h1h2 h7h5 a1b1 c5c4 e2e3 g4h6 c3e4 c8b7 f3d4 g7g6 e4d6 c7d6 g2g3 e7e6 b1a1 b7e4 e1e2 f8e7 a2a3 e4c2 f1h3 g6g5 d1e1 c2d1 e2d1 g5g4 e1f2 b8c6 d1e1 g4h3', t: Object.fromEntries(Array.from({ length: 44 }, (_, i) => [i, now - 59000 + i * 1200])), p: { 0: pm('ahmed', 'Ahmed', 1380), 1: pm('sara', 'Sara', 1390), 2: pm('mohamed', 'Mohamed', 1425), 3: pm('youssef', 'Youssef', 1350) } },
    'halfchess/quad/AL8O': { v: 1, bd: 't', created: now - 99999, tc: { base: 300, inc: 0 }, go: now - 60000, res: { w: -1, why: 'agreed' }, mv: 'b2b4 b7b6 f2f4 g8f6 c2c4 d7d6 h2h4 e8d7 b1c3 d8e8 g1f3 f6g4 c4c5 b6c5 h1h2 h7h5 a1b1 c5c4 e2e3 g4h6 c3e4 c8b7 f3d4 g7g6 e4d6 c7d6 g2g3 e7e6 b1a1 b7e4 e1e2 f8e7 a2a3 e4c2 f1h3 g6g5 d1e1 c2d1 e2d1 g5g4 e1f2 b8c6 d1e1 g4h3 !0d', t: Object.fromEntries(Array.from({ length: 44 }, (_, i) => [i, now - 59000 + i * 1200])), p: { 0: pm('ahmed', 'Ahmed', 1380), 1: pm('sara', 'Sara', 1390), 2: pm('mohamed', 'Mohamed', 1425), 3: pm('youssef', 'Youssef', 1350) } },
    'halfchess/cc/CC8': { v: 2, created: now - 99999, seed: 77, sw: 1, n: 4, tc: { base: 300, inc: 0 }, mv: '', go: now - 60000, p: four() },
    'halfchess/cc/CC4': { v: 2, bd: 'ch', created: now - 99999, seed: 78, sw: 1, n: 4, tc: { base: 300, inc: 0 }, mv: '', go: now - 60000, p: four() },
    'halfchess/cc/CC2': { v: 2, created: now - 99999, seed: 79, sw: 1, tc: { base: 300, inc: 0 }, mv: '', go: now - 60000, p: { 0: pm('ahmed', 'Ahmed', 1380), 1: pm('sara', 'Sara', 1410) } }
  };
  for (const k in rooms) db.put(k, rooms[k]);
  const br = await chromium.launch();
  async function open(vp, hash, after) {
    const ctx = await br.newContext({ viewport: vp || { width: 360, height: 800 }, deviceScaleFactor: DSF, serviceWorkers: 'block' });
    await ctx.addInitScript(([t, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_settings', JSON.stringify({ theme: t, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'ahmed', name: 'Ahmed' })); } catch (e) { } }, [THEME, MP]);
    const pg = await ctx.newPage(); pg.errs = [];
    pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL + (hash || '')); await pg.waitForTimeout(1800);
    if (after) await after(pg);
    return [ctx, pg];
  }
  const S = {
    'duel-8x8': [null, async pg => { await pg.evaluate(() => { window.__hc.enter({ mode: 'cpu', v: 'f', level: 3, humanColor: 1, flipped: false, tc: { base: 300, inc: 0 }, names: { w: 'Ahmed', b: 'Computer' } }, ['e2e4','e7e5','g1f3','b8c6','f1b5','a7a6','b5c6','d7c6','f3e5','d8d4','e5c6','d4e4','d1e2','e4e2','e1e2','b7c6','h2h3','c8e6']); }); await pg.waitForTimeout(500); }],
    'duel-4x8': [null, async pg => { await pg.evaluate(() => { window.__hc.enter({ mode: 'cpu', v: 'h', level: 3, humanColor: 1, flipped: false, tc: { base: 300, inc: 0 }, names: { w: 'Ahmed', b: 'Computer' } }, ['e2e4','e7e5','g1f3','b8c6','f1b5','a7a6','b5c6','d7c6','f3e5','d8d4','e5c6','d4e4','d1e2','e4e2','e1e2','b7c6','h2h3','c8e6']); }); await pg.waitForTimeout(500); }],
    'duo-8x8': ['#d=D8F'], 'duo-4x8': ['#d=D4H'], 'hb-8x8': ['#d=HB8'], 'hb-4x8': ['#d=HB4'], 'room-duo': ['#d=DWAIT'],
    'alliance-8x8': ['#q=AL8'], 'alliance-over': ['#q=AL8O'], 'cards-8x8': ['#c=CC8'], 'cards-4x8': ['#c=CC4'], 'cards-2p': ['#c=CC2'],
    'review-8x8': [null, async pg => { await pg.evaluate(() => { const mv = ['e2e4','e7e5','g1f3','b8c6','f1b5','a7a6','b5a4','g8f6','e1g1','f8e7','f1e1','b7b5','a4b3','d7d6','c2c3','e8g8','h2h3','c6a5','b3c2','c7c5','d2d4','d8c7','b1d2','c5d4']; window.__hc.varFns.openReview({ id: 1, ts: Date.now(), mode: 'cpu', level: 3, names: { w: 'Ahmed', b: 'Mohamed' }, me: 1, moves: mv, result: '1/2-1/2', reason: 'draw', tc: { base: 300, inc: 0 }, review: null, v: 'f' }); }); await pg.waitForTimeout(1200); await pg.evaluate(() => { const b = document.querySelector('#rail [data-act=ana]'); if (b && !document.querySelector('#rail .rb.on')) b.click(); }); await pg.waitForTimeout(3500); }],
    'rvscr-8x8': [null, async pg => { await pg.evaluate(() => { const mv = ['e2e4','e7e5','g1f3','b8c6','f1b5','a7a6','b5a4','g8f6','e1g1','f8e7','f1e1','b7b5','a4b3','d7d6','c2c3','e8g8','h2h3','c6a5','b3c2','c7c5','d2d4','d8c7','b1d2','c5d4']; window.__hc.varFns.openReview({ id: 1, ts: Date.now(), mode: 'cpu', level: 3, names: { w: 'Sara', b: 'Omar' }, me: 1, moves: mv, result: '1-0', reason: 'resign', tc: { base: 300, inc: 0 }, review: null, v: 'f' }); }); await pg.waitForSelector('.rvcard .rvtb', { timeout: 90000 }); await pg.waitForTimeout(400); }],
    'ana-clock-8x8': [null, async pg => { await pg.evaluate(() => { const mv = ['e2e4','e7e5','g1f3','b8c6','f1b5','a7a6','b5a4','g8f6','e1g1','f8e7','f1e1','b7b5','a4b3','d7d6','c2c3','e8g8','h2h3','c6a5','b3c2','c7c5','d2d4','d8c7','b1d2','c5d4']; const cl = [300,300,298,297,294,293,289,290,285,284,280,276,271,270,266,265,260,259,252,251,244,243,240,236]; window.__hc.varFns.openReview({ id: 3, ts: Date.now(), mode: 'online', level: 3, names: { w: 'Ahmed', b: 'Mohamed' }, me: 1, moves: mv, result: '1-0', reason: 'resign', tc: { base: 300, inc: 0, cat: 'blitz' }, cl, review: null, v: 'f' }); }); await pg.waitForSelector('#rvPanel .rvtb', { timeout: 120000 }); await pg.click('#rvPanel [data-act=rvana]'); await pg.evaluate(() => window.__hc.goPly(11)); await pg.waitForTimeout(1200); }],
    'rvscr-4x8': [null, async pg => { await pg.evaluate(() => { const mv = ['a2a3','a7a6','b2b3','b7b6','c2c3','c7c6','d2d3','d7d6','a3a4','a6a5','b3b4','b6b5']; window.__hc.varFns.openReview({ id: 2, ts: Date.now(), mode: 'cpu', level: 3, names: { w: 'Ahmed Hossam Eldin', b: 'Computer' }, me: 1, moves: mv, result: '1/2-1/2', reason: 'repetition', tc: null, review: null, v: 'h' }); }); await pg.waitForSelector('.rvcard .rvtb', { timeout: 90000 }); await pg.waitForTimeout(400); }],
    'ana-moves-4x8': [null, async pg => { await pg.evaluate(() => { window.__hc.enter({ mode: 'analysis', v: 'h', ana: true }, ['a2a4','a7a5','c1b3','c8b6','b2b3','b7b6','b1c3','b8c6','c3c4','c7c5','a1a2','a8a7']); }); await pg.waitForTimeout(2500); }],
    'duo-ana-8x8': ['#d=D8A', async pg => { await pg.click('#duoGame .rail [data-d=drev]'); await pg.waitForTimeout(500); await pg.click('#dReview [data-d=drvana]'); await pg.waitForTimeout(3500); }],
    'duo-ana-4x8': ['#d=D4A', async pg => { await pg.click('#duoGame .rail [data-d=drev]'); await pg.waitForTimeout(500); await pg.click('#dReview [data-d=drvana]'); await pg.waitForTimeout(3500); }],
    'duo-rvscr-8x8': ['#d=D8A', async pg => { await pg.click('#duoGame .rail [data-d=drev]'); await pg.waitForSelector('#dReview .rvtb', { timeout: 90000 }); await pg.waitForTimeout(400); }],
    'duo-rvscr-4x8': ['#d=D4A', async pg => { await pg.click('#duoGame .rail [data-d=drev]'); await pg.waitForSelector('#dReview .rvtb', { timeout: 90000 }); await pg.waitForTimeout(400); }],
    'alliance-ana': [null, async pg => { await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]'); await pg.click('.bcard[data-board=f] .bgame[data-g=alli]'); await pg.waitForSelector('[data-q=qa-ana]'); await pg.click('[data-q=qa-ana]'); await pg.waitForTimeout(2500); }],
    'alliance-ana-over': ['#q=AL8O', async pg => { await pg.click('#qRail [data-q=qrev]'); await pg.waitForTimeout(500); await pg.click('#qReview [data-q=qrvana]'); await pg.waitForTimeout(3500); }],
    'alliance-rvscr': ['#q=AL8O', async pg => { await pg.click('#qRail [data-q=qrev]'); await pg.waitForSelector('#qReview .rvtb', { timeout: 240000 }); await pg.waitForTimeout(400); }],
    'analysis-8x8': [null, async pg => { await pg.evaluate(() => window.__hc.startAna('f')); await pg.waitForTimeout(800); }],
    'analysis-4x8': [null, async pg => { await pg.evaluate(() => window.__hc.startAna('h')); await pg.waitForTimeout(800); }]
  };
  for (const name of Object.keys(S)) {
    if (only.length && only.indexOf(name) < 0) continue;
    const [hash, after] = S[name];
    let ctx, pg;
    try { [ctx, pg] = await open(null, hash, after); await pg.waitForTimeout(700); await pg.screenshot({ path: OUT + name + '.png', fullPage: true }); const m = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]); console.log(name, 'ok', m.join('x'), pg.errs.slice(0, 2).join(' | ')); }
    catch (e) { console.log(name, 'FAILED', String(e).slice(0, 160)); }
    if (ctx) await ctx.close();
  }
  await br.close(); db.close && db.close(); process.exit(0);
})();
