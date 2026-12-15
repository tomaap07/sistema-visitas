(() => {
  'use strict';

  window.createReceptionScene = request => {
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
    const historyToggle = element('history-toggle');
    const historyDetails = element('history-details');
    const historyRetry = element('history-retry');
    const cameraButtons = [...tools.querySelectorAll('[data-camera]')];
    const timeFormat = new Intl.DateTimeFormat('es-CL', {
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Santiago',
    });
    const historyFormat = new Intl.DateTimeFormat('es-CL', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santiago',
    });
    const liveLabel = 'Visita activa';
    const roomSize = 16;
    let scene, visitMap, selectedId, active, interval;
    let room = 0;
    let occupancy = [];
    let generation = 0;
    let historyMode = false, history, historyRequest, retryPage;

    function showStage(state, message = '') {
      stageMessage.hidden = state === 'ready';
      stageStatus.textContent = message;
      retry.hidden = state !== 'error';
      tools.hidden = false;
      tag.hidden = gesture.hidden = state !== 'ready';
      for (const button of cameraButtons) button.hidden = state !== 'ready';
      viewport.dataset.state = state;
    }

    function duration(start, end) {
      const minutes = Math.max(0, Math.floor((end - start) / 60000));
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);
      const hoursAndMinutes = hours ? `${hours % 24} h ${minutes % 60} min` : `${minutes} min`;
      return days ? `${days} d ${hoursAndMinutes}` : hoursAndMinutes;
    }

    function updateElapsed() {
      const visit = !historyMode && visitMap?.get(selectedId);
      if (visit) elapsed.textContent = duration(visit.enteredAt, Date.now());
    }

    function showSelection() {
      const visit = (historyMode ? history?.rows : visitMap)?.get(selectedId);
      selector.value = visit ? String(selectedId) : '';
      times.hidden = !visit || historyMode;
      historyDetails.hidden = !visit || !historyMode;
      scheduled.hidden = !Number.isFinite(visit?.scheduledExit);
      if (visit && historyMode) {
        element('history-person-row').hidden = !visit.name;
        element('history-person').textContent = visit.name;
        element('history-reason').textContent = visit.reason || 'Sin motivo registrado';
        element('history-entry').textContent = historyFormat.format(visit.enteredAt);
        element('history-exit').textContent = historyFormat.format(visit.exitedAt);
        element('history-duration').textContent = duration(visit.enteredAt, visit.exitedAt);
      } else if (visit) {
        element('active-person-row').hidden = !visit.name;
        element('active-person').textContent = visit.name ?? '';
        element('active-reason').textContent = visit.reason || 'Sin motivo registrado';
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
      previousRoom.textContent = 'Volver al escenario anterior';
      nextRoom.textContent = 'Ir al siguiente escenario';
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
      const visit = (historyMode ? history?.rows : visitMap)?.get(id);
      if (historyMode) {
        selectedId = visit ? id : undefined;
        showSelection();
        return;
      }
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
      if (historyMode) {
        if (!historyRequest && history) loadHistory(history.page + direction);
        return;
      }
      const target = room + direction;
      if (!visitMap || target < 0 || target > lastRoom()) return;
      selectedId = undefined;
      room = target;
      showRoom(visitMap);
      (roomControls.hidden ? instructions : roomStatus).focus({preventScroll: true});
    }

    function updateOptions(rows) {
      const ids = [...rows.keys()];
      const orderChanged = ids.some((id, index) => {
        const choice = selector.options[index + 1];
        const title = rows.get(id).name || '';
        return choice?.value !== String(id) || choice.text !== (title || `Visita #${id}`);
      });
      if (orderChanged || selector.options.length !== ids.length + 1) {
        const options = ids.map(id => new Option(rows.get(id).name || `Visita #${id}`, String(id)));
        selector.replaceChildren(new Option('Seleccionar visita', ''), ...options);
      }
      label.textContent = historyMode ? 'Visita anterior' : liveLabel;
      selector.hidden = label.hidden = !ids.length;
    }

    function showHistory() {
      const rows = history?.rows ?? new Map();
      scene?.sync([...rows.keys()], undefined, rows, true);
      tag.textContent = 'Historial de visitas';
      updateOptions(rows);
      roomControls.hidden = !history || history.pages <= 1;
      previousRoom.textContent = 'Página anterior';
      nextRoom.textContent = 'Página siguiente';
      previousRoom.hidden = !history || history.page <= 1;
      nextRoom.hidden = !history || history.page >= history.pages;
      if (history) {
        roomStatus.textContent = `Página ${history.page} de ${history.pages} · ${history.count} visitas anteriores`;
        instructions.textContent = rows.size
          ? 'Selecciona una sombra para ver la ficha de la visita.'
          : 'Todavía no hay visitas finalizadas.';
      }
      showSelection();
    }

    async function loadHistory(page) {
      historyRequest?.abort();
      const current = new AbortController();
      historyRequest = current;
      retryPage = page;
      historyRetry.hidden = true;
      previousRoom.disabled = nextRoom.disabled = true;
      announcement.textContent = 'Cargando visitas anteriores…';
      try {
        const data = await request('/api/recepcion/historial/?page=' + page, {signal: current.signal});
        if (current !== historyRequest) return;
        const rows = new Map(data.results.map(row => [row.id, {
          enteredAt: Date.parse(row.entered_at), exitedAt: Date.parse(row.exited_at),
          name: row.name, reason: row.reason,
        }]));
        history = {rows, page, count: data.count, pages: Math.max(1, Math.ceil(data.count / roomSize))};
        selectedId = undefined;
        announcement.textContent = '';
        showHistory();
      } catch (error) {
        if (current !== historyRequest) return;
        announcement.textContent = error.status === 403
          ? 'Tu cuenta no tiene permiso para consultar el historial.'
          : 'No se pudieron cargar las visitas anteriores.';
        historyRetry.hidden = error.status === 403;
      } finally {
        if (current === historyRequest) {
          historyRequest = undefined;
          previousRoom.disabled = nextRoom.disabled = false;
        }
      }
    }

    function toggleHistory() {
      historyMode = !historyMode;
      historyToggle.setAttribute('aria-pressed', String(historyMode));
      historyToggle.textContent = historyMode ? 'Volver a visitas activas' : 'Filtrar visitas anteriores';
      selectedId = undefined;
      scene?.sync([], undefined, new Map());
      if (historyMode) {
        history = undefined;
        instructions.textContent = 'Consultando el historial de visitas…';
        showHistory();
        loadHistory(1);
      } else {
        historyRequest?.abort();
        historyRequest = history = undefined;
        historyRetry.hidden = true;
        previousRoom.disabled = nextRoom.disabled = false;
        announcement.textContent = '';
        updateOptions(visitMap ?? new Map());
        if (visitMap) showRoom();
      }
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
        next.set(row.id, {enteredAt, room: assigned, scheduledExit: Date.parse(row.scheduled_exit_at),
          name: row.name, reason: row.reason});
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
      if (historyMode) return;
      const removed = previous && [...previous.keys()].filter(id => !next.has(id));
      const added = previous && [...next.keys()].filter(id => !previous.has(id));
      if (removed?.includes(selectedId)) {
        announcement.textContent = `La visita #${selectedId} ya no está en recepción.`;
        selectedId = undefined;
      } else if (added?.length || removed?.length) {
        announcement.textContent = `Visitas activas: ${next.size}.`;
      }
      updateOptions(next);
      showRoom(previous);
    }

    async function loadScene() {
      const current = ++generation;
      showStage('loading', 'Cargando el modelo y la sala…');
      try {
        const module = await import('./escena-recepcion.js?v=6');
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
        if (historyMode) showHistory();
        else if (visitMap) showRoom();
      } catch (error) {
        if (current === generation) {
          console.warn('Recepción 3D:', error);
          showStage('error', 'No se pudo abrir la escena 3D. La lista de visitas sigue disponible.');
        }
      }
    }

    for (const button of cameraButtons) {
      button.addEventListener('click', () => scene?.moveCamera(button.dataset.camera));
    }
    retry.addEventListener('click', loadScene);
    selector.addEventListener('change', () => selectVisit(Number(selector.value)));
    previousRoom.addEventListener('click', () => navigateRoom(-1));
    nextRoom.addEventListener('click', () => navigateRoom(1));
    historyToggle.addEventListener('click', toggleHistory);
    historyRetry.addEventListener('click', () => loadHistory(retryPage));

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
        historyRequest?.abort();
        history = historyRequest = undefined;
        historyMode = false;
        historyToggle.setAttribute('aria-pressed', 'false');
        historyToggle.textContent = 'Filtrar visitas anteriores';
        historyRetry.hidden = historyDetails.hidden = true;
        previousRoom.disabled = nextRoom.disabled = false;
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
