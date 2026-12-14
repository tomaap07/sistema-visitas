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
    const roomControls = element('room-controls');
    const roomStatus = element('room-status');
    const previousRoom = element('room-previous');
    const nextRoom = element('room-next');
    const instructions = element('scene-instructions');
    const label = element('scene-label');
    const selector = element('scene-visits');
    const times = element('scene-times');
    const entry = element('scene-entry');
    const elapsed = element('scene-elapsed');
    const scheduled = element('scene-scheduled');
    const exitTime = element('scene-exit');
    const announcement = element('scene-announcement');
    const timeFormat = new Intl.DateTimeFormat('es-CL', {
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Santiago',
    });
    const roomSize = 16;
    let scene, visitMap, selectedId, active, interval;
    let room = 0;
    let occupancy = [];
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
      scheduled.hidden = !Number.isFinite(visit?.scheduledExit);
      if (visit) {
        entry.textContent = timeFormat.format(visit.enteredAt);
        if (!scheduled.hidden) exitTime.textContent = timeFormat.format(visit.scheduledExit);
        updateElapsed();
      }
      scene?.highlight(selectedId);
    }

    function lastRoom() {
      const occupied = occupancy.length - 1;
      const available = occupancy[occupied] === roomSize ? occupied + 1 : occupied;
      return Math.max(room, available);
    }

    function showRoom(previousVisits) {
      const ids = [];
      for (const [id, visit] of visitMap) {
        if (visit.room === room) ids.push(id);
      }
      scene?.sync(ids, previousVisits, visitMap);
      const last = lastRoom();
      tag.textContent = last ? `Entrada y salida · Escenario ${room + 1}` : 'Entrada y salida';
      roomControls.hidden = last === 0;
      previousRoom.hidden = room === 0;
      nextRoom.hidden = room >= last;
      const summary = `Escenario ${room + 1} · ${ids.length} de ${roomSize} puestos ocupados`;
      if (roomStatus.textContent !== summary) roomStatus.textContent = summary;
      if (!ids.length) {
        instructions.textContent = visitMap.size
          ? 'Este escenario está vacío. Se usa cuando se llenan los anteriores.'
          : 'No hay visitas activas en este momento.';
      } else if (last) {
        instructions.textContent = 'Selecciona una visita para ver su ficha y ubicarla en la sala.';
      } else {
        instructions.textContent = 'Toca un Caballero o elige su visita para consultar su ficha.';
      }
      showSelection();
    }

    function selectVisit(id) {
      const visit = visitMap?.get(id);
      if (!visit) {
        selectedId = undefined;
        showSelection();
        return;
      }
      selectedId = id;
      if (room !== visit.room) {
        room = visit.room;
        showRoom(visitMap);
      } else {
        showSelection();
      }
    }

    function navigateRoom(direction) {
      const target = room + direction;
      if (!visitMap || target < 0 || target > lastRoom()) return;
      selectedId = undefined;
      room = target;
      showRoom(visitMap);
      (roomControls.hidden ? instructions : roomStatus).focus({preventScroll: true});
    }

    function update(rows) {
      if (!active || !Array.isArray(rows)) return;
      const previous = visitMap;
      const next = new Map();
      occupancy = [];
      for (const row of rows) {
        const enteredAt = Date.parse(row.entered_at);
        if (!Number.isSafeInteger(row.id) || !Number.isFinite(enteredAt) || next.has(row.id)) continue;
        const assigned = previous?.get(row.id)?.room;
        next.set(row.id, {enteredAt, room: assigned, scheduledExit: Date.parse(row.scheduled_exit_at)});
        if (assigned !== undefined) occupancy[assigned] = (occupancy[assigned] ?? 0) + 1;
      }
      let available = 0;
      for (const visit of next.values()) {
        if (visit.room !== undefined) continue;
        while (occupancy[available] === roomSize) available++;
        visit.room = available;
        occupancy[available] = (occupancy[available] ?? 0) + 1;
      }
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
    previousRoom.addEventListener('click', () => navigateRoom(-1));
    nextRoom.addEventListener('click', () => navigateRoom(1));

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
        occupancy = [];
        roomControls.hidden = true;
        roomStatus.textContent = '';
        selector.replaceChildren();
        selector.hidden = label.hidden = times.hidden = true;
        entry.textContent = elapsed.textContent = exitTime.textContent = announcement.textContent = '';
      },
    };
  };
})();
