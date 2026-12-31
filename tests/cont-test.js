/* the home box «تابع من حيث توقفت»: live rooms and unfinished games together, finished or closed rooms leave it */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
(async () => {
  const now = Date.now();
  const db = await mock.create(9183, { halfchess: {
    rooms: { '11111': { v: 1, created: now, mv: 'e2e3', bd: 'f', w: { id: 'me1', name: 'Alice' }, b: { id: 'x2', name: 'Sara' } }, '22222': { v: 1, created: now, mv: '', res: { r: '1-0', why: 'resign' } } },
    duo: { '33333': { n: 1, go: 0 } }
  } });
  const br = await chromium.launch();
  const make = async (store) => {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(st => { window.__HC_DB = 'http://localhost:9183'; if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const k in st) localStorage.setItem(k, JSON.stringify(st[k])); } }, store);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(1200);
    return pg;
  };
  const box = pg => pg.evaluate(() => { const e = document.querySelector('#contBox'); return e ? e.innerText.replace(/[\u2066\u2069]/g, '') : ''; });

  let pg = await make({ hc_settings: { lang: 'ar' } });
  ok(!(await box(pg)).trim(), 'nothing to continue: no box');

  pg = await make({ hc_settings: { lang: 'ar' }, hc_lastroom: { code: '11111', color: 1, ts: now }, hc_lastduo: { code: '33333', ts: now - 5 }, hc_lastquad: { code: '99999', ts: now - 9 },
    hc_resumes: [{ rid: 'a1', mode: 'cpu', level: 3, v: 'f', moves: ['e2e4', 'e7e5'], humanColor: 1, ts: 2 }] });
  let t = await box(pg);
  ok(/تابع من حيث توقفت/.test(t) && /ماتش أونلاين ضد Sara/.test(t) && /8×8 \| غرفة 11111/.test(t), 'live online game with the opponent name');
  ok(/الشطرنج الثنائي/.test(t) && /ضد الكمبيوتر \| متوسط/.test(t), 'team room and the unfinished computer game are in the same box');
  ok(!/99999/.test(t) && !(await pg.evaluate(() => localStorage.getItem('hc_lastquad'))), 'a room that no longer exists is dropped');
  ok(await pg.evaluate(() => { const b = document.querySelector('#contBox'), f = [...document.querySelectorAll('#home .sect')].find(e => /الأصدقاء/.test(e.textContent)); return !!(b.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING) && !/غرفة أونلاين مفتوحة/.test(document.querySelector('#home').textContent); }), 'the box is above Friends and the old separate room card is gone');
  ok(await pg.evaluate(() => [...document.querySelectorAll('#contBox .hrow')].every(r => r.scrollWidth <= r.clientWidth + 1) && document.documentElement.scrollWidth <= 390), 'rows fit the phone width');
  await pg.screenshot({ path: '/tmp/claude-0/cal2/cont.png' });
  await pg.click('#contBox [data-act=resume-del][data-rid="x:duo"]'); await pg.waitForTimeout(300);
  await pg.click('#dlg [data-v=ok], #dlg [data-v=go], #dlg [data-v=yes], #dlg .btn.danger'); await pg.waitForTimeout(600);
  ok(!/الشطرنج الثنائي/.test(await box(pg)), 'delete removes a room from the list');
  await pg.click('#contBox [data-act=resume][data-rid="x:room"]'); await pg.waitForTimeout(1500);
  const st = await pg.evaluate(() => { const S = window.__hc.S(); return S && { mode: S.mode, code: S.online && S.online.code, n: S.game.moves.length }; });
  ok(st && st.mode === 'online' && st.code === '11111' && st.n === 1, 'resume opens the online game ' + JSON.stringify(st));
  ok(!pg.errs.length, 'no page errors ' + pg.errs.join(' ; '));

  pg = await make({ hc_settings: { lang: 'ar' }, hc_lastroom: { code: '22222', color: 1, ts: now } });
  ok(!(await box(pg)).trim() && !(await pg.evaluate(() => localStorage.getItem('hc_lastroom'))), 'a finished online game does not stay on the home page');
  ok(!pg.errs.length, 'no page errors ' + pg.errs.join(' ; '));
  await br.close(); db.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK ' + n);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
