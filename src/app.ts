export function createAppShell(doc: Document): HTMLElement {
  const root = doc.querySelector<HTMLElement>('#app');

  if (!root) {
    throw new Error('Missing #app root');
  }

  root.innerHTML = `
    <main class="game-shell">
      <aside class="hud hud--left" aria-label="游戏状态">
        <dl>
          <div>
            <dt>分数</dt>
            <dd><strong data-score>000000</strong></dd>
          </div>
          <div>
            <dt>最高</dt>
            <dd><strong data-high-score>000000</strong></dd>
          </div>
          <div>
            <dt>境界</dt>
            <dd><strong data-level>1</strong></dd>
          </div>
          <div>
            <dt>连击</dt>
            <dd><strong data-combo>× 0</strong></dd>
          </div>
        </dl>
      </aside>

      <section class="game-stage" data-touch-surface aria-label="3D 圆柱俄罗斯方块">
        <header class="game-title">
          <span class="seal" aria-hidden="true">天工</span>
          <h1>天工局</h1>
        </header>
        <canvas data-game-canvas></canvas>
        <p class="game-status" data-status role="status" aria-live="polite">准备</p>
        <button type="button" data-restart hidden>重新开始</button>
      </section>

      <aside class="hud hud--right" aria-label="方块预览">
        <h2>下一枚</h2>
        <div class="next-piece" data-next-piece aria-label="下一枚方块">T</div>
        <form class="rotation-speed-form">
          <fieldset class="rotation-speed-control" data-rotation-speed-control>
            <legend>转速</legend>
            <div class="rotation-speed-options">
              <label>
                <input type="radio" name="rotation-speed" value="slow" data-rotation-speed checked>
                <span>慢</span>
              </label>
              <label>
                <input type="radio" name="rotation-speed" value="moderate" data-rotation-speed>
                <span>适中</span>
              </label>
              <label>
                <input type="radio" name="rotation-speed" value="fast" data-rotation-speed>
                <span>快速</span>
              </label>
            </div>
          </fieldset>
        </form>
        <label>
          <input type="checkbox" data-reduced-motion>
          降低动态效果
        </label>
      </aside>

      <nav data-touch-controls aria-label="触控操作">
        <button type="button" data-action="rotateClockwise">顺转</button>
        <button type="button" data-action="rotateCounterClockwise">逆转</button>
        <button type="button" data-action="hardDrop">硬降</button>
        <button type="button" data-action="togglePause">暂停</button>
      </nav>
    </main>
  `;

  return root;
}
