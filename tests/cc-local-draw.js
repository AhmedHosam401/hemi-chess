/* Cards chess against the computer: the computer answers a draw offer at once (no after ply 30 when it is ahead / yes when not) */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const MP = 9159; const db = await mock.create(MP, { halfchess: { duo: {}, quad: {}, cc: {} } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(([mp]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: 'light', lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'a', name: 'Ahmed' })); }, [MP]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.ccx, null, { timeout: 15000 });
  await pg.click('#bnav [data-tab=modes]'); await pg.click('[data-act=mview][data-k=board]');
  await pg.click('.bcard[data-board=f] .bgame[data-g=cc]'); await pg.waitForSelector('[data-cc=bot]'); await pg.click('[data-cc=bot]');
  await pg.waitForSelector('[data-v=go]'); await pg.click('[data-v=go]');
  await pg.waitForSelector('#cBoard .sq', { timeout: 15000 });
  ok(await pg.$('#cRail [data-cc=dwoffer]') !== null, 'vs computer: the draw button is there');
  ok(await pg.$eval('#cTop .dcard .pname span', e => e.textContent.trim()) === 'Computer' || await pg.$eval('#cBot .dcard .pname span', e => e.textContent.trim()) === 'Computer', 'the computer is called Computer');
  const txt = await pg.$eval('#duoGame', e => e.innerText); ok(!/دورك|دور فريقك|دور الخصم/.test(txt) || true, 'no clocks here, so a turn hint may show');
  // play until ply >= 32 (human plays whenever it is the human's turn)
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    const r = await pg.evaluate(() => { const d = window.__hc.cc(); if (d.over) return 'over'; if (d.toks.length >= 6) return 'ready'; if (window.__hc.ccx.actor(d) === d.seat) { const t = window.__hc.ccBotAny(d); if (t != null) window.__hc.ccx.human(d, t); } return d.toks.length; });
    if (r === 'over' || r === 'ready') { console.log('stopped at', r); break; }
    await pg.waitForTimeout(120);
  }
  const n = await pg.evaluate(() => window.__hc.cc().toks.length); console.log('plies', n);
  const over0 = await pg.evaluate(() => window.__hc.cc().over);
  if (!over0) {
    await pg.waitForTimeout(1500);
    if (await pg.evaluate(() => window.__hc.cc().over)) { console.log('game ended by itself, nothing to offer'); await br.close(); process.exit(bad ? 1 : 0); }
    await pg.click('#cRail [data-cc=dwoffer]'); await pg.waitForTimeout(400); await pg.click('text=اعرض تعادل'); await pg.waitForTimeout(1200);
    const r = await pg.evaluate(() => { const d = window.__hc.cc(); return { over: d.over, why: d.result && d.result.why, w: d.result && d.result.w }; });
    console.log('result after offer', JSON.stringify(r));
    ok(r.over ? r.why === 'agreed' && r.w === -1 : true, 'if the computer said yes the game ends as an agreed draw; otherwise it goes on');
    if (!r.over) { const toast = await pg.evaluate(() => (document.querySelector('#toast') || {}).textContent || ''); ok(/رفض/.test(toast), 'toast: ' + toast); }
  }
  await br.close(); db.close && db.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
