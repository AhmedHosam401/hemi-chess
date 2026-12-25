/* home rows as in the 12-Dec pictures: screenshot with a reviewed and an unreviewed game */
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  for (const theme of ['dark', 'light']) {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block', deviceScaleFactor: 2 });
    const now = Date.now(), H = [
      { id: 1, mode: 'online', result: '1-0', me: 1, ts: now - 9e7, moves: ['e2e3', 'e7e6', 'd2d3', 'd7d6'], names: { w: 'Ahmed', b: 'Karim' }, tc: { base: 180, inc: 0 }, v: 'f' },
      { id: 2, mode: 'online', result: '0-1', me: -1, ts: now - 18e7, moves: ['e2e4', 'e7e5'], names: { w: 'Sara', b: 'Ahmed' }, tc: { base: 300, inc: 2 }, v: 'f' },
      { id: 3, mode: 'online', result: '1/2-1/2', me: 1, ts: now - 27e7, moves: ['e2e4', 'e7e5'], names: { w: 'Ahmed', b: 'Abdelrahman_Ali' }, tc: { base: 600, inc: 0 }, v: 'f' },
      { id: 4, mode: 'cpu', level: 3, result: '0-1', me: 1, ts: now - 36e7, moves: ['e2e4', 'e7e5'], names: { w: 'Ahmed', b: 'Computer' }, v: 'f' },
      { id: 5, mode: 'online', result: '1-0', me: -1, ts: now - 45e7, moves: ['a2a4', 'a7a5'], names: { w: 'Mona', b: 'Ahmed' }, tc: { base: 60, inc: 0 } }
    ];
    await ctx.addInitScript(([H, theme]) => { window.__HC_DB = 'http://localhost:9197'; localStorage.setItem('hc_settings', JSON.stringify({ theme: theme, lang: 'ar' })); if (!localStorage.getItem('hc_history')) { localStorage.setItem('hc_history', JSON.stringify(H)); localStorage.setItem('hc_hb', JSON.stringify('f')); localStorage.setItem('hc_acct', JSON.stringify({ key: 'ahmed', name: 'Ahmed' })); } }, [H, theme]);
    const pg = await ctx.newPage(); pg.on('pageerror', e => console.log('ERR', String(e)));
    await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.varFns, null, { timeout: 15000 });
    await pg.click('#homeGm .mrow .grev'); await pg.waitForFunction(() => window.__hc.S() && window.__hc.S().rvState === 'done', null, { timeout: 90000 });
    await pg.evaluate(() => { localStorage.removeItem('hc_view'); }); await pg.reload(); await pg.waitForTimeout(1500);
    await pg.evaluate(() => document.querySelector('#homeGm').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300);
    await pg.screenshot({ path: '/home/claude/work/shots15/rows-' + theme + '.png' });
    console.log(theme, JSON.stringify(await pg.$$eval('#homeGm .mrow', x => x.map(e => e.innerText.replace(/\n+/g, ' ')))));
    await pg.click('#hsize'); await pg.waitForTimeout(500);
    console.log('4x8', JSON.stringify(await pg.$$eval('#homeGm .mrow', x => x.map(e => e.innerText.replace(/\n+/g, ' ')))));
    await pg.click('#hsize'); await pg.click('#bnav [data-tab=more]'); await pg.click('#home [data-act=go-games]'); await pg.waitForTimeout(900);
    await pg.screenshot({ path: '/home/claude/work/shots15/games-' + theme + '.png' });
    await ctx.close();
  }
  await br.close();
})();
