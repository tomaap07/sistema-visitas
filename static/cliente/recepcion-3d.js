(() => {
  'use strict';

  window.createReceptionScene = () => {
    const element = id => document.getElementById('reception-' + id);
    const viewport = element('viewport');
    const tools = element('scene-tools');
    const stageMessage = element('stage-message');
    const stageStatus = element('stage-status');
    const retry = element('stage-retry');
    const tag = element('stage-tag');
    const gesture = element('scene-gesture');
    const instructions = element('scene-instructions');
    const label = element('scene-label');
    const selector = element('scene-visits');
    const times = element('scene-times');
    const entry = element('scene-entry');
    const elapsed = element('scene-elapsed');
    const announcement = element('scene-announcement');
    const dateFormat = new Intl.DateTimeFormat('es-CL', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santiago',
    });
    const roomSize = 16;
    let scene, visitMap, selectedId, active, interval;
    let room = 0;
    let generation = 0;

    function showStage(state, message = '') {
      stageMessage.hidden = state === 'ready';
      stageStatus.textContent = message;
      retry.hidden = state !== 'error';
      tag.hidden = tools.hidden = gesture.hidden = state !== 'ready';
      viewport.dataset.state = state;
    }

    function updateElapsed() {
      const visit = visitMap?.get(selectedId);
      if (!visit) return;
      const minutes = Math.max(0, Math.floor((Date.now() - visit.enteredAt) / 60000));
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);
      const hoursAndMinutes = hours ? `${hours % 24} h ${minutes % 60} min` : `${minutes} min`;
      elapsed.textContent = days ? `${days} d ${hoursAndMinutes}` : hoursAndMinutes;
    }

    function showSelection() {
      const visit = visitMap?.get(selectedId);
      selector.value = visit ? String(selectedId) : '';
      times.hidden = !visit;
      if (visit) {
        entry.textContent = dateFormat.format(visit.enteredAt);
        updateElapsed();
      }
      scene?.highlight(selectedId);
    }

    function showRoom(previousVisits) {
      const ids = [...visitMap.keys()];
      const start = room * roomSize;
      scene?.sync(ids.slice(start, start + roomSize), previousVisits, visitMap);
      tag.textContent = ids.length > roomSize
        ? `Entrada y salida · Sala ${room + 1} de ${Math.ceil(ids.length / roomSize)}`
        : 'Entrada y salida';
      if (ids.length > roomSize) {
        instructions.textContent = 'Selecciona una visita para ver su ficha y ubicarla en la sala.';
      } else {
        instructions.textContent = ids.length
          ? 'Toca un Caballero o elige su visita para consultar su ficha.'
          : 'No hay visitas activas en este momento.';
      }
      showSelection();
    }

    function selectVisit(id) {
      if (!visitMap?.has(id)) {
        selectedId = undefined;
        showSelection();
        return;
      }
      selectedId = id;
      const nextRoom = Math.floor([...visitMap.keys()].indexOf(id) / roomSize);
      if (room !== nextRoom) {
        room = nextRoom;
        showRoom(visitMap);
      } else {
        showSelection();
      }
    }

    function update(rows) {
      if (!active || !Array.isArray(rows)) return;
      const next = new Map();
      for (const row of rows) {
        const enteredAt = Date.parse(row.entered_at);
        if (Number.isSafeInteger(row.id) && Number.isFinite(enteredAt)) {
          next.set(row.id, {enteredAt});
        }
      }
      const previous = visitMap;
      visitMap = next;
      const removed = previous && [...previous.keys()].filter(id => !next.has(id));
      const added = previous && [...next.keys()].filter(id => !previous.has(id));
      if (removed?.includes(selectedId)) {
        announcement.textContent = `La visita #${selectedId} ya no está en recepción.`;
        selectedId = undefined;
      } else if (added?.length || removed?.length) {
        announcement.textContent = `Visitas activas: ${next.size}.`;
      }
      const ids = [...next.keys()];
      const orderChanged = ids.some((id, index) => selector.options[index + 1]?.value !== String(id));
      if (orderChanged || selector.options.length !== ids.length + 1) {
        const empty = new Option('Seleccionar visita', '');
        const options = ids.map(id => new Option(`Visita #${id}`, String(id)));
        selector.replaceChildren(empty, ...options);
      }
      selector.hidden = label.hidden = !next.size;
      const index = ids.indexOf(selectedId);
      room = index >= 0
        ? Math.floor(index / roomSize)
        : Math.min(room, Math.max(0, Math.ceil(next.size / roomSize) - 1));
      showRoom(previous);
    }

    async function loadScene() {
      const current = ++generation;
      showStage('loading', 'Cargando el modelo y la sala…');
      try {
        const module = await import('./escena-recepcion.js?v=2');
        if (current !== generation) return;
        const created = await module.createScene(viewport, selectVisit, () => {
          if (current !== generation) return;
          scene?.dispose();
          scene = undefined;
          showStage('error', 'La conexión gráfica se interrumpió. Puedes consultar las visitas en la lista.');
        });
        if (current !== generation) {
          created.dispose();
          return;
        }
        scene = created;
        showStage('ready');
        if (visitMap) showRoom();
      } catch (error) {
        if (current === generation) {
          console.warn('Recepción 3D:', error);
          showStage('error', 'No se pudo abrir la escena 3D. La lista de visitas sigue disponible.');
        }
      }
    }

    for (const button of tools.querySelectorAll('[data-camera]')) {
      button.addEventListener('click', () => scene?.moveCamera(button.dataset.camera));
    }
    retry.addEventListener('click', loadScene);
    selector.addEventListener('change', () => selectVisit(Number(selector.value)));

    return {
      start() {
        if (active) return;
        active = true;
        instructions.textContent = 'Consultando visitas activas…';
        loadScene();
        interval = setInterval(updateElapsed, 15000);
      },
      update,
      stop() {
        active = false;
        generation++;
        clearInterval(interval);
        scene?.dispose();
        scene = visitMap = selectedId = undefined;
        room = 0;
        selector.replaceChildren();
        selector.hidden = label.hidden = times.hidden = true;
        entry.textContent = elapsed.textContent = announcement.textContent = '';
      },
    };
  };
})();
