// puzzle race with strangers: choose the settings, search, meet, start by itself; argument: folder of the puzzle libraries
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const mock = require('./mock-rtdb.js');
const srv = http.createServer((q, r) => {
  const f = path.join(process.argv[2], decodeURIComponent(q.url.split('?')[0]));
  const h = { 'Access-Control-Allow-Origin': '*' };
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, h); return r.end(); }
  r.writeHead(200, h); r.end(fs.readFileSync(f));
}).listen(9172);
const SHOT = process.env.SHOTS || '';
(async () => {
  const db = await mock.create(9173, {});
  let bad = 0; const chk = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) bad++; };
  const br = await chromium.launch(), errs = [];
  async function player(key, name) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route(/googleapis|gstatic|web\.app/, r => r.abort());
    await ctx.addInitScript(([k, n]) => { window.__HC_PZ = 'http://localhost:9172/pz/v1/'; window.__HC_DB = 'http://localhost:9173'; localStorage.setItem('hc_acct', JSON.stringify({ key: k, name: n })); if (!localStorage.getItem('hc_hb')) localStorage.setItem('hc_hb', JSON.stringify('h')); }, [key, name]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#bnav .bt');
    return p;
  }
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: SHOT + '/' + n + '.png' }); };
  const list = () => db.get('halfchess/mq/race') || {};
  const rooms = () => db.get('halfchess/race') || {};
  const until = async (f, t = 12000) => { const s = Date.now(); while (Date.now() - s < t) { if (await f()) return true; await new Promise(r => setTimeout(r, 200)); } return false; };
  const openFind = async p => { if (!(await p.isVisible('[data-mm=find][data-m=race]'))) { await p.click('[data-tab=modes]'); await p.click('.mrow[data-act=race]'); } await p.click('[data-mm=find][data-m=race]'); await p.waitForSelector('#sgRN'); };
  const pick = (p, id, k) => p.click('#dlg #' + id + ' button[data-k="' + k + '"]');
  const go = p => p.click('#dlg [data-v=go]');
  const toMenu = async p => { await p.evaluate(() => { const b = document.querySelector('#duoRoom [data-d=back]'); if (b) b.click(); }); await p.waitForTimeout(300); if (await p.$('#dlg[open] [data-v=yes]')) await p.click('#dlg [data-v=yes]'); };

  let A = await player('hisham', 'هشام'), B = await player('sami', 'سامي'), C = await player('mona', 'منى');
  const fresh = async () => { for (const p of [A, B, C]) await p.context().close(); for (const k of Object.keys(rooms())) await db.put('halfchess/race/' + k, null); for (const k of Object.keys(list())) await db.put('halfchess/mq/race/' + k, null); A = await player('hisham', 'هشام'); B = await player('sami', 'سامي'); C = await player('mona', 'منى'); };
  await openFind(A); await shot(A, 'm-setup');
  chk(await A.isHidden('#rvT') && await A.isVisible('#rvN'), 'only the puzzle counts show for a puzzle-count race');
  await pick(A, 'sgRM', 't'); chk(await A.isVisible('#rvT') && await A.isHidden('#rvN'), 'a timed race shows the minutes');
  await pick(A, 'sgRM', 'n'); await pick(A, 'sgRN', '2'); await pick(A, 'sgRVn', '5'); await pick(A, 'sgRB', 'h'); await go(A);
  await A.waitForSelector('#mqSt'); chk(await until(() => Object.keys(list()).length === 1), 'the search is listed');
  const e = Object.values(list())[0];
  chk(e.np === 2 && e.md === 'n' && e.val === 5 && e.bd === 'h' && e.fr === 1, 'the listing carries the settings ' + JSON.stringify([e.np, e.md, e.val, e.bd, e.fr]));
  await shot(A, 'm-search');

  await openFind(B); await pick(B, 'sgRN', '2'); await pick(B, 'sgRM', 'n'); await pick(B, 'sgRVn', '10'); await pick(B, 'sgRB', 'h'); await go(B);
  chk(await until(async () => /5 ألغاز/.test(await B.textContent('#mqSug')), 14000), 'other settings are offered');
  await shot(B, 'm-suggest');
  await B.click('#dlg [data-v=x]'); chk(await until(() => Object.keys(list()).length === 1), 'stopping the search removes the listing');
  chk(await until(() => Object.keys(rooms()).length === 1), 'and its room');

  await openFind(B); await pick(B, 'sgRVn', '5'); await go(B);
  chk(await until(async () => !!(await A.$('.racecount, #game:not([hidden])')), 25000), 'two players with the same settings start by themselves');
  chk(await until(async () => !!(await B.$('.racecount, #game:not([hidden])')), 15000), 'the other player too');
  chk(await until(() => Object.keys(list()).length === 0), 'nothing left in the search list');
  const r1 = Object.values(rooms()).find(x => x.st);
  chk(r1 && r1.n === 2 && r1.val === 5 && r1.p[0].name === 'هشام' && r1.p[1].name === 'سامي', 'one room with both');
  chk(Object.keys(rooms()).length === 1, 'the second room is cleaned up (' + Object.keys(rooms()).length + ')');

  /* three players */
  await fresh();
  await openFind(A); await pick(A, 'sgRN', '3'); await pick(A, 'sgRM', 't'); await pick(A, 'sgRVt', '3'); await pick(A, 'sgRB', 'h'); await go(A);
  await until(() => Object.keys(list()).length === 1);
  await openFind(B); await pick(B, 'sgRN', '3'); await pick(B, 'sgRM', 't'); await pick(B, 'sgRVt', '3'); await pick(B, 'sgRB', 'h'); await go(B);
  chk(await until(async () => !!(await A.$('#duoRoom .mqbox')) && /2 من 3/.test(await A.textContent('#duoRoom .mqbox')), 20000), 'host sees 2 of 3');
  chk(await until(async () => !!(await B.$('#duoRoom .mqbox')) && /2 من 3/.test(await B.textContent('#duoRoom .mqbox')), 15000), 'guest sees 2 of 3');
  chk(await until(() => Object.values(list()).length === 1 && Object.values(list())[0].fr === 1, 15000), 'still listed with one free seat');
  await shot(A, 'm-wait');
  chk(await A.$$eval('#duoRoom .dleave', x => x.length) === 0, 'no bottom close button on the waiting card');
  await openFind(C); await pick(C, 'sgRN', '3'); await pick(C, 'sgRM', 't'); await pick(C, 'sgRVt', '3'); await pick(C, 'sgRB', 'h'); await go(C);
  chk(await until(() => Object.values(rooms()).some(x => x.st && Object.keys(x.p).length === 3), 30000), 'the third player arrives and the race starts');

  /* leaving the waiting card closes the room and the listing; the host may also open the room */
  await fresh();
  await openFind(A); await pick(A, 'sgRN', '3'); await go(A);
  await until(() => Object.keys(list()).length === 1);
  await openFind(B); await pick(B, 'sgRN', '3'); await go(B);
  await until(async () => !!(await A.$('#duoRoom [data-mm=room]')), 20000);
  await A.click('#duoRoom [data-mm=room]');
  chk(await until(async () => !!(await A.$('#duoRoom .raceset'))), 'the host opens the room: settings and code');
  chk(/بيدوّروا على لاعبين/.test(await A.textContent('#duoRoom')) && !(await A.$('#duoRoom [data-mm=inv]')), 'it says the room is still listed');
  await shot(A, 'm-room');
  await toMenu(A);
  chk(await until(() => Object.keys(list()).length === 0 && Object.values(rooms()).filter(x => !x.st).length === 0, 15000), 'back closes the room and removes the listing');
  chk(!errs.length, 'no page errors ' + errs.join(' / '));
  console.log(bad ? 'FAILED ' + bad : 'ALL OK'); await br.close(); await db.close(); srv.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e.message.split('\n').slice(0, 6).join(' | ')); process.exit(2); });
