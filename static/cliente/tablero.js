(() => {
  'use strict';

  window.createReceptionDashboard = request => {
    const panel = document.getElementById('reception-dashboard');
    const period = document.getElementById('dashboard-period');
    const metric = document.getElementById('dashboard-metric');
    const status = document.getElementById('dashboard-status');
    const inside = document.getElementById('dashboard-inside');
    const figure = document.getElementById('dashboard-figure');
    const scroll = document.getElementById('dashboard-scroll');
    const scrollHint = document.getElementById('dashboard-scroll-hint');
    const chart = document.getElementById('dashboard-chart');
    const chartTitle = document.getElementById('dashboard-chart-title');
    const scene = window.createReceptionScene(request);
    const grid = document.getElementById('dashboard-grid');
    const bars = document.getElementById('dashboard-bars');
    const range = document.getElementById('dashboard-range');
    const total = document.getElementById('dashboard-total');
    const dayTitle = document.getElementById('dashboard-date');
    const dayTotals = document.getElementById('dashboard-day-totals');
    const dayEntries = document.getElementById('dashboard-day-entries');
    const dayClosed = document.getElementById('dashboard-day-closed');
    const reconnect = document.getElementById('dashboard-reconnect');
    const format = new Intl.DateTimeFormat('es-CL', {day:'numeric', month:'short', timeZone:'UTC'});
    const fullDate = new Intl.DateTimeFormat('es-CL', {dateStyle:'full', timeZone:'UTC'});
    const number = new Intl.NumberFormat('es-CL');
    const metricTitles = {entries:'Entradas registradas por día', closed:'Visitas cerradas por día de entrada'};
    function updateScrollHint() {
      scrollHint.hidden = scroll.scrollWidth <= scroll.clientWidth;
    }
    new ResizeObserver(updateScrollHint).observe(scroll);
    let controller, data, timer, selected, failures = 0;
    let active = false;

    function setStatus(state, message) {
      status.dataset.state = state;
      if (status.textContent !== message) status.textContent = message;
      reconnect.hidden = state !== 'offline';
    }

    function selectDate(row) {
      selected = row.date;
      dayTitle.textContent = fullDate.format(new Date(row.date));
      dayEntries.textContent = number.format(row.entries);
      dayClosed.textContent = number.format(row.closed);
      dayTotals.hidden = false;
      for (const button of bars.children) {
        button.setAttribute('aria-pressed', String(button.dataset.date === selected));
      }
    }

    function drawChart() {
      const key = metric.value;
      const rows = data.daily;
      const focusedDate = bars.contains(document.activeElement) ? document.activeElement.dataset.date : null;
      const priorDate = selected;
      const peak = Math.max(1, ...rows.map(row => row[key]));
      const targetStep = Math.max(1, peak / 4);
      const magnitude = 10 ** Math.floor(Math.log10(targetStep));
      const step = [1, 2, 5, 10].map(factor => factor * magnitude).find(value => value >= targetStep);
      const intervals = Math.ceil(peak / step);
      const ceiling = intervals * step;
      chart.style.setProperty('--days', rows.length);
      chart.style.setProperty('--axis-digits', number.format(ceiling).length);
      chart.dataset.days = rows.length;
      chart.dataset.metric = key;
      figure.dataset.metric = key;
      chartTitle.textContent = metricTitles[key];
      range.textContent = format.formatRange(new Date(rows[0].date), new Date(rows.at(-1).date));
      total.textContent = number.format(rows.reduce((sum, row) => sum + row[key], 0));
      const ticks = Array.from({length: intervals + 1}, (_, index) => {
        const tick = document.createElement('span');
        tick.className = 'dashboard-tick';
        tick.textContent = number.format(index * step);
        tick.style.insetBlockEnd = `${100 * index / intervals}%`;
        return tick;
      });
      grid.replaceChildren(...ticks);
      const columns = rows.map(row => {
        const date = new Date(row.date);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dashboard-bar';
        button.dataset.date = row.date;
        button.dataset.empty = row[key] === 0;
        button.setAttribute('aria-label', `${fullDate.format(date)} · ${metric.selectedOptions[0].textContent}: ${number.format(row[key])}`);
        button.style.setProperty('--size', `${100 * row[key] / ceiling}%`);
        const count = document.createElement('span');
        count.className = 'dashboard-bar-count';
        count.textContent = number.format(row[key]);
        const column = document.createElement('span');
        column.className = 'dashboard-bar-track';
        const bar = document.createElement('span');
        bar.className = 'dashboard-bar-fill';
        column.append(bar, count);
        const label = document.createElement('span');
        label.className = 'dashboard-bar-label';
        label.textContent = format.format(date);
        button.append(column, label);
        button.addEventListener('click', () => selectDate(row));
        return button;
      });
      bars.replaceChildren(...columns);
      figure.hidden = false;
      updateScrollHint();
      selectDate(rows.find(row => row.date === priorDate) ?? rows.at(-1));
      if (selected !== priorDate) scroll.scrollLeft = scroll.scrollWidth;
      if (focusedDate) columns.find(bar => bar.dataset.date === focusedDate)?.focus({preventScroll:true});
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
          scene.update(data.active_visits);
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
        figure.hidden = true;
        bars.replaceChildren();
        dayTitle.textContent = 'Consultando visitas…';
        dayTotals.hidden = true;
      }
      setStatus('loading', 'Conectando…');
      listen();
    }

    function stop() {
      active = false;
      cancel();
      data = selected = null;
      inside.textContent = '—';
      figure.hidden = true;
      bars.replaceChildren();
      scene.stop();
      panel.hidden = true;
    }

    function start() {
      active = true;
      failures = 0;
      panel.hidden = false;
      scene.start();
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
