/* draw by agreement in an 8x8 alliance room: four humans; and one human with three computers */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const { execSync } = require('child_process');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const gen = JSON.parse(execSync('node genal.js 44 7').toString()), MV = gen.mv, N = gen.n, now = Date.now();
  const db = await mock.create(9155, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r) => ({ id: 'u:' + id, name, k: id, r });
  const bot = (lv) => ({ id: 'bot:' + lv, name: 'Computer', k: 'bot', r: 1200 });
  const stamps = Object.fromEntries(Array.from({ length: N }, (_, i) => [i, now - 59000 + i * 1200]));
  const mk = (code, p) => db.put('halfchess/quad/' + code, { v: 1, bd: 't', created: now - 99999, tc: { base: 300, inc: 0 }, go: now - 60000, mv: MV, t: stamps, p });
  mk('QD1', { 0: pm('ahmed', 'Ahmed', 1380), 1: pm('sara', 'Sara', 1390), 2: pm('mohamed', 'Mohamed', 1425), 3: pm('youssef', 'Youssef', 1350) });
  mk('QD2', { 0: pm('ahmed', 'Ahmed', 1380), 1: pm('sara', 'Sara', 1390), 2: pm('mohamed', 'Mohamed', 1425), 3: pm('youssef', 'Youssef', 1350) });
  mk('QD3', { 0: pm('ahmed', 'Ahmed', 1380), 1: bot(3), 2: bot(3), 3: bot(3) });
  const br = await chromium.launch();
  async function user(key, code) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([k, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: k, name: k })); } catch (e) {} }, [key, 9155]);
    const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
    await pg.goto('http://localhost:8765/index.html#q=' + code); await pg.waitForTimeout(2500);
    return pg;
  }
  const A = await user('ahmed', 'QD1'), S = await user('sara', 'QD1'), M = await user('mohamed', 'QD1'), Y = await user('youssef', 'QD1');
  ok(await A.$('#qRail [data-q=draw]:not([disabled])') !== null, 'the draw button is on and enabled');
  const names = await A.$$eval('#qRail .rb span', e => e.map(x => x.textContent.trim()).join(' | ')); ok(/استسلام \| تعادل \| اقلب/.test(names), 'rail order (right to left): ' + names);
  await A.click('#qRail [data-q=draw]'); await A.waitForTimeout(500);
  await A.click('text=اعرض تعادل'); await A.waitForTimeout(900);
  const dw = db.get('halfchess/quad/QD1/dw'); ok(dw && dw.by === 0 && dw.ply === N && dw.ok && dw.ok[0], 'offer stored: ' + JSON.stringify(dw));
  const ban = await M.$eval('#qBanners', e => e.textContent); ok(/اقبل التعادل/.test(ban), 'others see the banner: ' + ban.trim().slice(0, 60));
  await S.click('#qBanners [data-q=dwyes]'); await M.click('#qBanners [data-q=dwyes]'); await A.waitForTimeout(900);
  ok(!db.get('halfchess/quad/QD1/res'), 'not over until all four agree');
  await Y.click('#qBanners [data-q=dwyes]'); await A.waitForTimeout(3200);
  const res = db.get('halfchess/quad/QD1/res'); ok(res && res.w === -1 && res.why === 'agreed', 'all agreed -> draw: ' + JSON.stringify(res));
  const mv = db.get('halfchess/quad/QD1/mv'); ok(/ !\dd$/.test(mv), 'record ends with a draw token: ' + mv.slice(-12));
  for (const [nm, pg] of [['A', A], ['S', S], ['M', M], ['Y', Y]]) { const t = await pg.$eval('#qBanners', e => e.textContent); ok(/اللعبة خلصت/.test(t), nm + ' sees the game over'); }
  const lab = await A.$eval('#qPlayers', e => e.textContent); ok(/اتفاق على التعادل/.test(lab), 'results say agreed draw: ' + lab.trim().slice(0, 70));
  // decline
  const A2 = await user('ahmed', 'QD2'), S2 = await user('sara', 'QD2');
  await A2.click('#qRail [data-q=draw]'); await A2.click('text=اعرض تعادل'); await A2.waitForTimeout(900);
  await S2.click('#qBanners [data-q=dwno]'); await A2.waitForTimeout(1500);
  ok(!db.get('halfchess/quad/QD2/res'), 'a no keeps the game going'); ok(!db.get('halfchess/quad/QD2/dw'), 'the declined offer is cleared');
  // computers: they answer by themselves (a long game, not ahead -> yes)
  const A3 = await user('ahmed', 'QD3');
  await A3.click('#qRail [data-q=draw]'); await A3.click('text=اعرض تعادل'); await A3.waitForTimeout(2500);
  const r3 = db.get('halfchess/quad/QD3/res'), dw3 = db.get('halfchess/quad/QD3/dw'); ok((r3 && r3.why === 'agreed') || !dw3, 'computers: ' + JSON.stringify(r3) + ' dw=' + JSON.stringify(dw3));
  await br.close(); db.close && db.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
