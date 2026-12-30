/* two people, one room, from the link: the board follows the room (not the header choice), moves cross both ways, and a refresh or a trip away does not lose the game */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL_ = process.env.URL || 'http://localhost:8765/index.html';
const MP = +(process.env.MP || 9172);
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const db = await mock.create(MP, { halfchess: { rooms: {} } });
  const br = await chromium.launch();
  async function person(user, hdr) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([u, mp, h]) => {
      window.__HC_DB = 'http://localhost:' + mp;
      try { localStorage.setItem('hc_acct', JSON.stringify({ key: u, name: u })); if (!sessionStorage.getItem('seeded')) { localStorage.setItem('hc_hb', h); sessionStorage.setItem('seeded', '1'); } } catch (e) { }
      window.__hidden = false;
      Object.defineProperty(document, 'visibilityState', { get: () => window.__hidden ? 'hidden' : 'visible', configurable: true });
      Object.defineProperty(document, 'hidden', { get: () => window.__hidden, configurable: true });
    }, [user, MP, hdr]);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    return pg;
  }
  const game = pg => pg.evaluate(() => { const S = window.__hc.S(); return S && { v: S.v, mode: S.mode, n: S.game.moves.length, mv: S.game.moves.join(' '), col: S.online && S.online.color }; });
  const ready = pg => pg.waitForFunction(() => window.__hc && window.__hc.S && window.__hc.S() && window.__hc.S().mode === 'online', null, { timeout: 12000 });
  const count = (pg, n) => pg.waitForFunction(k => window.__hc && window.__hc.S && window.__hc.S() && window.__hc.S().game.moves.length === k, n, { timeout: 8000 }).then(() => true, () => false);
  async function play(pg, uci) {
    const F = await pg.evaluate(() => window.__hc.S().v === 'f' ? 8 : 4);
    for (const sq of [uci.slice(0, 2), uci.slice(2, 4)]) {
      const i = (parseInt(sq.slice(1), 10) - 1) * F + (sq.charCodeAt(0) - 97);
      const r = await pg.evaluate(i => { const el = document.querySelector('#game .sqs').children[i]; el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, i);
      await pg.mouse.click(r.x, r.y); await pg.waitForTimeout(120);
    }
  }
  for (const [bd, hdr, moves] of [['f', 'h', ['e2e4', 'e7e5', 'g1f3', 'b8c6']], [null, 'f', ['b2b3', 'b7b6', 'c2c3', 'c7c6']]]) {
    const code = bd ? 'EIGHT' : 'HALF1', tag = bd ? '8x8 (header on 4x8)' : '4x8 (header on 8x8)';
    console.log('=== ' + tag);
    db.put('halfchess/rooms/' + code, Object.assign({ v: 1, created: Date.now(), mv: '', tc: { base: 300, inc: 0 }, w: { id: 'u:host', name: 'host' } }, bd ? { bd } : {}));
    const host = await person('host', hdr), guest = await person('guest', hdr);
    await host.goto(URL_ + '#r=' + code); await ready(host);
    await guest.goto(URL_ + '#r=' + code); await ready(guest);
    const a = await game(host), b = await game(guest);
    ok(a.v === (bd || 'h') && b.v === (bd || 'h'), tag + ': the board is the room\'s ' + a.v + '/' + b.v);
    ok(a.col === 1 && b.col === -1, tag + ': host white, guest black');
    await guest.waitForTimeout(600);
    await play(host, moves[0]); ok(await count(host, 1) && await count(guest, 1), tag + ': white\'s move reaches black');
    await play(guest, moves[1]); ok(await count(guest, 2) && await count(host, 2), tag + ': black\'s move reaches white');
    await guest.reload(); await ready(guest);
    ok(await count(guest, 2), tag + ': after a refresh black is back in the game with both moves');
    ok((await game(guest)).col === -1, tag + ': and still black');
    await guest.waitForTimeout(600);
    /* black goes to another app; white moves; black comes back */
    await guest.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event('visibilitychange')); });
    await play(host, moves[2]); await count(host, 3);
    await guest.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event('visibilitychange')); });
    ok(await count(guest, 3), tag + ': black sees the move made while away');
    await guest.waitForTimeout(400);
    await play(guest, moves[3]); ok(await count(host, 4), tag + ': and can answer it');
    ok((await game(host)).mv === (await game(guest)).mv, tag + ': both have the same moves: ' + (await game(host)).mv);
    ok(!host.errs.length && !guest.errs.length, tag + ': no page errors ' + JSON.stringify(host.errs.concat(guest.errs).slice(0, 2)));
    await host.context().close(); await guest.context().close();
  }
  await br.close(); db.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.split('\n')[0]); process.exit(1); });
