import assert from 'node:assert/strict';

// Hold the requested route chunk, then freeze browser timers before releasing
// it. The page must reveal on module resolution, even if no retry timer fires.
export async function verifyDeferredRoute(page, origin, path, chunk, heading) {
  let releaseChunk;
  let chunkRequested;
  const release = new Promise((resolve) => { releaseChunk = resolve; });
  const requested = new Promise((resolve) => { chunkRequested = resolve; });
  await page.clock.install();
  await page.route(chunk, async (route) => {
    chunkRequested();
    await release;
    await route.continue();
  });
  let waitTimeout;
  try {
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    await Promise.race([requested, new Promise((_, reject) => {
      waitTimeout = setTimeout(() => reject(new Error(`Route chunk not requested for ${path}`)), 10000);
    })]);
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 50));
    const before = await page.evaluate(() => ({
      time: performance.now(),
      heading: document.querySelector('main h1')?.textContent,
    }));
    assert.equal(before.heading, undefined);
    releaseChunk();
    let revealed = false;
    // Poll in Node so waiting does not advance the browser's frozen clock.
    for (let attempt = 0; attempt < 200 && !revealed; attempt += 1) {
      revealed = await page.evaluate((text) => document.querySelector('main h1')?.textContent === text, heading);
      if (!revealed) await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.ok(revealed, `Route ${path} waited for a timer after the module resolved`);
    assert.equal(await page.evaluate(() => performance.now()), before.time);
  } finally {
    clearTimeout(waitTimeout);
    releaseChunk();
    await page.clock.resume();
    await page.unroute(chunk);
  }
}
