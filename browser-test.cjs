const pw = require('playwright-core'),
  assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const file = pathToFileURL(path.resolve(process.argv[2] || 'dist/Breuklijn.html')).href;
(async () => {
  const browser = await pw.chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    for (const mode of ['locked', 'fallback', 'touch']) {
      const mobile = mode === 'touch';
      const page = await browser.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
        isMobile: mobile,
        hasTouch: mobile,
        offline: true,
      });
      const errors = [];
      page
        .on('pageerror', (e) => errors.push(e.message))
        .on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text().slice(0, 200));
        });
      if (mode === 'fallback') {
        await page.addInitScript(() => {
          Element.prototype.requestPointerLock = () =>
            Promise.reject(new DOMException('Denied', 'NotAllowedError'));
        });
      }
      await page.goto(file);
      const ui = (s) => page.locator(s),
        click = async (s) => (mobile ? ui(s).tap() : ui(s).click()),
        waitMode = (want) =>
          page.waitForFunction((m) => document.querySelector('#view').dataset.lookMode === m, want, {
            timeout: 6000,
          }),
        waitFrames = (count) =>
          page.evaluate(async (frames) => {
            while (frames--) await new Promise((resolve) => requestAnimationFrame(resolve));
          }, count),
        assertCenter = async () => {
          const rect = await ui('#target').boundingBox();
          const { width, height } = page.viewportSize();
          assert.equal(rect.x + rect.width / 2, width / 2);
          assert.equal(rect.y + rect.height / 2, height / 2);
        },
        pause = async () => {
          if (mobile) await click('#pause');
          else await page.keyboard.press('Escape');
          await waitMode('paused');
          assert(!(await page.evaluate(() => document.pointerLockElement !== null)));
        },
        score = async () => parseInt(await ui('#score').innerText(), 10);
      await ui('#loading').waitFor({ state: 'hidden', timeout: 15000 });
      await waitFrames(2);
      assert.equal(await ui('#levels button').count(), 4);
      assert.equal(await ui('#levels button[aria-pressed=true] span').textContent(), 'Middel');
      assert.equal(await ui('#pause svg').evaluate((e) => getComputedStyle(e).fill), 'rgb(255, 255, 255)');
      if (!process.argv[2] && mode !== 'fallback')
        await page.screenshot({ path: mobile ? 'dist/mobile.png' : 'dist/desktop.png' });
      await click('#levels button:nth-child(3)');
      await click('#sound');
      assert.equal(await ui('#sound').getAttribute('aria-pressed'), 'false');
      if (!mobile) {
        await waitMode('start');
        if (mode === 'locked') await page.mouse.click(180, 715);
        else await click('#start');
        await waitMode(mode);
        assert.equal(
          await page.evaluate(() => document.pointerLockElement === document.querySelector('#view')),
          mode === 'locked',
        );
        await waitFrames(8);
        assert.equal(await ui('#gain').textContent(), '', 'Capturing the mouse fired a pulse');
        // Moving without a button must turn the camera. Aim at clear sky, then
        // return to the start view without moving the off-center mouse.
        await page.mouse.move(180, 65, { steps: 5 });
        await waitFrames(2);
        await assertCenter();
        await page.mouse.down();
        await page.mouse.up();
        await page.waitForTimeout(600);
        await pause();
        assert.equal(await score(), 0, 'Moving the mouse should have aimed at the sky');
        await click('#resume');
        await waitMode(mode);
        await page.keyboard.press('KeyC');
        await page.keyboard.press('Digit4');
        await page.keyboard.press('KeyT');
        await waitFrames(2);
        await page.mouse.down();
        await page.mouse.up();
      } else {
        await click('#slow');
        // The finger is above the skyline, but the reticle is on the tower.
        await page.touchscreen.tap(155, 87);
      }
      await assertCenter();
      assert.equal(await ui('#slow').getAttribute('aria-pressed'), 'true');
      await page.waitForFunction(() => document.querySelector('#gain').textContent.length > 0, null, {
        timeout: 6000,
      });
      if (mode === 'locked') {
        await page.evaluate(() => document.exitPointerLock());
        await waitMode('paused');
      } else await pause();
      console.log(mode, await ui('#score').innerText());
      assert((await score()) > 0);
      await click('#quality');
      await click('#shake');
      await click('#menuSlow');
      await click('#menuLevels button:nth-child(2)');
      assert.equal(await ui('#levels button[aria-pressed=true] span').textContent(), 'Middel');
      await click('#reset');
      await waitMode(mode);
      await waitFrames(4);
      await pause();
      assert.equal(await score(), 0);
      await click('#resume');
      await waitMode(mode);
      if (!mobile) {
        await page.keyboard.down('w');
        await page.waitForTimeout(180);
        await page.keyboard.up('w');
        await page.keyboard.press('KeyC');
        await page.keyboard.press('KeyV');
        assert.equal(await ui('#toast').textContent(), 'De Kadetorens');
        await page.keyboard.press('Space');
        await page.waitForFunction(() => document.querySelector('#gain').getAnimations().length > 0, null, {
          timeout: 6000,
        });
        await page.keyboard.press('KeyP');
        await waitMode('paused');
        assert((await score()) > 0);
        await page.keyboard.press('KeyP');
        await waitMode(mode);
      } else {
        await pause();
        await click('#goPark');
        await waitMode('touch');
        await pause();
        await click('#goQuay');
        await waitMode('touch');
      }
      assert.deepEqual(errors, []);
      console.log(mode + ' OK');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
