(() => {
  'use strict';

  for (const trigger of document.querySelectorAll('[data-mobile-menu]')) {
    const close = () => trigger.setAttribute('aria-expanded', 'false');
    trigger.addEventListener('click', () => {
      trigger.setAttribute('aria-expanded', String(trigger.getAttribute('aria-expanded') !== 'true'));
    });
    trigger.parentElement.addEventListener('keydown', event => {
      if (event.key === 'Escape' && trigger.getAttribute('aria-expanded') === 'true') {
        close();
        trigger.focus();
      }
    });
    trigger.parentElement.addEventListener('click', event => {
      if (event.target.closest('[data-menu-panel] a')) close();
    });
  }

  function bindWidget(launcher, widget, onOpen) {
    launcher.addEventListener('click', () => {
      onOpen?.();
      widget.showModal();
      launcher.setAttribute('aria-expanded', 'true');
    });
    widget.addEventListener('close', () => {
      launcher.setAttribute('aria-expanded', 'false');
      if (!launcher.hidden) launcher.focus();
    });
    window.addEventListener('load', () => {
      const player = document.querySelector('.ha-player');
      if (!player) return;
      const position = () => {
        const bounds = player.getBoundingClientRect();
        launcher.style.bottom = Math.min(window.innerHeight - 74,
          window.innerHeight - bounds.top + 10) + 'px';
      };
      new ResizeObserver(position).observe(player);
      window.addEventListener('resize', position);
      position();
    });
  }

  const native = document.querySelector('#ha-assistant-launch');
  if (native) {
    const widget = document.getElementById('ha-assistant-widget');
    const frame = widget.querySelector('iframe');
    bindWidget(native, widget, () => {
      if (!frame.hasAttribute('src')) frame.src = frame.dataset.url;
    });
  }

  window.createAssistantWidget = (request, base) => {
    const root = document.getElementById('client-assistant');
    root.innerHTML = `
      <button class="ha-assistant-launch" type="button" aria-label="Abrir asistente IA"
              aria-haspopup="dialog" aria-controls="ha-assistant-widget" aria-expanded="false" hidden>
        <img src="ambient/recursos-hollow/personajes/knight.png" alt="">
      </button>
      <dialog class="ha-assistant-widget" id="ha-assistant-widget" aria-labelledby="ha-assistant-heading">
        <header><h2 id="ha-assistant-heading">Asistente IA</h2>
          <form method="dialog"><button aria-label="Cerrar asistente">×</button></form>
        </header>
        <div class="ha-assistant-panel ha-assistant-client">
          <div class="ha-assistant-chat" role="log" aria-label="Conversación"></div>
          <form class="ha-assistant-compose">
            <label for="ha-assistant-message">Mensaje</label>
            <textarea id="ha-assistant-message" maxlength="500" rows="2" required></textarea>
            <button class="button" type="submit">Enviar</button>
            <button class="ha-assistant-reset" type="button">Nueva conversación</button>
            <p class="ha-assistant-status" role="status"></p>
          </form>
        </div>
      </dialog>`;
    const launcher = root.querySelector('.ha-assistant-launch');
    const widget = root.querySelector('dialog');
    const chat = root.querySelector('.ha-assistant-chat');
    const form = root.querySelector('.ha-assistant-compose');
    const input = form.querySelector('textarea');
    const send = form.querySelector('[type=submit]');
    const reset = form.querySelector('.ha-assistant-reset');
    const status = form.querySelector('[role=status]');
    let conversation, controller, username;

    function addMessage(author, value) {
      const article = document.createElement('article');
      const heading = document.createElement('strong');
      const body = document.createElement('p');
      heading.textContent = author;
      body.textContent = value;
      article.append(heading, body);
      chat.append(article);
      chat.scrollTop = chat.scrollHeight;
      return article;
    }

    function clear() {
      controller?.abort();
      controller = conversation = undefined;
      chat.replaceChildren();
      input.value = status.textContent = '';
      input.disabled = send.disabled = false;
      if (username) addMessage('Asistente IA', `¡Hola, ${username}! ¿En qué te ayudo?`);
    }

    reset.addEventListener('click', () => {
      clear();
      input.focus();
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const message = input.value.trim();
      if (!message || controller) return;
      const pending = new AbortController();
      controller = pending;
      input.disabled = send.disabled = true;
      status.textContent = 'Procesando consulta…';
      const question = addMessage('Tú', message);
      try {
        const result = await request('/api/asistente/', {
          method: 'POST', data: {message, conversation}, signal: pending.signal,
        });
        if (pending !== controller) return;
        conversation = result.conversation;
        const article = addMessage('Asistente IA', result.reply);
        for (const row of result.rows) {
          const p = document.createElement('p');
          p.textContent = row;
          article.append(p);
        }
        for (const [path, label] of result.links) {
          if (!path.startsWith('/admin/')) continue;
          const link = document.createElement('a');
          link.className = 'button';
          link.href = base + path;
          link.textContent = label;
          article.append(link);
        }
        chat.scrollTop = chat.scrollHeight;
        input.value = status.textContent = '';
      } catch (error) {
        if (pending === controller) {
          question.remove();
          status.textContent = error.message || 'No se pudo enviar el mensaje. Inténtalo de nuevo.';
        }
      } finally {
        if (pending === controller) {
          controller = undefined;
          input.disabled = send.disabled = false;
          if (widget.open) input.focus();
        }
      }
    });

    bindWidget(launcher, widget, () => {
      if (!chat.children.length) clear();
    });
    return {
      show(name) {
        username = name;
        launcher.hidden = false;
        clear();
      },
      hide() {
        username = undefined;
        launcher.hidden = true;
        if (widget.open) widget.close();
        clear();
      },
    };
  };
})();
