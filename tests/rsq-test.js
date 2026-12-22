/* 19 Dec: the player profile card: avatar, name, (rating) | relation, games / wins / losses, «الكل | مبارياتنا», the last 5 games with a result pill and the rating change, the folded full stats */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const MP = +(process.env.MP || 9161), THEME = process.env.THEME || 'light';
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
(async () => {
  const now = Date.now(), DAY = 864e5;
  const ent = (i, o) => Object.assign({ ts: now - i * DAY, k: 'on', w: 'Alice', b: 'Sara', r: '1-0', why: 'resign', mv: 'e2e3 e7e6', c: 1 }, o);
  const arc = {}, sara = {}, ali = {};
  /* Sara's own games (7 wins, 5 losses = 12) and Alice's games against Sara */
  for (let i = 0; i < 12; i++) sara['S' + (2222 + i)] = ent(i + 1, { w: 'Sara', b: 'Bob', c: 1, r: i < 7 ? '1-0' : '0-1', o: 'bob', d: i < 7 ? 8 : -6, tc: { base: 180, inc: 2 }, bd: i % 2 ? 'f' : undefined });
  const us = [['1-0', 1, 8, undefined, { base: 180, inc: 2 }], ['0-1', 1, -6, 'f', { base: 600, inc: 5 }], ['1-0', 1, 12, undefined, { base: 60, inc: 0 }], ['1/2-1/2', 1, 0, 'f', { base: 180, inc: 2 }], ['1-0', 1, 5, undefined, { base: 1800, inc: 0 }], ['0-1', -1, 3, undefined, { base: 180, inc: 0 }], ['1-0', 1, 4, undefined, { base: 180, inc: 0 }]];
  us.forEach((x, i) => { ali['A' + (3333 + i)] = ent(i + 1, { w: 'Alice', b: 'Sara', r: x[0], c: x[1], d: x[2], bd: x[3], tc: x[4], o: 'sara' }); });
  ali['A9999'] = ent(20, { o: 'bob', w: 'Alice', b: 'Bob', d: 7, tc: { base: 180, inc: 2 } });
  const dg = (i, r, mt, rc, tc) => ({ ts: now - i * 36e5, k: 'duo', rc, bd: 'f', nm: 'Alice|Sara|Omar|Bob', sd: 0, r, mt, tc });
  ali['D1AAA'] = dg(1, '1-0', '1', 'RMAAA', { base: 300, inc: 5 }); ali['D2AAA'] = dg(2, '0-1', '1', 'RMBBB', { base: 180, inc: 2 }); ali['D3AAA'] = dg(3, '1/2-1/2', '1', 'RMCCC', { base: 600, inc: 0 });
  const rk = (r, g) => ({ n: 'Sara', r, g, w: 7, d: 0, l: 5, p: r });
  const db = await mock.create(MP, { halfchess: { users: { sara: { name: 'Sara', created: now - 90 * DAY, stats: { w: 7, d: 0, l: 5 } }, alice: { name: 'Alice', created: now - 9 * DAY, stats: { w: 3, d: 1, l: 2 } } }, rank: { blitz: { sara: rk(1400, 12) } }, rankf: {}, archive: { sara, alice: ali }, friends: { alice: { sara: { n: 'Sara', ts: now } } } } });
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
  await ctx.addInitScript(([mp, th]) => { window.__HC_DB = 'http://localhost:' + mp; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); localStorage.setItem('hc_acct', JSON.stringify({ key: 'alice', name: 'Alice', created: Date.now() - 9 * 864e5 })); }, [MP, THEME]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.duoLobby, null, { timeout: 15000 });

  await pg.evaluate(() => window.__hc.duoLobby('f')); await pg.waitForSelector('#mmGames .mmrow', { timeout: 10000 }).catch(() => { });
  await pg.waitForTimeout(500);
  const rows = await pg.$$eval('#mmGames .mmrow', rs => rs.map(r => { const q = r.querySelector('.rsq'); const b = r.getBoundingClientRect(); return { sq: q ? q.textContent.trim() : null, cls: q ? q.className : null, w: q ? Math.round(q.getBoundingClientRect().width) : 0, rad: q ? getComputedStyle(q).borderRadius : '', t: r.innerText.replace(/\s+/g, ' ').trim(), h: Math.round(b.height) }; }));
  console.log(JSON.stringify(rows));
  ok(rows.length === 3, '3 games listed');
  ok(rows.map(r => r.sq).join(',') === '+,\u2212,=', 'signs + − = : ' + rows.map(r => r.sq).join(','));
  ok(rows.every(r => r.w === 58 && r.rad === '18px'), 'the square is 58x58 with radius 18');
  ok(/win/.test(rows[0].cls) && /loss/.test(rows[1].cls) && /draw/.test(rows[2].cls), 'the three colours: ' + rows.map(r => r.cls).join(' | '));
  ok(/Omar/.test(rows[0].t) && /5 .{1,3}\+ 5/.test(rows[0].t) && /الثنائي/.test(rows[0].t), 'names, the game type and the time are in the row: ' + rows[0].t);
  await pg.screenshot({ path: '/home/claude/work/shots12/rsq-' + THEME + '.png' });
  /* My games list: the same square (Alice's online games against Sara: win, loss, win, draw, ...) */
  const pg2 = await ctx.newPage(); await pg2.goto('http://localhost:8765/index.html'); await pg2.evaluate(() => localStorage.removeItem('hc_view')); await pg2.reload(); await pg2.waitForSelector('[data-tab=more]', { state: 'visible', timeout: 15000 });
  await pg2.click('[data-tab=more]'); await pg2.click('[data-act=go-games]'); await pg2.waitForSelector('#gmList .hrow', { timeout: 10000 }); await pg2.waitForTimeout(800);
  const gl = await pg2.$$eval('#gmList .hrow', rs => rs.slice(0, 5).map(r => { const q = r.querySelector('.rsq'); return q ? q.textContent.trim() + ':' + q.className.replace('rsq ', '') + ':' + Math.round(q.getBoundingClientRect().width) : 'none:' + (r.querySelector('.res') || { textContent: '' }).textContent; }));
  console.log(JSON.stringify(gl));
  ok(gl.length >= 4 && gl.slice(0, 4).join('|') === '+:win:44|\u2212:loss:44|+:win:44|=:draw:44', 'my games list shows the squares: ' + gl.join('|'));
  await pg2.screenshot({ path: '/home/claude/work/shots12/rsq-games-' + THEME + '.png' });
  await br.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
