/* 12 Dec: the phone header is 44, the desktop header is 52 (circles, logo and the side rail follow) */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://localhost:8765/index.html';
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const br = await chromium.launch();
  for (const theme of ['light', 'dark']) for (const [w, h, top, circ] of [[360, 800, 44, 34], [900, 700, 52, 40], [1280, 800, 52, 40]]) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await ctx.addInitScript((th) => { try { localStorage.setItem('hc_settings', JSON.stringify({ lang: 'ar', theme: th })); } catch (e) { } }, theme);
    const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(String(e)));
    await pg.goto(URL); await pg.waitForTimeout(1400);
    const m = await pg.evaluate(() => { const b = s => document.querySelector(s).getBoundingClientRect(); const rail = document.querySelector('#bnav'); return { top: Math.round(b('.top').height), acct: Math.round(b('.top .hacct').width), mid: Math.round(b('.top .brand').left + b('.top .brand').width / 2 - b('.top').left - b('.top').width / 2), railTop: rail ? Math.round(rail.getBoundingClientRect().top) : -1, sw: document.documentElement.scrollWidth }; });
    ok(m.top === top && m.acct === circ && Math.abs(m.mid) <= 1, theme + ' ' + w + ': header ' + m.top + ', picture ' + m.acct + ', logo off centre by ' + m.mid);
    if (w >= 1000) ok(m.railTop === 52, theme + ' ' + w + ': the side rail starts under the header (' + m.railTop + ')');
    ok(m.sw <= w, theme + ' ' + w + ': no sideways scroll (' + m.sw + ')');
    ok(pg.errs.length === 0, theme + ' ' + w + ': no page errors');
    await ctx.close();
  }
  await br.close();
  console.log(fails ? 'FAILS ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
