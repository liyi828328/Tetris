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
            <dd><strong data-score>0</strong></dd>
          </div>
          <div>
            <dt>境界</dt>
            <dd><strong data-level>1</strong></dd>
          </div>
          <div>
            <dt>连击</dt>
            <dd><strong data-combo>0</strong></dd>
          </div>
        </dl>
      </aside>

      <section class="game-stage" aria-label="3D 圆柱俄罗斯方块">
        <header class="game-title">
          <span class="seal" aria-hidden="true">天工</span>
          <h1>天工局</h1>
        </header>
        <canvas data-game-canvas></canvas>
        <p class="game-status" role="status" aria-live="polite">准备就绪</p>
      </section>

      <aside class="hud hud--right" aria-label="方块预览">
        <h2>下一枚</h2>
        <div class="next-piece" data-next-piece aria-label="下一枚方块"></div>
      </aside>
    </main>
  `;

  return root;
}
