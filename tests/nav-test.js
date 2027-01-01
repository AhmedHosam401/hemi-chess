const { chromium } = require('playwright');
(async () => {
  const fs = require('fs'); let ok = 0, bad = 0;
  const chk = (c, m) => { c ? ok++ : bad++; if (!c) console.log('FAIL ' + m); };
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/index.html'); await p.waitForSelector('#bnav .bt');
  const tabs = await p.$$eval('#bnav .bt', x => x.map(e => e.dataset.tab).join(','));
  chk(tabs === 'play,modes,pz,learn,more', 'tabs ' + tabs);
  const on = () => p.$eval('#bnav .bt.on', e => e.dataset.tab);
  const htab = () => p.$eval('#home', e => e.dataset.htab);
  await p.screenshot({ path: '../shots13/nav-home.png' });
  await p.click('[data-tab=more]'); chk(await htab() === 'more', 'more');
  chk(await p.$$eval('#home .lrow', x => x.map(e => e.dataset.act).join(',')) === 'settings,go-me,go-friends,go-games,credits,anamenu', 'rows');
  await p.screenshot({ path: '../shots13/nav-more.png' });
  for (const [act, key] of [['go-me', 'me'], ['go-friends', 'friends'], ['go-games', 'games']]) {
    await p.click('#home [data-act=' + act + ']'); chk(await htab() === key, key); chk(await on() === 'more', key + ' nav');
    chk(await p.$('#home .pagehead .subback') !== null, key + ' back button');
    if (key === 'games') await p.screenshot({ path: '../shots13/nav-games.png' });
    chk(await p.isVisible('#hdrBack') && !(await p.isVisible('#btnAcct')), key + ' arrow on an inner page'); await p.click('#hdrBack'); chk(await htab() === 'more', key + ' back');
    await p.click('#home [data-act=' + act + ']'); await p.goBack(); await p.waitForTimeout(150); chk(await htab() === 'more', key + ' system back ' + await htab());
  }
  await p.goBack(); await p.waitForTimeout(150); chk(await htab() === 'play', 'system back to home ' + await htab());
  await p.click('[data-tab=pz]'); chk(await htab() === 'pz', 'pz'); await p.screenshot({ path: '../shots13/nav-pz.png' });
  chk(!(await p.isVisible('#hdrBack')) && await p.isVisible('#hsize') && await p.isVisible('#btnAcct') && (await p.$eval('#hsize', e => e.getBoundingClientRect().left > 200)), 'puzzles: no arrow, board button on the right, account picture on the left');
  chk((await p.$('[data-act=pzhalf], [data-act=puzzles]')) === null && !!(await p.$('[data-act=trn-streak]')), 'no built-in puzzle list');
  await p.click('[data-tab=learn]'); chk(await htab() === 'learn', 'learn'); await p.screenshot({ path: '../shots13/nav-learn.png' });
  await p.reload(); await p.waitForSelector('#bnav .bt'); chk(await htab() === 'learn', 'reload keeps tab');
  chk(!(await p.isVisible('#hdrBack')) && await p.isVisible('#btnAcct') && await p.textContent('#hdrName') === 'تعلم', 'a main tab: name in the header, no arrow, account picture stays'); await p.click('#btnAcct'); chk(await htab() === 'me', 'acct circle');
  await p.click('[data-tab=more]'); await p.click('#home [data-act=anamenu]'); chk(await p.$('#dlg[open]') !== null, 'analysis menu');
  chk(!errs.length, 'errors ' + errs.join(';'));
  console.log(bad ? 'FAILED ' + bad : 'ALL OK ' + ok); await b.close(); process.exit(bad ? 1 : 0);
})();
