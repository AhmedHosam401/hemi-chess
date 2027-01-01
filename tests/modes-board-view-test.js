/* "by board" view of the Modes tab: toggle, five board cards, direct entry into each game, back goes to the Modes tab, refresh keeps the page,
   the original "by mode" view is untouched */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://localhost:8765/index.html';
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); }
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL|ERR_NAME|ERR_INTERNET|ERR_CONNECTION/.test(m.text())) errs.push(m.text()); });
  await pg.goto(URL); await pg.waitForSelector('#bnav [data-tab=modes]');
  const tab = async () => { await pg.click('#bnav [data-tab=modes]'); await pg.waitForSelector('#home[data-htab=modes]'); };
  await tab();
  // 1. default = by mode, unchanged
  ok(await pg.locator('.mrow[data-act=duo]').count() === 1 && await pg.locator('.mrow[data-act=quad]').count() === 1 && await pg.locator('.mrow[data-act=cc]').count() === 1, 'by-mode view still shows the three mode cards');
  ok(await pg.locator('.bcard').count() === 0, 'no board cards in the by-mode view');
  ok(await pg.locator('.mview button.on').getAttribute('data-k') === 'mode', 'toggle starts on "by mode"');
  // 2. switch to by board
  await pg.click('[data-act=mview][data-k=board]');
  ok(await pg.locator('.bcard').count() === 5, 'five board cards');
  ok(await pg.locator('.mrow[data-act=duo]').count() === 0, 'by-mode cards gone in the board view');
  const ids = await pg.$$eval('.bcard', e => e.map(x => x.getAttribute('data-board')));
  ok(ids.join() === 'f,h,x,c4,p4', 'boards in order: ' + ids.join());
  const games = await pg.$$eval('.bcard', e => e.map(x => [...x.querySelectorAll('.bgame')].map(g => g.getAttribute('data-g')).join('+')));
  ok(games.join('|') === 'duo+alli+hb+cc+cc4+race+tour|duo+hb+cc+cc4+race+tour|alli+quad|alli+quad|alli+quad', 'games per board: ' + games.join('|'));
  ok(await pg.locator('.bcard[data-board=f] .vmini').count() === 1 && await pg.locator('.bcard[data-board=h] .vmini').count() === 1 && await pg.locator('.bcard[data-board=p4] .qmini').count() === 1, 'every card draws its board');
  ok((await pg.locator('.bcard').first().innerText()).indexOf('7 ألعاب') >= 0, 'count pill says 7 games on 8x8');
  ok((await pg.locator('.bcard[data-board=h]').innerText()).indexOf('6 ألعاب') >= 0, 'count pill says 6 games on 4x8');
  for (const b of ['x', 'c4', 'p4']) ok((await pg.locator('.bcard[data-board=' + b + ']').innerText()).indexOf('2 ألعاب') >= 0, 'count pill says 2 games on ' + b);
  const wide = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(!wide, 'no sideways scroll at phone width');
  // 3. refresh keeps the view
  await pg.reload(); await pg.waitForSelector('#home[data-htab=modes] .bcard');
  ok(await pg.locator('.bcard').count() === 5, 'refresh keeps the by-board view');
  // 4. every game opens directly, back returns to the Modes tab (still by board)
  const cases = [
    ['f', 'duo', 'f', 'شطرنج 8×8'], ['f', 'alli', 't', 'شطرنج التحالف'], ['f', 'cc', 'f', 'شطرنج الكروت'], ['f', 'cc4', 'f', '4 لاعبين'], ['h', 'cc4', 'h', '4 لاعبين'],
    ['h', 'duo', 'h', 'شطرنج 4×8'], ['x', 'alli', 'tx', 'شطرنج التحالف'], ['c4', 'alli', 'tc4', 'الملتقى'], ['p4', 'alli', 'tp4', 'المروحة'], ['x', 'quad', 'x', 'الساحة'], ['c4', 'quad', 'c4', 'الملتقى'], ['p4', 'quad', 'p4', 'المروحة']
  ];
  for (const [bd, g, b, word] of cases) {
    await pg.click('.bcard[data-board=' + bd + '] .bgame[data-g=' + g + ']');
    await pg.waitForSelector('#duo:not([hidden])');
    await pg.waitForTimeout(150);
    const txt = (await pg.locator('#hdrTitle').innerText()) + ' ' + (await pg.locator('#duoMenu').innerText());
    ok(txt.replace(/[⁦⁩]/g, '').indexOf(word) >= 0, g + '/' + bd + ' opens its own page (' + word + ')');
    ok(await pg.locator('#duoMenu .vcard').count() === 0, g + '/' + bd + ' skips the board choice');
    if (g === 'duo' || g === 'alli' || g === 'quad') {
      // refresh on the page keeps it and keeps "back = Modes tab"
      await pg.reload(); await pg.waitForSelector('#duo:not([hidden])'); await pg.waitForTimeout(150);
      ok(((await pg.locator('#hdrTitle').innerText()) + ' ' + (await pg.locator('#duoMenu').innerText())).replace(/[⁦⁩]/g, '').indexOf(word) >= 0, g + '/' + bd + ' survives a refresh');
    }
    await pg.click('#hdrBack');
    await pg.waitForSelector('#home:not([hidden])');
    ok(await pg.locator('#home[data-htab=modes] .bcard').count() === 5, g + '/' + bd + ': back lands on the Modes tab, by board');
  }
  // 5. the original path is untouched: by mode -> Duo -> choice -> menu -> back -> choice -> back -> tab
  await pg.click('[data-act=mview][data-k=mode]');
  ok(await pg.locator('.mrow[data-act=duo]').count() === 1, 'switch back to by mode');
  await pg.click('.mrow[data-act=duo]'); await pg.waitForSelector('#duoMenu .vcard');
  await pg.click('#duoMenu .vcard[data-v=f]'); await pg.waitForTimeout(150);
  await pg.click('#hdrBack'); await pg.waitForTimeout(150);
  ok(await pg.locator('#duoMenu .vcard[data-d=var]').count() === 2, 'by-mode path: back from the Duo menu goes to the board choice');
  await pg.click('#hdrBack'); await pg.waitForSelector('#home:not([hidden])');
  ok(await pg.locator('.mrow[data-act=duo]').count() === 1, 'by-mode path: back again lands on the by-mode tab');
  await pg.click('.mrow[data-act=quad]'); await pg.waitForSelector('#duoMenu .vcard[data-q=board]');
  await pg.click('#duoMenu .vcard[data-b=c4]'); await pg.waitForTimeout(150);
  await pg.click('#hdrBack'); await pg.waitForTimeout(150);
  ok(await pg.locator('#duoMenu .vcard[data-q=board]').count() === 3, 'by-mode path: back from a Quad board goes to the board choice');
  // 6. a by-board visit does not leak into the by-mode path
  await pg.click('#hdrBack'); await pg.waitForSelector('#home:not([hidden])');
  await pg.click('[data-act=mview][data-k=board]');
  await pg.click('.bcard[data-board=f] .bgame[data-g=duo]'); await pg.waitForSelector('#duo:not([hidden])');
  await pg.click('#hdrBack'); await pg.waitForSelector('#home:not([hidden])');
  await pg.click('[data-act=mview][data-k=mode]');
  await pg.click('.mrow[data-act=duo]'); await pg.waitForSelector('#duoMenu .vcard');
  await pg.click('#duoMenu .vcard[data-v=h]'); await pg.waitForTimeout(150);
  await pg.click('#hdrBack'); await pg.waitForTimeout(150);
  ok(await pg.locator('#duoMenu .vcard[data-d=var]').count() === 2, 'after a by-board visit, the by-mode path still goes through the board choice');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await br.close();
  console.log(fails ? ('FAILED ' + fails) : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(2); });
