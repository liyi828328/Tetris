import { describe, expect, it } from 'vitest';
// @ts-expect-error The test runtime provides Node; the app excludes Node types.
import { readFileSync } from 'node:fs';

const styles = readFileSync('src/styles.css', 'utf8');

describe('responsive game shell CSS contract', () => {
  it('enables the mobile controls for tablets and short coarse viewports', () => {
    const responsiveStart = styles.indexOf('@media (max-width: 820px),');
    const reducedMotionStart = styles.indexOf(
      '@media (prefers-reduced-motion: reduce)',
    );
    const responsive = styles.slice(responsiveStart, reducedMotionStart);

    expect(responsiveStart).toBeGreaterThanOrEqual(0);
    expect(responsive).toContain(
      '(pointer: coarse) and (max-height: 520px)',
    );
    expect(responsive).toContain('body {\n    overflow: auto;');
    expect(responsive).toContain('grid-template-columns: 1fr 1fr;');
    expect(responsive).toContain('height: min(62dvh, 620px);');
    expect(responsive).toContain('[data-touch-controls] {');
    expect(responsive).toContain('position: fixed;');
    expect(responsive).toContain('grid-template-columns: repeat(4, 1fr);');
  });

  it('hides both the canvas and inert touch controls on WebGL error', () => {
    expect(styles).toContain(
      '[data-webgl-error="true"] [data-game-canvas],\n' +
      '[data-webgl-error="true"] [data-touch-controls]',
    );
  });

  it('styles the rotation-speed controls as an accessible segmented selector', () => {
    const responsiveStart = styles.indexOf('@media (max-width: 820px),');
    const reducedMotionStart = styles.indexOf(
      '@media (prefers-reduced-motion: reduce)',
    );
    const responsive = styles.slice(responsiveStart, reducedMotionStart);

    expect(styles).toContain('.rotation-speed-options {');
    expect(styles).toContain(
      'grid-template-columns: repeat(3, minmax(0, 1fr));',
    );
    expect(styles).toContain('.rotation-speed-options input:checked + span {');
    expect(styles).toContain(
      '.rotation-speed-options input:focus-visible + span {',
    );
    expect(responsive).toContain(
      '.hud--right .rotation-speed-control {\n' +
      '    grid-column: 1 / -1;',
    );
  });
});
