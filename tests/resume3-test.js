/* 12 Dec: «Continue where you left off» keeps up to 3 unfinished games; the exit message says so */
const { chromium } = require('playwright');
const mock = require('./mock-rtdb.js');
const URL = process.env.URL || 'http://localhost:8765/index.html';
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const db = await mock.create(9095, { halfchess: { duo: {}, rooms: {} } });
  const br = await chromium.launch();
  for (const theme of ['light', 'dark']) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript((th) => { window.__HC_DB = 'http://localhost:9095'; try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: th })); } catch (e) { } }, theme);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL); await pg.waitForTimeout(1500);
    const play = async (v, mv) => {
      await pg.evaluate((v) => window.__hc.startLocal(null, v), v); await pg.waitForTimeout(500);
      for (const u of mv) { await pg.evaluate((u) => window.__hc.varFns.playUci(u, 'me'), u); await pg.waitForTimeout(150); }
    };
    const leave = async () => {
      await pg.click('#hdrBack'); await pg.waitForTimeout(500);
      const txt = await pg.evaluate(() => (document.querySelector('#dlg[open]') || {}).textContent || '');
      await pg.click('#dlg[open] .dbtn.danger, #dlg[open] [data-v=go]'); await pg.waitForTimeout(700);
      return txt;
    };
    const openList = async () => { if (!(await pg.$('#dlg[open] .hrow.rsm'))) { await pg.click('#home [data-act=resumes]'); await pg.waitForTimeout(400); } };
    const closeList = async () => { if (await pg.$('#dlg[open] .rslist')) { await pg.click('#dlg .dlgx'); await pg.waitForTimeout(300); } };
    const rows = () => pg.evaluate(() => [...document.querySelectorAll('#dlg .hrow.rsm')].map(r => r.querySelector('.ht b').textContent + ' / ' + r.querySelector('.ht span').textContent));
    // 1) leave a game: exit message + it lands in the list
    await play('f', ['e2e4', 'e7e5']);
    const msg = await leave();
    ok(/هتتحفظ في تابع من حيث توقفت/.test(msg), theme + ': exit message says it is saved in the list');
    ok(await pg.evaluate(() => /تابع من حيث توقفت/.test(document.body.textContent)), theme + ': the section title is «تابع من حيث توقفت»');
    await openList(); let r = await rows(); await closeList(); ok(r.length === 1 && /2 نقلة/.test(r[0]) && /8×8/.test(r[0]), theme + ': one row with 2 moves: ' + r.join('; '));
    // 2) four games: only the newest 3 stay
    await play('h', ['e2e3']); await pg.evaluate(() => 0);
    await pg.evaluate(() => { try { window.__hc.S(); } catch (e) { } });
    await leave().catch(() => 0);
    await play('f', ['d2d4', 'd7d5', 'c2c4']); await leave().catch(() => 0);
    await play('f', ['g1f3']); await leave().catch(() => 0);
    await openList(); r = await rows(); ok(r.length === 3, theme + ': at most 3 rows: ' + r.length);
    ok(r.every(x => !/e2e4/.test(x)) && r.some(x => /1 نقلة/.test(x)), theme + ': oldest dropped, newest kept: ' + r.join('; '));
    // 3) sizes: Resume 34 high, bin 34 x 34
    const sz = await pg.evaluate(() => { const b = document.querySelector('#dlg .hrow.rsm .mini.pri').getBoundingClientRect(), d = document.querySelector('#dlg .hrow.rsm .mini.danger').getBoundingClientRect(); return [Math.round(b.height), Math.round(d.width), Math.round(d.height)]; });
    ok(sz[0] === 34 && sz[1] === 34 && sz[2] === 34, theme + ': sizes ' + sz.join('x'));
    await pg.evaluate(() => document.querySelector('#dlg .hrow.rsm').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300); await pg.screenshot({ path: '/home/claude/work/shots12/resume-' + theme + '.png' });
    // 4) resume one: it leaves the list, the game opens with its moves; leaving again puts it back
    await pg.click('#dlg .hrow.rsm .mini.pri'); await pg.waitForTimeout(800);
    ok(await pg.evaluate(() => { const S = window.__hc.S(); return !!S && S.mode === 'local' && S.game.moves.length === 1; }), theme + ': the newest game opens with its move');
    await pg.click('#hdrBack'); await pg.waitForTimeout(400); await pg.click('#dlg[open] .dbtn.danger, #dlg[open] [data-v=go]'); await pg.waitForTimeout(600);
    await openList(); r = await rows(); await closeList(); ok(r.length === 3, theme + ': back in the list after leaving again: ' + r.length);
    // 5) delete
    await openList(); await pg.click('#dlg .hrow.rsm .mini.danger'); await pg.waitForTimeout(400);
    await pg.click('#dlg[open] .dbtn.danger, #dlg[open] [data-v=del], #dlg[open] [data-v=ok], #dlg[open] [data-v=yes]'); await pg.waitForTimeout(600);
    r = await rows(); ok(r.length === 2, theme + ': after delete 2 rows left: ' + r.length);
    ok(pg.errs.length === 0, theme + ': no page errors ' + pg.errs.join('|'));
    await ctx.close();
  }
  await br.close(); await db.close();
  console.log(fails ? 'FAILS ' + fails : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
