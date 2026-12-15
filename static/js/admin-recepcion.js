(() => {
  'use strict';

  const table = document.querySelector(':is(.ha-personas, .ha-visitas) #result_list');
  if (!table?.tHead || !table.tBodies.length) return;

  // Keep the table and its sortable headers available when rows become cards.
  table.setAttribute('role', 'table');
  table.tHead.setAttribute('role', 'rowgroup');
  const header = table.tHead.rows[0];
  header.setAttribute('role', 'row');
  const labels = [...header.cells].map(cell => {
    cell.setAttribute('role', 'columnheader');
    return cell.querySelector('.text')?.textContent.trim() || 'Seleccionar';
  });

  for (const group of table.tBodies) {
    group.setAttribute('role', 'rowgroup');
    for (const row of group.rows) {
      row.setAttribute('role', 'row');
      for (const [index, cell] of [...row.cells].entries()) {
        cell.setAttribute('role', cell.tagName === 'TH' ? 'rowheader' : 'cell');
        const label = document.createElement('span');
        label.className = 'ha-card-label';
        label.setAttribute('aria-hidden', 'true');
        label.textContent = labels[index];
        const value = document.createElement('div');
        value.className = 'ha-card-value';
        value.append(...cell.childNodes);
        cell.append(label, value);
      }
    }
  }
  table.classList.add('ha-card-table');
})();
