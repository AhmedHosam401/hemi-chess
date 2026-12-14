/* draw by agreement in a duo room: two players (one per team) + two computers' absence */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const now = Date.now(), MV = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7';
  const db = await mock.create(9154, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r, t) => ({ id: 'u:' + id, name, k: id, r, t });
  const mk = (code, hb) => db.put('halfchess/duo/' + code, Object.assign({ v: 1, bd: 'f', created: now - 99999, n: 4, k: 1, tm: 'r', tc: { base: 300, inc: 0 }, go: now - 60000, mv: MV, p: { 0: pm('sara', 'Sara', 1310, 1), 1: pm('laila', 'Laila', 1240, 1), 2: pm('ahmed', 'Ahmed', 1380, 2), 3: pm('omar', 'Omar', 1180, 2) } }, hb ? { hb: true } : {}));
  mk('DR1'); mk('DR2');
  const br = await chromium.launch();
  async function user(key, code) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([k, mp]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: k, name: k })); } catch (e) {} }, [key, 9154]);
    const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
    await pg.goto('http://localhost:8765/index.html#d=' + code); await pg.waitForTimeout(2200);
    return pg;
  }
  // everyone has to agree: sara(0) offers; laila(1) + omar(3) + ahmed(2) answer
  const sara = await user('sara', 'DR1'), laila = await user('laila', 'DR1'), ahmed = await user('ahmed', 'DR1'), omar = await user('omar', 'DR1');
  await sara.click('#dRail [data-d=draw]'); await sara.waitForTimeout(400);
  const dlg = await sara.$$eval('.dlg button, .modal button, dialog button', bs => bs.map(b => b.textContent.trim()));
  ok(dlg.some(t => /اعرض تعادل/.test(t)), 'offer dialog shows: ' + dlg.join('/'));
  await sara.click('text=اعرض تعادل'); await sara.waitForTimeout(900);
  const dw = db.get('halfchess/duo/DR1/dw'); ok(dw && dw.by === 0 && dw.ply === 10 && dw.ok && dw.ok[0], 'offer stored: ' + JSON.stringify(dw));
  const ban = await ahmed.$eval('#dBanners', e => e.textContent); ok(/اقبل التعادل/.test(ban), 'others see the banner: ' + ban.trim().slice(0, 60));
  await laila.click('#dBanners [data-d=dwyes]'); await ahmed.click('#dBanners [data-d=dwyes]'); await sara.waitForTimeout(700);
  ok(!db.get('halfchess/duo/DR1/res'), 'not over until everybody agrees');
  await omar.click('#dBanners [data-d=dwyes]'); await sara.waitForTimeout(1500);
  const res = db.get('halfchess/duo/DR1/res'); ok(res && res.r === '1/2-1/2' && res.why === 'agreed', 'all agreed -> draw: ' + JSON.stringify(res));
  const over = await sara.$eval('#dBanners', e => e.textContent); ok(/تعادل/.test(over) && /اتفاق/.test(over), 'result banner: ' + over.trim().slice(0, 80));
  // decline
  const s2 = await user('sara', 'DR2'), o2 = await user('omar', 'DR2');
  await s2.click('#dRail [data-d=draw]'); await s2.click('text=اعرض تعادل'); await s2.waitForTimeout(900);
  await o2.click('#dBanners [data-d=dwno]'); await s2.waitForTimeout(1500);
  ok(!db.get('halfchess/duo/DR2/res'), 'a no keeps the game going'); ok(!db.get('halfchess/duo/DR2/dw'), 'the declined offer is cleared');
  await br.close(); db.close && db.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
