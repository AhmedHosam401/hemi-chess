// puzzle race: two players, settings by the host, same puzzles, right/wrong answers, ranking, leaving; argument: folder of the puzzle libraries
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const mock = require('./mock-rtdb.js');
const srv = http.createServer((q, r) => {
  const f = path.join(process.argv[2], decodeURIComponent(q.url.split('?')[0]));
  const h = { 'Access-Control-Allow-Origin': '*' };
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, h); return r.end(); }
  r.writeHead(200, h); r.end(fs.readFileSync(f));
}).listen(9170);
const SHOT = process.env.SHOTS || '';
(async () => {
  const db = await mock.create(9171, {});
  let bad = 0; const chk = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) bad++; };
  const br = await chromium.launch(), errs = [];
  async function player(name, hbv) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route(/googleapis|gstatic|web\.app/, r => r.abort());
    await ctx.addInitScript(([n, b]) => { window.__HC_PZ = 'http://localhost:9170/pz/v1/'; window.__HC_DB = 'http://localhost:9171'; if (!localStorage.getItem('hc_hb')) localStorage.setItem('hc_hb', JSON.stringify(b)); if (!localStorage.getItem('hc_settings')) localStorage.setItem('hc_settings', JSON.stringify({ name: n })); }, [name, hbv]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#bnav .bt');
    return p;
  }
  const A = await player('هشام', 'h'), B = await player('سامي', 'f');
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: SHOT + '/' + n + '.png' }); };
  await A.click('[data-tab=modes]'); await A.waitForSelector('.mrow[data-act=race]');
  chk(true, 'race row in the modes tab'); await shot(A, 'r-modes');
  await A.click('.mrow[data-act=race]'); await A.waitForSelector('[data-race=create]'); await shot(A, 'r-menu');
  await A.click('[data-race=create]'); await A.waitForSelector('#duoRoom .dcode');
  const code = (await A.textContent('#duoRoom .dcode')).trim();
  chk(/^\d{5}$/.test(code), 'room code ' + code);
  chk(await A.isDisabled('[data-race=start]'), 'cannot start alone');
  await B.click('[data-tab=modes]'); await B.click('.mrow[data-act=race]'); await B.click('[data-race=join]'); await B.fill('#raceCode', code); await B.click('#dlg [data-v=go]');
  await B.waitForSelector('#duoRoom .dcode');
  await A.waitForSelector('[data-race=start]:not([disabled])');
  chk((await A.textContent('.dseats')).includes('سامي'), 'host sees the guest');
  chk(await B.$$eval('.raceseg button:not([disabled])', x => x.length) === 0, 'guest sees the settings read-only');
  await A.click('[data-race=set][data-k=val][data-v="5"]');
  await B.waitForSelector('.raceseg button.on[data-k=val][data-v="5"]');
  chk(true, 'guest sees the new number of puzzles');
  await shot(A, 'r-lobby-host'); await shot(B, 'r-lobby-guest');
  await A.click('[data-race=start]');
  await B.waitForSelector('.racecount', { timeout: 15000 }); chk(true, 'countdown'); await shot(B, 'r-count');
  const room = () => db.get('halfchess/race/' + code);
  const set = JSON.parse(room().set);
  chk(set.length === 5, 'five puzzles (' + set.length + '), ratings ' + set.map(x => x.r).join(','));
  chk(room().bd === 'h', 'board of the host');
  const ready = p => p.waitForFunction(() => { const s = window.__hc && window.__hc.S(); return s && s.pz && s.pz.race && s.pz.step > 0 && !s.pz.busy && !s.pz.done; }, null, { timeout: 15000 });
  const right = async p => {
    for (let k = 0; k < 8; k++) {
      await ready(p);
      const done = await p.evaluate(() => { const z = window.__hc.S().pz; window.__hc.varFns.playUci(String(z.p.s[z.step]).split('|')[0], 'human'); return z.done; });
      if (done) return;
      await p.waitForTimeout(500);
      if (await p.evaluate(() => { const s = window.__hc.S(); return !s || !s.pz || s.pz.done; })) return;
    }
  };
  const wrong = async p => {
    await ready(p);
    await p.evaluate(() => { const s = window.__hc.S(), z = s.pz; const good = String(z.p.s[z.step]).split('|'); const all = s.game.pos.legalMoves().map(m => s.game.core.uci(m)); const mates = u => { const q = s.game.core.fromFEN(s.game.pos.toFEN()); q.make(q.parseUci(u)); return q.legalMoves().length === 0; }; const u = all.filter(x => good.indexOf(x) < 0 && !mates(x))[0] || null; if (u) window.__hc.varFns.playUci(u, 'human'); else window.__hc.varFns.playUci(good[0], 'human'); });
  };
  await ready(A); await ready(B); await shot(A, 'r-play');
  chk(await A.textContent('#gTitle') === 'سباق الألغاز', 'screen title');
  chk(await A.$$eval('#rail .rb', x => x.map(e => e.getAttribute('data-act')).join()) === 'flip', 'no hint or solution buttons');
  const fa = await A.evaluate(() => window.__hc.S().pz.rec.i), fb = await B.evaluate(() => window.__hc.S().pz.rec.i);
  chk(fa === fb && fa === set[0].i, 'same first puzzle');
  await right(A);
  await A.waitForFunction(() => window.__hc.S().pz.rec && document.querySelector('#raceBox'), null, { timeout: 8000 });
  await B.waitForFunction(() => /1/.test(document.querySelector('#raceBox .racestrip b').textContent), null, { timeout: 8000 });
  chk(true, 'the guest sees the count of the host');
  await wrong(B); await B.waitForTimeout(900);
  chk(room().r[1] === '0', 'wrong move counted (' + room().r[1] + ')');
  chk(await B.evaluate(() => window.__hc.S().pz.rec.i) === set[1].i, 'guest moved to the next puzzle');
  await shot(B, 'r-play-guest');
  for (let i = 0; i < 4; i++) await right(A);
  await A.waitForSelector('.racetable', { timeout: 10000 });
  chk(room().r[0] === '11111' && room().done[0] === true, 'host finished ' + room().r[0]);
  chk((await A.textContent('#duoRoom')).includes('لسه شغال'), 'table while the guest is playing'); await shot(A, 'r-waiting');
  for (let i = 0; i < 4; i++) await right(B);
  await B.waitForSelector('.racewin', { timeout: 10000 }); await A.waitForSelector('.racewin', { timeout: 10000 });
  chk((await A.textContent('.racewin')).includes('كسبت'), 'winner sees he won');
  chk((await B.textContent('.racewin')).includes('هشام'), 'guest sees the winner');
  chk(await B.$$eval('.racerow', x => x.length) === 2, 'two rows');
  chk(await B.$$eval('.racerow:nth-child(2) .rcells i.bad', x => x.length) === 1, 'wrong puzzle in another colour');
  await shot(A, 'r-final'); await shot(B, 'r-final-guest');
  await A.click('[data-race=done]'); await A.waitForSelector('[data-race=create]'); chk(true, 'back to the race menu');
  // timed race on 8x8, refresh in the middle, and a player who leaves
  await B.click('[data-race=done]'); await B.waitForSelector('[data-race=create]');
  await B.click('[data-race=create]'); await B.waitForSelector('#duoRoom .dcode');
  const c2 = (await B.textContent('#duoRoom .dcode')).trim();
  await A.click('[data-race=join]'); await A.fill('#raceCode', c2); await A.click('#dlg [data-v=go]'); await A.waitForSelector('#duoRoom .dcode');
  await B.click('[data-race=set][data-k=md][data-v=t]'); await A.waitForSelector('.raceseg button.on[data-v=t]');
  db.put('halfchess/race/' + c2 + '/val', 0.4);
  await B.waitForSelector('[data-race=start]:not([disabled])'); await B.click('[data-race=start]');
  await ready(A); await ready(B);
  chk((await A.textContent('.racehead')).includes('الوقت'), 'time left shown');
  await right(A); await ready(A);
  await A.reload(); await ready(A);
  chk(await A.evaluate(() => window.__hc.S().pz.rec.i) === JSON.parse(db.get('halfchess/race/' + c2).set)[1].i, 'after a refresh the same race goes on');
  await B.waitForFunction(() => /(^| )1/.test([...document.querySelectorAll('#raceBox .racestrip b')].map(e => e.textContent).join(' ')), null, { timeout: 8000 });
  await B.waitForSelector('.racewin', { timeout: 40000 }); await A.waitForSelector('.racewin', { timeout: 40000 });
  chk((await B.textContent('.racewin')).includes('هشام'), 'time race ends by itself, the host of the first one wins');
  await A.click('[data-race=done]'); await B.click('[data-race=done]');
  // leaving in the middle
  await A.click('[data-race=create]'); await A.waitForSelector('#duoRoom .dcode');
  const c3 = (await A.textContent('#duoRoom .dcode')).trim();
  await B.click('[data-race=join]'); await B.fill('#raceCode', c3); await B.click('#dlg [data-v=go]'); await B.waitForSelector('#duoRoom .dcode');
  await A.waitForSelector('[data-race=start]:not([disabled])'); await A.click('[data-race=start]');
  await ready(A); await ready(B);
  await B.click('#gBack'); await B.click('#dlg [data-v=go]'); await B.waitForSelector('[data-race=create]');
  await A.waitForFunction(() => document.querySelectorAll('#raceBox .racestrip').length === 1, null, { timeout: 8000 });
  chk(db.get('halfchess/race/' + c3).out[1] === true, 'the one who left is taken out of the strips');
  // closing the waiting room
  await A.click('#gBack'); await A.click('#dlg [data-v=go]'); await A.waitForSelector('[data-race=create]');
  await A.click('[data-race=create]'); await A.waitForSelector('#duoRoom .dcode');
  const c4 = (await A.textContent('#duoRoom .dcode')).trim();
  await B.click('[data-race=join]'); await B.fill('#raceCode', c4); await B.click('#dlg [data-v=go]'); await B.waitForSelector('#duoRoom .dcode');
  await A.click('#duoRoom [data-d=back]'); await B.waitForSelector('[data-race=create]', { timeout: 8000 });
  chk(db.get('halfchess/race/' + c4 + '/host') === null, 'closing the room sends the others back');
  chk(errs.length === 0, 'no page errors ' + errs.slice(0, 4).join(' | '));
  await br.close(); db.close(); srv.close();
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e.message.slice(0, 600)); process.exit(2); });
