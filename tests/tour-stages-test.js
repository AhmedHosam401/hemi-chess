// tournaments with more players: two groups + semi-finals (8), knockout with a drawn game (5); results are written straight to the database and the open screen moves the stages on
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const SHOT = process.env.SHOTS || '';
(async () => {
  const db = await mock.create(9190, {});
  let bad = 0; const chk = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) bad++; };
  const br = await chromium.launch(), errs = [];
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route(/googleapis|gstatic|web\.app/, r => r.abort());
  await ctx.addInitScript(() => { window.__HC_DB = 'http://localhost:9190'; if (!localStorage.getItem('hc_acct')) localStorage.setItem('hc_acct', JSON.stringify({ key: 'p0', name: 'هشام' })); });
  const A = await ctx.newPage(); A.on('pageerror', e => errs.push(e.message));
  const names = ['هشام', 'سامي', 'منى', 'كريم', 'ليلى', 'عمر', 'ندى', 'طارق'];
  const make = (code, n, fmt, semi) => {
    const p = {}; for (let i = 0; i < n; i++) p['p' + i] = { n: names[i], at: 1000 + i, r: 1400 - i * 20, d: i };
    return db.put('halfchess/tour/' + code, { v: 1, created: Date.now(), host: 'p0', name: 'تجربة', bd: 'h', rated: false, fmt, days: 0, semi, exp: n, state: 'wait', p });
  };
  const T = code => db.get('halfchess/tour/' + code);
  const matches = code => Object.entries(T(code).m || {}).map(([id, m]) => Object.assign({ id }, m));
  async function play(code, decide) {
    for (let step = 0; step < 60; step++) {
      const t = T(code); if (t.state !== 'run') return;
      const open = matches(code).filter(m => m.b && !m.res).sort((a, b) => a.r - b.r);
      if (open.length) { const m = open[0]; await db.put('halfchess/tour/' + code + '/m/' + m.id, Object.assign({}, t.m[m.id], { res: decide(m), src: 'owner' })); }
      await A.waitForTimeout(250);
    }
  }
  await make('22222', 8, 'groups', true);
  await A.goto('http://localhost:8765/index.html#t=22222'); await A.waitForSelector('#duoMenu [data-t=start]:not([disabled])', { timeout: 10000 });
  chk(true, 'a link opens the tournament');
  await A.click('[data-t=start]'); await A.click('[data-t=startnow]'); await A.waitForSelector('#duoMenu .ttabs');
  chk(matches('22222').length === 12, 'two groups of four: 12 games, got ' + matches('22222').length);
  chk(matches('22222').filter(m => m.g === 'A').length === 6, 'six games in group A');
  await A.click('[data-t=tab][data-k=rank]');
  chk((await A.$$('#duoMenu .ttable')).length === 2, 'two tables');
  if (SHOT) await A.screenshot({ path: SHOT + '/t-groups.png' });
  // the better seed always wins (p0 is the strongest)
  const better = m => (+m.a.slice(1) < +m.b.slice(1) ? '1-0' : '0-1');
  await play('22222', better);
  const all = matches('22222'), s1 = all.find(m => m.id === 'S1'), s2 = all.find(m => m.id === 'S2'), f = all.find(m => m.id === 'F');
  chk(s1 && s2 && f, 'semi-finals and a final were made');
  chk(T('22222').state === 'done', 'groups: finished');
  await A.waitForSelector('.twin', { timeout: 8000 });
  chk((await A.textContent('.twin')).includes('هشام'), 'the strongest player won');
  if (SHOT) await A.screenshot({ path: SHOT + '/t-groups-end.png', fullPage: true });

  await make('33333', 5, 'ko', false);
  await A.evaluate(() => { location.hash = '#t=33333'; }); await A.waitForSelector('#duoMenu [data-t=start]:not([disabled])', { timeout: 10000 });
  await A.click('[data-t=start]'); await A.click('[data-t=startnow]'); await A.waitForSelector('#duoMenu .ttabs');
  chk(matches('33333').filter(m => m.b).length === 1 && matches('33333').length === 4, 'five players: one game and three byes first');
  let drew = false;
  await play('33333', m => { if (!drew && m.s === 'ko' && m.r === 2) { drew = true; return '1/2-1/2'; } return better(m); });
  chk(drew && matches('33333').some(m => m.s === 'tie'), 'a drawn knockout game got a decider');
  chk(T('33333').state === 'done', 'knockout: finished');
  await A.waitForSelector('.twin', { timeout: 8000 });
  chk((await A.textContent('.twin')).includes('هشام'), 'knockout winner');
  if (SHOT) await A.screenshot({ path: SHOT + '/t-ko-end.png', fullPage: true });
  chk(!errs.length, 'no page errors ' + errs.join(' | '));
  await br.close(); db.close();
  console.log(bad ? bad + ' FAILED' : 'ALL OK');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
