(() => {
  'use strict';

  window.createReceptionDashboard = request => {
    const panel = document.getElementById('reception-dashboard');
    const period = document.getElementById('dashboard-period');
    const metric = document.getElementById('dashboard-metric');
    const status = document.getElementById('dashboard-status');
    const detail = document.getElementById('dashboard-detail');
    const inside = document.getElementById('dashboard-inside');
    const chart = document.getElementById('dashboard-chart');
    const reconnect = document.getElementById('dashboard-reconnect');
    const format = new Intl.DateTimeFormat('es-CL', {day:'numeric', month:'short', timeZone:'UTC'});
    const fullDate = new Intl.DateTimeFormat('es-CL', {dateStyle:'full', timeZone:'UTC'});
    const metrics = {entries:'Entradas', closed:'Visitas cerradas'};
    let controller, data, timer, selected, failures = 0;
    let active = false;

    function setStatus(state, message) {
      status.dataset.state = state;
      if (status.textContent !== message) status.textContent = message;
      reconnect.hidden = state !== 'offline';
    }

    function selectDate(row) {
      selected = row.date;
      const day = fullDate.format(new Date(row.date));
      const entries = row.entries === 1 ? 'entrada' : 'entradas';
      const closed = row.closed === 1 ? 'cerrada' : 'cerradas';
      detail.textContent = `${day} · ${row.entries} ${entries} · ${row.closed} ${closed}`;
      for (const button of chart.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.date === selected));
      }
    }

    function drawChart() {
      const key = metric.value;
      const focusedDate = chart.contains(document.activeElement) ? document.activeElement.dataset.date : null;
      const max = Math.max(1, ...data.daily.map(row => row[key]));
      chart.style.setProperty('--days', data.daily.length);
      chart.dataset.days = data.daily.length;
      chart.dataset.metric = key;
      const bars = data.daily.map(row => {
        const date = new Date(row.date);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dashboard-bar';
        button.dataset.date = row.date;
        button.setAttribute('aria-label', `${fullDate.format(date)} · ${metrics[key]}: ${row[key]}`);
        button.title = button.getAttribute('aria-label');
        button.style.setProperty('--size', `${100 * row[key] / max}%`);
        const count = document.createElement('span');
        count.className = 'dashboard-bar-count';
        count.textContent = row[key];
        const column = document.createElement('span');
        column.className = 'dashboard-bar-track';
        const bar = document.createElement('span');
        bar.className = 'dashboard-bar-fill';
        column.append(bar);
        const label = document.createElement('span');
        label.className = 'dashboard-bar-label';
        label.textContent = format.format(date);
        button.append(count, column, label);
        button.addEventListener('click', () => selectDate(row));
        return button;
      });
      chart.replaceChildren(...bars);
      chart.hidden = false;
      selectDate(data.daily.find(row => row.date === selected) ?? data.daily[data.daily.length - 1]);
      if (focusedDate) bars.find(bar => bar.dataset.date === focusedDate)?.focus({preventScroll:true});
    }

    function cancel() {
      controller?.abort();
      controller = null;
      clearTimeout(timer);
    }

    async function listen() {
      if (!active || document.hidden || controller) return;
      if (!navigator.onLine) {
        setStatus('offline', 'Sin conexión. Los datos visibles pueden estar desactualizados.');
        return;
      }
      const current = new AbortController();
      controller = current;
      const params = new URLSearchParams({days: period.value});
      if (data) params.set('since', data.revision);
      let delay = 300;
      try {
        const received = await request('/api/recepcion/?' + params, {signal:current.signal});
        if (current.signal.aborted) return;
        if (received) {
          if (!Array.isArray(received.daily) || !received.daily.length || typeof received.revision !== 'string') {
            throw new Error('Respuesta incompleta');
          }
          data = received;
          inside.textContent = data.inside;
          drawChart();
        }
        failures = 0;
        setStatus('live', 'En vivo · actualizado automáticamente');
      } catch (error) {
        if (current.signal.aborted) return;
        if (error.status === 403) {
          stop();
          return;
        }
        delay = Math.min(30_000, 2000 * 2 ** Math.min(failures++, 4));
        setStatus('offline', 'Actualización interrumpida. Reintentando…');
      } finally {
        if (controller === current) {
          controller = null;
          timer = setTimeout(listen, delay);
        }
      }
    }

    function reload(clear) {
      cancel();
      if (clear) {
        data = selected = null;
        chart.hidden = true;
        chart.replaceChildren();
        detail.textContent = 'Consultando visitas…';
      }
      setStatus('loading', 'Conectando…');
      listen();
    }

    function stop() {
      active = false;
      cancel();
      data = selected = null;
      inside.textContent = '—';
      chart.replaceChildren();
      panel.hidden = true;
    }

    function start() {
      active = true;
      failures = 0;
      panel.hidden = false;
      reload(true);
    }

    period.addEventListener('change', () => reload(true));
    metric.addEventListener('change', () => { if (data) drawChart(); });
    reconnect.addEventListener('click', () => reload(false));
    document.addEventListener('visibilitychange', () => {
      if (!active) return;
      if (document.hidden) cancel();
      else reload(false);
    });
    window.addEventListener('online', () => { if (active) reload(false); });
    window.addEventListener('offline', () => { if (active) reload(false); });
    return {start, stop};
  };
})();
