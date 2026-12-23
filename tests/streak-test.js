const { chromium } = require('playwright');
(async () => {
  let ok = 0, bad = 0; const chk = (c, m) => { c ? ok++ : bad++; if (!c) console.log('FAIL ' + m); };
  const PORT = process.env.PORT || 8765;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Africa/Cairo' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-03-10T23:59:00+02:00') });
  await p.goto('http://localhost:' + PORT + '/index.html'); await p.waitForSelector('#bnav .bt');
  const rec = () => p.evaluate(() => JSON.parse(localStorage.getItem('hc_streak')));
  const card = () => p.$eval('#home .hcard.daily', e => e.innerText.replace(/\s+/g, ' '));
  const reopen = async (iso) => { await p.clock.setSystemTime(new Date(iso)); await p.reload(); await p.waitForSelector('#home .hcard.daily'); };
  let r = await rec(); chk(r.cur === 1 && r.best === 1 && r.last === '2026-03-10', 'first day ' + JSON.stringify(r));
  chk((await card()).includes('سلسلة يوم'), 'card ' + await card());
  await reopen('2026-03-10T23:59:30+02:00'); chk((await rec()).cur === 1, 'same day');
  await reopen('2026-03-11T00:01:00+02:00'); r = await rec(); chk(r.cur === 2 && r.last === '2026-03-11', 'after midnight ' + JSON.stringify(r));
  chk((await card()).includes('سلسلة يومين'), 'two ' + await card());
  /* back from the background on a new day, without a reload */
  await p.clock.setSystemTime(new Date('2026-03-12T09:00:00+02:00'));
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(100);
  chk((await rec()).cur === 3, 'foreground'); chk((await card()).includes('سلسلة 3 أيام'), 'three ' + await card());
  /* a whole day missed: back to one, the best stays */
  await reopen('2026-03-15T10:00:00+02:00'); r = await rec(); chk(r.cur === 1 && r.best === 3, 'broken ' + JSON.stringify(r));
  /* clock set back: nothing changes */
  await reopen('2026-03-14T10:00:00+02:00'); r = await rec(); chk(r.cur === 1 && r.last === '2026-03-15', 'clock back ' + JSON.stringify(r));
  await reopen('2026-03-16T10:00:00+02:00'); chk((await rec()).cur === 2, 'next');
  await p.screenshot({ path: '/home/claude/work/shots14/streak.png' });
  chk(!errs.length, 'errors ' + errs.join(';'));
  console.log(bad ? 'FAILED ' + bad : 'ALL OK ' + ok); await b.close(); process.exit(bad ? 1 : 0);
})();
