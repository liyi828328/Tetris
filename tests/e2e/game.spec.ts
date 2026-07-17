import { expect, test as base, type Page } from '@playwright/test';
import type { GameSnapshot } from '../../src/game/types';

type BrowserSnapshot = GameSnapshot;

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

async function installDeterministicRandom(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Math.random = () => 0.5;
  });
}

async function openGame(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('[data-game-canvas]')).toBeVisible();
  await expect.poll(
    () => page.evaluate(() => Boolean(window.__TETRIS_TEST__)),
  ).toBe(true);
}

function snapshot(page: Page): Promise<BrowserSnapshot> {
  return page.evaluate(() => {
    const value = window.__TETRIS_TEST__?.snapshot();
    if (!value) {
      throw new Error('Missing __TETRIS_TEST__ snapshot hook');
    }
    return value;
  });
}

function playerCellCount(value: BrowserSnapshot): number {
  return value.rows.flat().filter((cell) => cell?.source === 'piece').length;
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }))).toEqual({
    clientWidth: await page.evaluate(() => document.documentElement.clientWidth),
    scrollWidth: await page.evaluate(() => document.documentElement.clientWidth),
  });
}

async function expectControlsInsideViewport(page: Page): Promise<void> {
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  const buttons = page.locator('[data-touch-controls] button:visible');
  await expect(buttons).toHaveCount(4);

  for (let index = 0; index < 4; index += 1) {
    const box = await buttons.nth(index).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width + 0.5);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height + 0.5);
  }
}

async function expectSpeedControlAboveTouchControls(page: Page): Promise<void> {
  const control = page.locator('[data-rotation-speed-control]');
  const controls = page.locator('[data-touch-controls]');
  const focusedRadio = page.getByRole('radio', { name: '适中', exact: true });
  await focusedRadio.focus();
  await expect(focusedRadio).toBeFocused();
  const viewport = page.viewportSize();
  const controlBox = await control.boundingBox();
  const controlsBox = await controls.boundingBox();

  expect(viewport).not.toBeNull();
  expect(controlBox).not.toBeNull();
  expect(controlsBox).not.toBeNull();
  expect(controlBox!.y).toBeGreaterThanOrEqual(0);
  expect(controlBox!.y + controlBox!.height)
    .toBeLessThanOrEqual(controlsBox!.y + 0.5);

  const focusedSegmentBox = await focusedRadio
    .locator('xpath=following-sibling::span')
    .boundingBox();
  expect(focusedSegmentBox).not.toBeNull();
  expect(focusedSegmentBox!.y + focusedSegmentBox!.height + 4)
    .toBeLessThanOrEqual(controlsBox!.y + 0.5);

  const segments = control.locator('.rotation-speed-options span');
  await expect(segments).toHaveCount(3);
  for (let index = 0; index < 3; index += 1) {
    const segmentBox = await segments.nth(index).boundingBox();
    expect(segmentBox).not.toBeNull();
    expect(segmentBox!.width).toBeGreaterThanOrEqual(44);
    expect(segmentBox!.height).toBeGreaterThanOrEqual(44);
    expect(segmentBox!.y + segmentBox!.height)
      .toBeLessThanOrEqual(viewport!.height + 0.5);
  }
}

async function expectTitleOutsideCentralPlayfield(page: Page): Promise<void> {
  const title = page.getByRole('heading', { name: '天工局', exact: true });
  await expect(title).toBeVisible();
  const titleBox = await title.locator('..').boundingBox();
  const canvasBox = await page.locator('[data-game-canvas]').boundingBox();

  expect(titleBox).not.toBeNull();
  expect(canvasBox).not.toBeNull();
  const centralPlayfield = {
    bottom: canvasBox!.y + canvasBox!.height,
    left: canvasBox!.x + canvasBox!.width / 3,
    right: canvasBox!.x + canvasBox!.width * 2 / 3,
    top: canvasBox!.y,
  };
  const intersectsCentralPlayfield = !(
    titleBox!.x + titleBox!.width <= centralPlayfield.left ||
    titleBox!.x >= centralPlayfield.right ||
    titleBox!.y + titleBox!.height <= centralPlayfield.top ||
    titleBox!.y >= centralPlayfield.bottom
  );

  expect(intersectsCentralPlayfield).toBe(false);
}

async function expectMobileScoresSeparated(page: Page): Promise<void> {
  const metrics = await page.locator(
    '[data-score], [data-high-score]',
  ).evaluateAll((elements) => elements.map((element) => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    return {
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      textLeft: text.left,
      textRight: text.right,
    };
  }));

  expect(metrics).toHaveLength(2);
  for (const value of metrics) {
    expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth);
  }
  expect(metrics[0]!.textRight + 4).toBeLessThanOrEqual(
    metrics[1]!.textLeft,
  );
}

test('@desktop keyboard controls move, rotate, hard drop once, and pause', async ({ page }) => {
  await installDeterministicRandom(page);
  await openGame(page);

  await expect.poll(async () => (await snapshot(page)).active?.column).toBe(22);

  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await snapshot(page)).active?.column).toBe(21);
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await snapshot(page)).active?.column).toBe(22);
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await snapshot(page)).active?.rotation).toBe(1);
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await snapshot(page)).active?.rotation).toBe(0);

  const beforeDrop = await snapshot(page);
  expect(playerCellCount(beforeDrop)).toBe(0);
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect.poll(async () => playerCellCount(await snapshot(page))).toBe(4);
  await expect.poll(async () => (await snapshot(page)).active?.kind)
    .toBe(beforeDrop.next);

  await page.keyboard.press('Escape');
  await expect.poll(async () => (await snapshot(page)).phase).toBe('paused');
  await expect(page.locator('[data-status]')).toHaveText('已暂停');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await snapshot(page)).phase).toBe('playing');
  await expect(page.locator('[data-status]')).toHaveText('旋转中');
});

test('@desktop rotation speed defaults slow, remains keyboard-safe, and persists', async ({ page }) => {
  await installDeterministicRandom(page);
  await openGame(page);

  const speedGroup = page.locator('[data-rotation-speed-control]');
  const slow = page.getByRole('radio', { name: '慢', exact: true });
  const moderate = page.getByRole('radio', { name: '适中', exact: true });
  const fast = page.getByRole('radio', { name: '快速', exact: true });

  await expect(speedGroup).toBeVisible();
  await expect(slow).toBeChecked();
  await expect(moderate).not.toBeChecked();
  await expect(fast).not.toBeChecked();

  const activeColumn = (await snapshot(page)).active?.column;
  await slow.focus();
  await page.keyboard.press('ArrowRight');
  await expect(moderate).toBeChecked();
  await expect.poll(async () => (await snapshot(page)).active?.column)
    .toBe(activeColumn);

  await fast.check();
  await expect.poll(() => page.evaluate(() => {
    const raw = window.localStorage.getItem('tiangong-cylindrical-tetris');
    return raw === null
      ? undefined
      : (JSON.parse(raw) as { rotationSpeed?: unknown }).rotationSpeed;
  })).toBe('fast');

  await openGame(page);
  await expect(fast).toBeChecked();
});

test('@desktop native Space and forbidden hold keys do not trigger gameplay', async ({ page }) => {
  await installDeterministicRandom(page);
  await openGame(page);

  const checkbox = page.locator('[data-reduced-motion]');
  const scrollBefore = await page.evaluate(() => ({
    x: window.scrollX,
    y: window.scrollY,
  }));
  await checkbox.focus();
  await page.keyboard.press('Space');
  await expect(checkbox).toBeChecked();
  expect(await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY })))
    .toEqual(scrollBefore);
  expect(playerCellCount(await snapshot(page))).toBe(0);

  await checkbox.evaluate((element) => element.blur());
  const beforeForbidden = await snapshot(page);
  await page.keyboard.press('KeyC');
  await page.keyboard.press('KeyH');
  const afterForbidden = await snapshot(page);
  expect({
    active: afterForbidden.active && {
      column: afterForbidden.active.column,
      kind: afterForbidden.active.kind,
      rotation: afterForbidden.active.rotation,
    },
    next: afterForbidden.next,
    phase: afterForbidden.phase,
    playerCells: playerCellCount(afterForbidden),
  }).toEqual({
    active: beforeForbidden.active && {
      column: beforeForbidden.active.column,
      kind: beforeForbidden.active.kind,
      rotation: beforeForbidden.active.rotation,
    },
    next: beforeForbidden.next,
    phase: beforeForbidden.phase,
    playerCells: playerCellCount(beforeForbidden),
  });
  await expect(page.locator('[data-action="hold"], [data-action="softDrop"]'))
    .toHaveCount(0);
  await expect(page.getByText(/暂存|软降|Hold/i)).toHaveCount(0);
});

test('@mobile portrait touch controls, swipe, layout, and actions work', async ({ page }) => {
  await installDeterministicRandom(page);
  await openGame(page);

  const controls = page.locator('[data-touch-controls]');
  const buttons = controls.getByRole('button');
  await expect(buttons).toHaveCount(4);
  await expect(buttons).toHaveText(['顺转', '逆转', '硬降', '暂停']);
  await expect(page.locator('[data-rotation-speed-control]')).toBeVisible();
  await expect(page.getByRole('radio', { name: '慢', exact: true })).toBeChecked();
  await expectControlsInsideViewport(page);
  await expectNoHorizontalOverflow(page);
  await expectMobileScoresSeparated(page);

  const initialColumn = (await snapshot(page)).active!.column;
  const surface = page.locator('[data-touch-surface]');
  await surface.dispatchEvent('pointerdown', {
    clientX: 220,
    isPrimary: true,
    pointerId: 17,
    pointerType: 'touch',
  });
  await surface.dispatchEvent('pointerup', {
    clientX: 124,
    isPrimary: true,
    pointerId: 17,
    pointerType: 'touch',
  });
  await expect.poll(async () => (await snapshot(page)).active?.column)
    .toBe((initialColumn - 4 + 48) % 48);

  await controls.getByRole('button', { name: '顺转', exact: true }).click();
  await expect.poll(async () => (await snapshot(page)).active?.rotation).toBe(1);
  await controls.getByRole('button', { name: '逆转', exact: true }).click();
  await expect.poll(async () => (await snapshot(page)).active?.rotation).toBe(0);

  const beforeDrop = await snapshot(page);
  await controls.getByRole('button', { name: '硬降', exact: true }).click();
  await expect.poll(async () => playerCellCount(await snapshot(page))).toBe(4);
  await expect.poll(async () => (await snapshot(page)).active?.kind)
    .toBe(beforeDrop.next);

  await controls.getByRole('button', { name: '暂停', exact: true }).click();
  await expect.poll(async () => (await snapshot(page)).phase).toBe('paused');
  await expect(page.locator('[data-status]')).toHaveText('已暂停');
});

for (const viewport of [
  { width: 320, height: 480 },
  { width: 480, height: 320 },
  { width: 567, height: 320 },
  { width: 568, height: 320 },
  { width: 599, height: 390 },
  { width: 844, height: 390 },
]) {
  test(
    `@mobile short coarse layout ${viewport.width}x${viewport.height} keeps controls and content in view`,
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await installDeterministicRandom(page);
      await openGame(page);

      await expect(page.locator('[data-rotation-speed-control]')).toBeVisible();
      await expectSpeedControlAboveTouchControls(page);
      await expectControlsInsideViewport(page);
      await expectNoHorizontalOverflow(page);
      const rightHudBox = await page.locator('.hud--right').boundingBox();
      const touchControlsBox = await page.locator('[data-touch-controls]')
        .boundingBox();
      expect(rightHudBox).not.toBeNull();
      expect(touchControlsBox).not.toBeNull();
      expect(rightHudBox!.y + rightHudBox!.height)
        .toBeLessThanOrEqual(touchControlsBox!.y + 0.5);
      if (viewport.width > viewport.height) {
        await expectTitleOutsideCentralPlayfield(page);
      }
      for (const selector of ['.game-stage', '.hud--left', '.hud--right']) {
        const box = await page.locator(selector).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width)
          .toBeLessThanOrEqual(viewport.width + 0.5);
      }
    },
  );
}

test('@mobile forced-colors keeps selected and focused speed segments distinct', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await installDeterministicRandom(page);
  await openGame(page);

  const systemColors = await page.evaluate(() => {
    const color = (value: string) => {
      const swatch = document.createElement('span');
      swatch.style.color = value;
      document.body.append(swatch);
      const computed = getComputedStyle(swatch).color;
      swatch.remove();
      return computed;
    };

    return {
      highlight: color('Highlight'),
      highlightText: color('HighlightText'),
    };
  });
  const slow = page.getByRole('radio', { name: '慢', exact: true });
  const slowSegment = slow.locator('xpath=following-sibling::span');
  const selectedStyles = await slowSegment.evaluate((segment) => {
    const styles = getComputedStyle(segment);
    return {
      backgroundColor: styles.backgroundColor,
      color: styles.color,
      outlineColor: styles.outlineColor,
      outlineStyle: styles.outlineStyle,
      outlineWidth: styles.outlineWidth,
    };
  });

  expect(selectedStyles).toMatchObject({
    backgroundColor: systemColors.highlight,
    color: systemColors.highlightText,
    outlineColor: systemColors.highlightText,
    outlineStyle: 'solid',
    outlineWidth: '2px',
  });

  const moderate = page.getByRole('radio', { name: '适中', exact: true });
  await moderate.focus();
  await expect(moderate).toBeFocused();
  const focusedStyles = await moderate.locator('xpath=following-sibling::span')
    .evaluate((segment) => {
      const styles = getComputedStyle(segment);
      return {
        outlineColor: styles.outlineColor,
        outlineOffset: styles.outlineOffset,
        outlineStyle: styles.outlineStyle,
        outlineWidth: styles.outlineWidth,
      };
    });

  expect(focusedStyles).toMatchObject({
    outlineColor: systemColors.highlight,
    outlineOffset: '2px',
    outlineStyle: 'solid',
    outlineWidth: '2px',
  });
});

test('@desktop WebGL context loss is terminal until real restoration', async ({ page }) => {
  await installDeterministicRandom(page);
  await openGame(page);

  const canvas = page.locator('[data-game-canvas]');
  await canvas.dispatchEvent('webglcontextlost', { cancelable: true });
  await expect(page.locator('#app')).toHaveAttribute('data-webgl-context', 'lost');
  await expect(page.locator('#app')).not.toHaveAttribute('data-webgl-error');
  await expect(page.locator('[data-status]')).toHaveText(
    'WebGL 上下文已丢失，游戏已暂停，正在等待恢复。',
  );
  await expect.poll(async () => (await snapshot(page)).phase).toBe('paused');

  const stateAfterLoss = await snapshot(page);
  const canvasAfterLoss = await canvas.screenshot();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  await page.evaluate(() => {
    window.__TETRIS_TEST__?.playEffect([10, 11, 12, 13]);
  });
  await page.waitForTimeout(200);

  expect(await snapshot(page)).toEqual(stateAfterLoss);
  expect((await canvas.screenshot()).equals(canvasAfterLoss)).toBe(true);
  await expect(page.locator('[data-status]')).toHaveText(
    'WebGL 上下文已丢失，游戏已暂停，正在等待恢复。',
  );
  // A synthetic restored event is not a faithful GPU restoration. Task 11's
  // renderer/runtime unit tests cover successful and terminal restoration.
});

test('@desktop unsupported WebGL2 shows the safe fallback', async ({ page }) => {
  await installDeterministicRandom(page);
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value(this: HTMLCanvasElement, contextId: string, ...args: unknown[]) {
        if (contextId === 'webgl2') {
          return null;
        }
        return Reflect.apply(getContext, this, [contextId, ...args]);
      },
      writable: true,
    });
  });

  await page.goto('/');
  await expect(page.locator('[data-status]')).toHaveText(
    '当前浏览器不支持 WebGL2，请使用最新版 Safari、Chrome 或 Edge。',
  );
  await expect(page.locator('#app')).toHaveAttribute('data-webgl-error', 'true');
  await expect(page.locator('[data-game-canvas]')).toBeHidden();
  await expect(page.locator('[data-touch-controls]')).toBeHidden();
  expect(await page.evaluate(() => window.__TETRIS_TEST__))
    .toBeUndefined();
});

test('@desktop approved full-screen composition matches its snapshot', async ({ page }) => {
  await installDeterministicRandom(page);
  await openGame(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-status]')).toHaveText('已暂停');
  await expect(page.getByRole('heading', { name: '天工局' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: '游戏状态' }))
    .toBeVisible();
  await expect(page.getByRole('complementary', { name: '方块预览' }))
    .toBeVisible();

  const shellBox = await page.locator('.game-shell').boundingBox();
  const leftHudBox = await page.locator('.hud--left').boundingBox();
  const canvasBox = await page.locator('[data-game-canvas]').boundingBox();
  const rightHudBox = await page.locator('.hud--right').boundingBox();
  expect(shellBox).toMatchObject({ height: 1117, width: 1728, x: 0, y: 0 });
  expect(leftHudBox).not.toBeNull();
  expect(canvasBox).not.toBeNull();
  expect(rightHudBox).not.toBeNull();
  expect(canvasBox!.height).toBe(890);
  expect(leftHudBox!.x + leftHudBox!.width).toBeLessThan(canvasBox!.x);
  expect(rightHudBox!.x).toBeGreaterThan(canvasBox!.x + canvasBox!.width);

  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  });

  await expect(page.locator('.game-shell')).toHaveScreenshot(
    'desktop-game-shell.png',
    {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    },
  );
  await expect(page.locator('[data-game-canvas]')).toHaveScreenshot(
    'desktop-game-canvas.png',
    {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    },
  );
});
