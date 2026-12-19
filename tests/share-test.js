/* 19 Dec: the share sheet «مشاركة المباراة» (link + copy, PGN / image / GIF / embed), on both boards, and the link opening the same game */
const { chromium } = require('playwright');
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
const THEMES = (process.env.THEMES || 'light,dark').split(',');
(async () => {
  const br = await chromium.launch();
  for (const board of ['f', 'h']) {
    const theme = THEMES[board === 'f' ? 0 : 1] || 'light';
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block', acceptDownloads: true, deviceScaleFactor: 2 });
    await ctx.addInitScript((th) => { window.__HC_DB = 'http://localhost:9199'; localStorage.setItem('hc_settings', JSON.stringify({ theme: th, lang: 'ar' })); }, theme);
    const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('ERR', String(e)); bad++; });
    await pg.goto('http://localhost:8765/index.html'); await pg.waitForFunction(() => window.__hc && window.__hc.HCX, null, { timeout: 15000 });
    const mv = await pg.evaluate((v) => {
      window.__hc.enter({ mode: 'analysis', v, ana: true }, []); const g = window.__hc.S().game; let seed = 11, out = [];
      for (let i = 0; i < 14; i++) { const lm = g.pos.legalMoves(); if (!lm.length || g.result) break; seed = (seed * 1103515245 + 12345) & 0x7fffffff; const u = g.core.uci(lm[seed % lm.length]); g.play(u); out.push(u); }
      return out;
    }, board);
    const ts = Date.UTC(2026, 11, 10, 12, 0, 0);
    await pg.evaluate(([mv, board, ts]) => { const cl = []; let w = 180, b = 180; mv.forEach((m, k) => { if (k % 2 === 0) { if (k >= 2) w -= 3 + (k % 5); cl.push(w); } else { if (k >= 2) b -= 4 + (k % 3); cl.push(b); } });
      window.__hc.varFns.openReview({ id: 78, ts, mode: 'cpu', level: 3, names: { w: 'Sara', b: 'Omar' }, me: 1, moves: mv, result: '1-0', reason: 'resign', tc: { base: 180, inc: 2, cat: 'blitz' }, cl, review: null, v: board === 'f' ? 'f' : undefined }); }, [mv, board, ts]);
    await pg.waitForSelector('#rvPanel .rvtb', { timeout: 150000 }); await pg.waitForTimeout(400);
    const tag = board === 'f' ? '8x8' : '4x8';

    ok(await pg.evaluate(() => !!document.querySelector('#rvPanel .rvh0 .rvsh')), tag + ': the share icon is in the title row of the review card');
    ok(await pg.evaluate(() => { const t = document.querySelector('#rvPanel .rvh0 .rvt').getBoundingClientRect(), b = document.querySelector('#rvPanel .rvsh').getBoundingClientRect(); return b.left < t.left; }), tag + ': the icon sits at the left of the title');
    ok(await pg.evaluate(() => ![...document.querySelectorAll('#rail [data-act]')].some(e => e.getAttribute('data-act') === 'share' || e.getAttribute('data-act') === 'pgn')), tag + ': PGN and share are no longer rail tools in the review');
    await pg.click('#rvPanel .rvsh'); await pg.waitForSelector('dialog#dlg[open] .shs-head', { timeout: 5000 }); await pg.waitForTimeout(450);
    ok((await pg.textContent('.shs-head h2')).trim() === 'مشاركة المباراة', tag + ': sheet title');
    const tabs = await pg.$$eval('.shs-tabs button', bs => bs.map(b => b.textContent.trim()));
    ok(tabs.join('|') === 'PGN|صورة|GIF|تضمين', tag + ': tabs ' + tabs.join('|'));
    const url = await pg.textContent('.shs-url'); ok(/#g=/.test(url) && !/^https?:/.test(url), tag + ': the link is shown');
    const box = await pg.evaluate(() => { const r = document.querySelector('dialog#dlg .dbox').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.bottom), innerHeight]; });
    ok(box[0] === 0 && box[1] === 360 && box[2] === box[3], tag + ': the sheet is anchored to the bottom, full width ' + box);

    /* image */
    await pg.waitForSelector('.shs-card img', { timeout: 20000 });
    const im = await pg.evaluate(() => { const i = document.querySelector('.shs-card img'); return [i.naturalWidth, i.naturalHeight]; });
    ok(im[0] === 1200 && im[1] === 680, tag + ': the picture is 1200x680 ' + im);
    ok((await pg.textContent('.shs-cap')).trim() === 'الصورة فيها الرقعة والنتيجة والمود', tag + ': caption');
    ok((await pg.textContent('[data-sh=go]')).trim() === 'تنزيل الصورة' && await pg.$eval('[data-sh=go]', b => !b.disabled), tag + ': download button');
    const pix = await pg.evaluate(async () => { const i = document.querySelector('.shs-card img'), c = document.createElement('canvas'); c.width = 1200; c.height = 680; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
      const px = (a, b) => [...x.getImageData(a, b, 1, 1).data].slice(0, 3); return { board: px(1200 - 52 - 20, 60), text: (() => { const d = x.getImageData(60, 150, 560, 340).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] < 120) n++; return n; })() }; });
    ok(pix.text > 500, tag + ': there is text on the left of the picture (' + pix.text + ' dark pixels in light theme)' );
    const dl = pg.waitForEvent('download'); await pg.click('[data-sh=go]'); const d1 = await dl;
    ok(/^chess-repo-2026-12-10\.png$/.test(d1.suggestedFilename()), tag + ': image file name ' + d1.suggestedFilename());
    await pg.evaluate(() => { window.__shown = 1; }); await pg.screenshot({ path: '/home/claude/work/shots12/share-' + tag + '-image-' + theme + '.png' });

    /* PGN */
    await pg.click('.shs-tabs button[data-t=pgn]'); await pg.waitForSelector('#shsPgn');
    let txt = await pg.$eval('#shsPgn', t => t.value);
    ok(txt.includes('[Event "' + tag + ' Blitz 3+2"]') && /\[TimeControl "180\+2"\]/.test(txt) && /\[Site "Chess Repo"\]/.test(txt), tag + ': PGN headers (event = size, mode, time)');
    ok(/\[%clk 0:0\d:\d\d\]/.test(txt), tag + ': the timing is in the PGN by default');
    ok(await pg.evaluate(() => !!document.querySelector('.shs-ck[data-k=clk].on') && !!document.querySelector('.shs-ck[data-k=notes].on') && !document.querySelector('.shs-ck[data-k=ev].on')), tag + ': defaults: notes on, timing on, computer analysis off');
    ok(await pg.evaluate(() => [...document.querySelectorAll('.shs-ck')].map(e => e.textContent.trim()).join('|')) === 'الملاحظات|التوقيت|تحليل الكمبيوتر', tag + ': the three options');
    await pg.click('.shs-ck[data-k=clk]'); txt = await pg.$eval('#shsPgn', t => t.value); ok(!/\[%clk/.test(txt), tag + ': timing off removes the clocks');
    await pg.click('.shs-ck[data-k=ev]'); txt = await pg.$eval('#shsPgn', t => t.value); ok(/\[%eval [-#\d.]+\]/.test(txt), tag + ': computer analysis adds the evals');
    const rt = await pg.evaluate(() => { const S = window.__hc.sh(), t = document.querySelector('#shsPgn').value; const C = S.g.core; const r = window.__hc.HCX.parsePgn(C, t); return { ok: r.ok, n: r.ok ? r.moves.length : -1, want: S.rec.moves.length }; });
    ok(rt.ok && rt.n === rt.want, tag + ': the annotated PGN still reads back (' + rt.n + '/' + rt.want + ')');
    const dl2 = pg.waitForEvent('download'); await pg.click('[data-sh=go]'); const d2 = await dl2;
    ok(/\.pgn$/.test(d2.suggestedFilename()), tag + ': PGN file ' + d2.suggestedFilename());
    await pg.screenshot({ path: '/home/claude/work/shots12/share-' + tag + '-pgn-' + theme + '.png' });

    /* GIF */
    await pg.click('.shs-tabs button[data-t=gif]'); await pg.waitForSelector('.shs-card.gif img', { timeout: 60000 });
    const gif = await pg.evaluate(async () => { const S = window.__hc.sh(), buf = new Uint8Array(await S.gif.blob.arrayBuffer()), hd = String.fromCharCode(...buf.slice(0, 6)); let fr = 0;
      for (let i = 0; i < buf.length - 3; i++) if (buf[i] === 0x21 && buf[i + 1] === 0xF9 && buf[i + 2] === 4) fr++;
      const im = document.querySelector('.shs-card.gif img'); await new Promise(r => im.complete ? r() : (im.onload = r));
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const cs = getComputedStyle(document.documentElement), W = im.naturalWidth, F = S.g.core.FILES, bx = Math.round((W - 40 * F) / 2), p = x.getImageData(bx + 3, 34 + 3 + 40 * 7 + 0, 1, 1).data;   /* the a1 / e1 square (dark) */
      return { hd, size: buf.length, fr, w: im.naturalWidth, h: im.naturalHeight, plies: S.g.moves.length, sq: [...p].slice(0, 3), sd: cs.getPropertyValue('--sq-d').trim() }; });
    ok(gif.hd === 'GIF89a' && gif.w >= 260 && gif.h === 40 * 8 + 68, tag + ': a real GIF that the browser decodes ' + gif.w + 'x' + gif.h + ', ' + gif.size + ' bytes');
    ok(gif.fr >= 2 && gif.fr <= gif.plies + 1, tag + ': frames ' + gif.fr + ' for ' + gif.plies + ' moves');
    const hex = gif.sd.replace('#', ''), want = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
    ok(want.every((v, i) => Math.abs(v - gif.sq[i]) <= 12), tag + ': the board colour comes out right ' + gif.sq + ' vs ' + want);
    ok((await pg.textContent('[data-sh=go]')).trim() === 'تنزيل GIF' && await pg.$eval('[data-sh=go]', b => !b.disabled), tag + ': GIF button');
    await pg.screenshot({ path: '/home/claude/work/shots12/share-' + tag + '-gif-' + theme + '.png' });

    /* embed */
    await pg.click('.shs-tabs button[data-t=embed]'); await pg.waitForSelector('#shsEmbed');
    const em = await pg.$eval('#shsEmbed', t => t.value); const link = await pg.evaluate(() => window.__hc.sh().link);
    ok(em.startsWith('<iframe src="') && em.includes(link), tag + ': embed code holds the link');
    ok((await pg.textContent('[data-sh=go]')).trim() === 'نسخ الكود', tag + ': copy-the-code button');

    /* close */
    await pg.click('.shs-x'); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => !document.querySelector('dialog#dlg').open && window.__hc.sh() === null), tag + ': closes with the X');

    /* the link opens the same game, with its time control, date and result */
    const pg2 = await ctx.newPage(); pg2.on('pageerror', e => { console.log('ERR2', String(e)); bad++; });
    await pg2.goto(link); await pg2.waitForFunction(() => window.__hc && window.__hc.S() && window.__hc.S().rec, null, { timeout: 15000 });
    const got = await pg2.evaluate(() => { const r = window.__hc.S().rec; return { moves: r.moves.join(' '), v: r.v, tc: r.tc && r.tc.base + '+' + r.tc.inc, ts: r.ts, res: r.result + ':' + r.reason, names: r.names.w + '/' + r.names.b }; });
    ok(got.moves === mv.join(' ') && got.v === (board === 'f' ? 'f' : 'h') && got.tc === '180+2' && Math.abs(got.ts - ts) < 1500 && got.res === '1-0:resign' && got.names === 'Sara/Omar', tag + ': the link opens the same game ' + JSON.stringify(got).slice(0, 160));
    await pg2.close(); await ctx.close();
  }
  await br.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
