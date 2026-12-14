(() => {
  'use strict';
  let dialog, surface, player, expand, launcher;

  function makePlayer() {
    dialog = document.createElement('dialog');
    dialog.className = 'ha-game-window';
    dialog.setAttribute('aria-labelledby', 'ha-game-title');
    dialog.innerHTML = `
      <div class="ha-game-surface"><div class="ha-game-tools">
        <h2 id="ha-game-title">Hollow Knight</h2>
        <button class="button button-secondary" type="button" data-expand>Pantalla completa</button>
        <button class="button button-secondary" type="button" data-close>Cerrar</button>
      </div>
      <iframe title="Reproductor de Hollow Knight" referrerpolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin allow-downloads allow-pointer-lock"
        allow="fullscreen; autoplay; gamepad" allowfullscreen></iframe></div>`;
    document.body.append(dialog);
    surface = dialog.querySelector('.ha-game-surface');
    player = dialog.querySelector('iframe');
    expand = dialog.querySelector('[data-expand]');

    function updateSizeLabel() {
      expand.textContent = document.fullscreenElement === surface || dialog.classList.contains('ha-game-expanded')
        ? 'Reducir ventana' : 'Pantalla completa';
    }
    expand.addEventListener('click', async () => {
      if (document.fullscreenElement === surface) {
        await document.exitFullscreen();
      } else if (dialog.classList.contains('ha-game-expanded')) {
        dialog.classList.remove('ha-game-expanded');
      } else {
        try {
          await surface.requestFullscreen();
        } catch {
          dialog.classList.add('ha-game-expanded');
        }
      }
      updateSizeLabel();
    });
    document.addEventListener('fullscreenchange', updateSizeLabel);
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      if (document.fullscreenElement === surface) document.exitFullscreen().catch(() => {});
      dialog.classList.remove('ha-game-expanded');
      player.removeAttribute('src');
      updateSizeLabel();
      launcher?.focus();
    });
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('button[data-game-player]');
    if (!trigger) return;
    if (!dialog) makePlayer();
    launcher = trigger;
    player.src = trigger.dataset.gamePlayer;
    dialog.showModal();
  });
})();
