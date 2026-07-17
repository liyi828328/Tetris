import {
  expect,
  test as base,
  type Page,
  type TestInfo,
} from '@playwright/test';

interface PerformanceResult {
  browser: {
    renderer: string;
    userAgent: string;
    vendor: string;
  };
  longFrames: number;
  p95: number;
  samples: number;
}

const test = base.extend<{ browserErrorMonitor: void }>({
  browserErrorMonitor: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') {
          errors.push(`console: ${message.text()}`);
        }
      });
      page.on('pageerror', (error) => {
        errors.push(`page: ${error.message}`);
      });

      await use();

      expect(errors, 'unexpected browser console/page errors').toEqual([]);
    },
    { auto: true },
  ],
});

async function sampleFrames(
  page: Page,
  effectRows: number[] | null,
): Promise<PerformanceResult> {
  return page.evaluate(async (rows) => {
    const frame = (): Promise<number> => new Promise(requestAnimationFrame);
    for (let count = 0; count < 60; count += 1) {
      await frame();
    }

    if (rows) {
      const hook = window.__TETRIS_TEST__;
      if (!hook) {
        throw new Error('Missing __TETRIS_TEST__ effect hook');
      }
      hook.playEffect(rows);
    }

    const durations: number[] = [];
    let previous = await frame();
    while (durations.length < 240) {
      const now = await frame();
      durations.push(now - previous);
      previous = now;
    }
    durations.sort((left, right) => left - right);

    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-game-canvas]',
    );
    const gl = canvas?.getContext('webgl2');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return {
      browser: {
        renderer: debug && gl
          ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
          : String(gl?.getParameter(gl.RENDERER) ?? 'unavailable'),
        userAgent: navigator.userAgent,
        vendor: navigator.vendor,
      },
      longFrames: durations.filter((duration) => duration > 50).length,
      p95: durations[Math.floor(durations.length * 0.95)] ?? 999,
      samples: durations.length,
    };
  }, effectRows);
}

async function recordMetrics(
  testInfo: TestInfo,
  label: string,
  result: PerformanceResult,
): Promise<void> {
  const description = JSON.stringify(result);
  testInfo.annotations.push({ type: `${label}-metrics`, description });
  await testInfo.attach(`${label}-metrics.json`, {
    body: JSON.stringify(result, null, 2),
    contentType: 'application/json',
  });
  console.log(`${label} performance: ${description}`);
}

async function expectDragonEffectVisible(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-status]')).toHaveText('已暂停');
  const canvas = page.locator('[data-game-canvas]');
  const before = await canvas.screenshot();
  await page.evaluate(() => {
    window.__TETRIS_TEST__?.playEffect([10, 11, 12, 13]);
  });
  await expect.poll(
    async () => !(await canvas.screenshot()).equals(before),
    { intervals: [16, 33, 50], timeout: 1_000 },
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-status]')).toHaveText('旋转中');
}

test('@desktop normal render loop has no sustained long-frame regression', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect.poll(
    () => page.evaluate(() => Boolean(window.__TETRIS_TEST__)),
  ).toBe(true);

  const result = await sampleFrames(page, null);
  await recordMetrics(testInfo, 'normal', result);
  expect(result.samples).toBe(240);
  expect(result.longFrames).toBeLessThanOrEqual(2);
  expect(result.p95).toBeLessThan(25);
});

test('@desktop four-ring dragon effect has no sustained long-frame regression', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    Math.random = () => 0.5;
  });
  await page.goto('/');
  await expect.poll(
    () => page.evaluate(() => Boolean(window.__TETRIS_TEST__)),
  ).toBe(true);

  await expectDragonEffectVisible(page);
  const result = await sampleFrames(page, [10, 11, 12, 13]);
  await recordMetrics(testInfo, 'dragon', result);
  expect(result.samples).toBe(240);
  expect(result.longFrames).toBeLessThanOrEqual(2);
  expect(result.p95).toBeLessThan(25);
});
