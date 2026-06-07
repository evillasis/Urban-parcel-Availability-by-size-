/* End-to-end browser test using Playwright (headless Chromium).
 * Drives the real World Cup album: build a collection, generate the QR + link,
 * then open the link as a "friend" and confirm the by-player swap match.
 * Run:  node test/e2e.test.js
 *
 * Album indices used (from data.js, Argentina is the first team):
 *   0 = Emiliano Martínez, 2 = Cristian Romero, 5 = Rodrigo De Paul, 9 = Lionel Messi
 */
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const BASE = 'http://127.0.0.1:8099/index.html';

let failures = 0;
function ok(cond, msg) {
  console.log((cond ? '  ok  - ' : '  FAIL- ') + msg);
  if (!cond) failures++;
}

async function setSwap(page, idx) { // need -> have -> swap
  await page.click(`[data-index="${idx}"]`);
  await page.click(`[data-index="${idx}"]`);
}

(async () => {
  const browser = await chromium.launch();

  // ---- User A (Alex) -------------------------------------------------------
  const a = await browser.newContext();
  const pageA = await a.newPage();
  await pageA.goto(BASE);
  await pageA.evaluate(() => localStorage.clear());
  await pageA.reload();
  await pageA.fill('#albumName', 'Alex');
  await setSwap(pageA, 0);   // Martínez -> double
  await setSwap(pageA, 9);   // Messi -> double
  await pageA.click('[data-index="2"]'); // Romero -> have

  const cls0 = await pageA.$eval('[data-index="0"]', c => c.className);
  const cls9 = await pageA.$eval('[data-index="9"]', c => c.className);
  const cls2 = await pageA.$eval('[data-index="2"]', c => c.className);
  ok(cls0.includes('swap'), 'Alex has Martínez as a double');
  ok(cls9.includes('swap'), 'Alex has Messi as a double');
  ok(cls2.includes('have'), 'Alex has Romero (single)');

  await pageA.click('.tab[data-tab="share"]');
  await pageA.waitForTimeout(150);
  ok(!!(await pageA.$('#qrWrap canvas')), 'QR canvas rendered');
  const darkPixels = await pageA.evaluate(() => {
    const c = document.querySelector('#qrWrap canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 128) dark++;
    return dark;
  });
  ok(darkPixels > 500, 'QR has dark modules (' + darkPixels + ' px)');
  const link = await pageA.inputValue('#shareLink');
  ok(link.includes('#m='), 'share link contains payload');

  // ---- User B (Bob) opens Alex's link --------------------------------------
  const b = await browser.newContext();
  const pageB = await b.newPage();
  await pageB.goto(BASE);
  await pageB.evaluate(() => localStorage.clear());
  await pageB.reload();
  await pageB.fill('#albumName', 'Bob');
  await setSwap(pageB, 5);   // De Paul -> double (Alex needs it)

  const hash = link.substring(link.indexOf('#'));
  await pageB.evaluate(h => { location.hash = h; }, hash);
  await pageB.waitForTimeout(200);

  const matchHtml = await pageB.innerHTML('#matchResult');
  ok(/can give you/.test(matchHtml), 'shows "Alex can give you" block');
  ok(matchHtml.includes('Emiliano Martínez'), 'Alex offers Martínez to Bob');
  ok(matchHtml.includes('Lionel Messi'), 'Alex offers Messi to Bob');
  ok(/give Alex/.test(matchHtml), 'shows "You can give Alex" block');
  ok(matchHtml.includes('Rodrigo De Paul'), 'Bob can give Alex De Paul');
  ok(!matchHtml.includes('Cristian Romero'), 'Romero not offered (Alex already has him)');
  ok(/straight swap/.test(matchHtml), 'two-way swap banner shown');

  // ---- Search filter -------------------------------------------------------
  await pageB.click('.tab[data-tab="collection"]');
  await pageB.fill('#search', 'messi');
  await pageB.waitForTimeout(100);
  const visible = await pageB.$$eval('.pcell:not(.hidden)', els => els.map(e => e.textContent));
  ok(visible.length === 1 && visible[0].includes('Messi'), 'search filters to Messi only');

  await browser.close();
  console.log('');
  if (failures === 0) { console.log('E2E PASSED'); process.exit(0); }
  else { console.log(failures + ' E2E CHECK(S) FAILED'); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
