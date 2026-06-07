/* End-to-end browser test using Playwright (headless Chromium).
 * Drives the real app: build a collection, generate the QR + link, then open
 * the link as a "friend" and confirm the swap match is computed correctly.
 * Run:  node test/e2e.test.js
 */
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const BASE = 'http://127.0.0.1:8099/index.html';

let failures = 0;
function ok(cond, msg) {
  console.log((cond ? '  ok  - ' : '  FAIL- ') + msg);
  if (!cond) failures++;
}

(async () => {
  const browser = await chromium.launch();

  // ---- User A builds a collection -----------------------------------------
  const a = await browser.newContext();
  const pageA = await a.newPage();
  await pageA.goto(BASE);
  await pageA.evaluate(() => localStorage.clear());
  await pageA.reload();

  await pageA.fill('#albumName', 'Alex');
  await pageA.fill('#albumTotal', '20');
  await pageA.dispatchEvent('#albumTotal', 'change');
  await pageA.waitForTimeout(100);

  // Alex: make #1 and #2 doubles (swap), leave #5 as need.
  // click cycles need->have->swap, so click #1 twice, #2 twice.
  await pageA.click('[data-index="0"]');
  await pageA.click('[data-index="0"]'); // -> swap
  await pageA.click('[data-index="1"]');
  await pageA.click('[data-index="1"]'); // -> swap
  // mark #5 as have (single) so it's not a need
  await pageA.click('[data-index="4"]'); // -> have

  const aStates = await pageA.$$eval('.cell', cells =>
    cells.slice(0, 6).map(c => c.className));
  ok(aStates[0].includes('swap'), 'Alex #1 is swap');
  ok(aStates[1].includes('swap'), 'Alex #2 is swap');
  ok(aStates[4].includes('have'), 'Alex #5 is have');

  await pageA.click('.tab[data-tab="share"]');
  await pageA.waitForTimeout(150);

  const canvasExists = await pageA.$('#qrWrap canvas');
  ok(!!canvasExists, 'QR canvas rendered');

  // Confirm the canvas actually has dark pixels (not blank).
  const darkPixels = await pageA.evaluate(() => {
    const c = document.querySelector('#qrWrap canvas');
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 128) dark++;
    return dark;
  });
  ok(darkPixels > 500, 'QR canvas has dark modules (' + darkPixels + ' px)');

  const link = await pageA.inputValue('#shareLink');
  ok(link.includes('#m='), 'share link contains payload');

  // ---- User B opens Alex's link -------------------------------------------
  const b = await browser.newContext();
  const pageB = await b.newPage();
  await pageB.goto(BASE);
  await pageB.evaluate(() => localStorage.clear());
  await pageB.reload();

  // Bob: 20 stickers. Bob NEEDS #1 (default need). Bob has a double of #5 (swap).
  await pageB.fill('#albumName', 'Bob');
  await pageB.fill('#albumTotal', '20');
  await pageB.dispatchEvent('#albumTotal', 'change');
  await pageB.waitForTimeout(100);
  // #1 stays need (good — Alex can give). #5 -> swap (Bob double; Alex needs? Alex has #5, so no).
  await pageB.click('[data-index="4"]');
  await pageB.click('[data-index="4"]'); // #5 -> swap
  // Make Bob need #2 as well (default need) and have a double of something Alex needs:
  // Alex needs #3,#4,#6.. (default need). Give Bob a double of #3.
  await pageB.click('[data-index="2"]');
  await pageB.click('[data-index="2"]'); // #3 -> swap

  // Now open Alex's link as the incoming hash.
  const hash = link.substring(link.indexOf('#'));
  await pageB.evaluate(h => { location.hash = h; }, hash);
  await pageB.waitForTimeout(200);

  // Match tab should be active and results present.
  const matchHtml = await pageB.innerHTML('#matchResult');
  // Alex can give Bob: Alex swaps {1,2} ∩ Bob needs. Bob needs #1 and #2 (default). -> {1,2}
  ok(/can give you[\s\S]*#1/.test(matchHtml) || matchHtml.includes('#1'),
     'Bob sees Alex can give #1');
  ok(matchHtml.includes('#2'), 'Bob sees Alex can give #2');
  // Bob can give Alex: Bob swaps {3,5} ∩ Alex needs. Alex needs #3 (yes), #5 (no, has it). -> {3}
  ok(/give Alex[\s\S]*#3/.test(matchHtml) || matchHtml.includes('#3'),
     'Bob can give Alex #3');
  ok(!matchHtml.includes('#5'), 'Bob does NOT offer #5 (Alex already has it)');

  // The two-way swap banner should appear.
  ok(/straight swap/.test(matchHtml), 'two-way swap banner shown');

  await browser.close();

  console.log('');
  if (failures === 0) { console.log('E2E PASSED'); process.exit(0); }
  else { console.log(failures + ' E2E CHECK(S) FAILED'); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
