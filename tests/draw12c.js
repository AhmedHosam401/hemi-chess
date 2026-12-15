/* draw by agreement + a played position in Cards chess: four humans (8x8), two humans (4x8, 2 players), one human vs the computer */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
const SHOT = process.env.SHOT || '', THEME = process.env.THEME || 'light';
(async () => {
  const now = Date.now(), MP = 9156;
  const db = await mock.create(MP, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const pm = (id, name, r, t) => ({ id: 'u:' + id, name, k: id, r, t });
  const four = () => ({ 0: pm('ahmed', 'Ahmed', 1380, 1), 1: pm('sara', 'Sara', 1390, 1), 2: pm('mohamed', 'Mohamed', 1425, 2), 3: pm('youssef', 'Youssef', 1350, 2) });
  const mk = (code, extra) => db.put('halfchess/cc/' + code, Object.assign({ v: 2, created: now - 99999, seed: 77, sw: 1, tc: { base: 300, inc: 0 }, mv: '', go: now - 60000 }, extra));
  mk('C1', { n: 4, p: four() }); mk('C2', { n: 4, p: four() }); mk('C4', { n: 4, bd: 'ch', p: four() });
  mk('C3', { p: { 0: pm('ahmed', 'Ahmed', 1380), 1: pm('sara', 'Sara', 1410) } });
  const br = await chromium.launch();
  async function user(key, code, vp) {
    const ctx = await br.newContext({ viewport: vp || { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([k, mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; try { localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: k, name: k })); } catch (e) {} }, [key, MP, THEME]);
    const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
    await pg.goto('http://localhost:8765/index.html#c=' + code); await pg.waitForFunction(() => window.__hc && window.__hc.cc && window.__hc.cc() && window.__hc.cc().S, null, { timeout: 15000 });
    return pg;
  }
  // play n plies: whoever has to act (seat) plays a legal token
  async function play(pages, n) {
    for (let i = 0; i < n; i++) {
      let done = false;
      for (const pg of pages) {
        const r = await pg.evaluate(() => { const d = window.__hc.cc(); if (d.over) return 'over'; if (window.__hc.ccx.actor(d) !== d.seat) return null; const t = window.__hc.ccBotAny(d); if (t == null) return 'none'; window.__hc.ccx.human(d, t); return t; });
        if (r) { done = true; break; }
      }
      if (!done) await pages[0].waitForTimeout(150); else await pages[0].waitForTimeout(110);
    }
  }
  const mvOf = (c) => db.get('halfchess/cc/' + c + '/mv') || '';
  // ---- 4 humans, 8x8
  const P = [await user('ahmed', 'C1'), await user('sara', 'C1'), await user('mohamed', 'C1'), await user('youssef', 'C1')];
  await play(P, 30); await P[0].waitForTimeout(500);
  const n1 = mvOf('C1').trim().split(/\s+/).length; ok(n1 >= 20, 'played ' + n1 + ' tokens');
  const mvTxt = await P[0].$eval('#cMoves', e => e.innerText.replace(/\s+/g, ' ').trim()); ok(/1\./.test(mvTxt), 'moves box: ' + mvTxt.slice(0, 50));
  const rail = await P[0].$$eval('#cRail .rb span', e => e.map(x => x.textContent.trim()).join(' | ')); ok(/استسلام \| تعادل \| اقلب/.test(rail), 'rail order: ' + rail);
  ok(await P[0].$('#cRail [data-cc=dwoffer]:not([disabled])') !== null, 'draw button enabled');
  const fl = await P[0].evaluate(() => { const b = window.__hc.cc().manualFlip; return !!b; }); await P[0].click('#cRail [data-cc=flip]'); await P[0].waitForTimeout(300);
  ok(await P[0].evaluate(() => window.__hc.cc().manualFlip) === !fl, 'a player can flip the board'); await P[0].click('#cRail [data-cc=flip]'); await P[0].waitForTimeout(200);
  if (SHOT) await P[0].screenshot({ path: SHOT + '-8x8.png', fullPage: true });
  await P[0].click('#cRail [data-cc=dwoffer]'); await P[0].waitForTimeout(500); await P[0].click('text=اعرض تعادل'); await P[0].waitForTimeout(900);
  const dw = db.get('halfchess/cc/C1/dw'); ok(dw && dw.by === 0 && dw.ok && dw.ok[0], 'offer stored: ' + JSON.stringify(dw));
  const ban = await P[2].$eval('#cBanners', e => e.textContent); ok(/اقبل التعادل/.test(ban), 'others see the banner: ' + ban.trim().slice(0, 50));
  await P[1].click('#cBanners [data-cc=dwyes]'); await P[2].click('#cBanners [data-cc=dwyes]'); await P[0].waitForTimeout(900);
  ok(!db.get('halfchess/cc/C1/res'), 'not over until all four agree');
  await P[3].click('#cBanners [data-cc=dwyes]'); await P[0].waitForTimeout(3200);
  const res = db.get('halfchess/cc/C1/res'); ok(res && res.w === -1 && res.why === 'agreed', 'all agreed -> draw: ' + JSON.stringify(res));
  for (const [i, pg] of P.entries()) { const o = await pg.evaluate(() => window.__hc.cc().over); ok(o, 'client ' + i + ' sees the game over'); }
  const t0 = await P[0].$eval('#cBanners', e => e.textContent); ok(/تعادل/.test(t0), 'result banner: ' + t0.trim().slice(0, 60));
  if (SHOT) await P[0].screenshot({ path: SHOT + '-8x8-over.png', fullPage: true });
  // ---- decline
  const Q = [await user('ahmed', 'C2'), await user('sara', 'C2'), await user('mohamed', 'C2'), await user('youssef', 'C2')];
  await play(Q, 12);
  await Q[0].click('#cRail [data-cc=dwoffer]'); await Q[0].waitForTimeout(400); await Q[0].click('text=اعرض تعادل'); await Q[0].waitForTimeout(900);
  await Q[1].click('#cBanners [data-cc=dwno]'); await Q[0].waitForTimeout(1500);
  ok(!db.get('halfchess/cc/C2/res'), 'a no keeps the game going'); ok(!db.get('halfchess/cc/C2/dw'), 'the declined offer is cleared');
  // ---- 4x8, populated
  const R = [await user('ahmed', 'C4'), await user('sara', 'C4'), await user('mohamed', 'C4'), await user('youssef', 'C4')];
  await play(R, 40); await R[0].waitForTimeout(500);
  if (SHOT) await R[0].screenshot({ path: SHOT + '-4x8.png', fullPage: true });
  // ---- 2 players
  const T = [await user('ahmed', 'C3'), await user('sara', 'C3')];
  await play(T, 30); await T[0].waitForTimeout(400);
  if (SHOT) await T[0].screenshot({ path: SHOT + '-2p.png', fullPage: true });
  await T[0].click('#cRail [data-cc=dwoffer]'); await T[0].waitForTimeout(400); await T[0].click('text=اعرض تعادل'); await T[0].waitForTimeout(900);
  const bn = await T[1].$eval('#cBanners', e => e.textContent); ok(/اقبل التعادل/.test(bn), '2p: opponent sees the banner');
  await T[1].click('#cBanners [data-cc=dwyes]'); await T[0].waitForTimeout(2500);
  const r3 = db.get('halfchess/cc/C3/res'); ok(r3 && r3.why === 'agreed', '2p agreed: ' + JSON.stringify(r3));
  await br.close(); db.close && db.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
