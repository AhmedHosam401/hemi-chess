/* one person with many tabs of the game open (every invite link opens a new tab): the newest tab must still get into its room */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL_ = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9171);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const db = await mock.create(MP, { halfchess: { quad: {}, mq: {} } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(([mp]) => {
    window.__HC_DB = 'http://localhost:' + mp;
    try { localStorage.setItem('hc_acct', JSON.stringify({ key: 'atmaca', name: 'Atmaca' })); } catch (e) { }
    window.__hidden = false;
    Object.defineProperty(document, 'visibilityState', { get: () => window.__hidden ? 'hidden' : 'visible', configurable: true });
    Object.defineProperty(document, 'hidden', { get: () => window.__hidden, configurable: true });
  }, [MP]);
  const vis = (pg, hidden) => pg.evaluate(h => { window.__hidden = h; document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  const inRoom = (pg, code) => pg.waitForFunction(c => { const D = window.__hc && window.__hc.qx && window.__hc.qx.D(); return D && D.code === c && D.room && D.seat >= 0; }, code, { timeout: 8000 }).then(() => true, () => false);
  const pages = [];
  for (let i = 0; i < 12; i++) {
    const code = 'TAB' + i;
    db.put('halfchess/quad/' + code, { v: 1, bd: 'x', created: Date.now(), tc: { base: 600, inc: 0 }, mv: '', p: { 0: { id: 'u:host', name: 'Host', k: 'host', r: 1200 } } });
    if (pages.length) await vis(pages[pages.length - 1], true);
    const pg = await ctx.newPage(); pages.push(pg); pg.on('pageerror', e => console.log('ERR', String(e))); pg.on('framenavigated', f => { if (f === pg.mainFrame()) pg.navs = (pg.navs || 0) + 1; });
    await pg.goto(URL_ + '#q=' + code, { waitUntil: 'load', timeout: 15000 }).catch(e => console.log('goto', e.message.split('\n')[0]));
    const got = await inRoom(pg, code);
    ok(got, 'tab ' + (i + 1) + ' gets into its room from the link');
    if (!got) break;
  }
  if (pages.length === 12) {
    /* going back to an old tab brings its room up to date */
    await vis(pages[11], true); await vis(pages[0], false);
    db.put('halfchess/quad/TAB0/p/2', { id: 'u:bob', name: 'Bob', k: 'bob', r: 1200 });
    const seen = await pages[0].waitForFunction(() => { const D = window.__hc && window.__hc.qx && window.__hc.qx.D(); return D && D.room && D.room.p && D.room.p[2] && D.room.p[2].name === 'Bob'; }, null, { timeout: 8000 }).then(() => true, () => false);
    ok(seen, 'an old tab catches up when it is opened again');
    if (!seen) console.log(await pages[0].evaluate(() => { const D = window.__hc && window.__hc.qx && window.__hc.qx.D(); return JSON.stringify({ url: location.href, tv: sessionStorage.getItem('hc_tabview'), v: localStorage.getItem('hc_view'), d: D && { code: D.code, seat: D.seat, p: D.room && D.room.p, net: D.net }, home: !document.getElementById('home').hidden, t: (document.getElementById('toast') || {}).textContent }); }));
  }
  await br.close(); db.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
