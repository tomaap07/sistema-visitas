(() => {
  'use strict';
  const base = document.currentScript?.dataset.assets;
  if (!base) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const layer = document.createElement('div');
  layer.className = 'ha-creatures';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const active = new Set();
  let timer;
  let frame;
  const enabled = () => !document.hidden && !reduced.matches && document.documentElement.dataset.effects !== 'reduced';
  const clear = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = null;
    for (const entry of active) { entry.animation.cancel(); entry.node.remove(); }
    active.clear();
  };
  const spawn = () => {
    if (!enabled() || active.size >= 2) return;
    const flying = Math.random() < .6;
    const right = Math.random() < .5;
    const node = document.createElement('div');
    node.className = 'ha-creature ' + (flying ? 'ha-creature--flying' : 'ha-creature--walking');
    node.style.setProperty('--direction', right ? '1' : '-1');
    if (flying) node.style.top = (20 + Math.random() * 34) + 'vh';
    const sprite = new Image();
    sprite.src = base + (flying ? 'vengefly.png' : 'crawlid.png');
    sprite.alt = '';
    const pose = document.createElement('div');
    pose.className = 'ha-creature-pose';
    pose.append(sprite);
    node.append(pose);
    layer.append(node);
    const start = right ? -140 : innerWidth + 140;
    const end = right ? innerWidth + 140 : -140;
    const animation = node.animate([
      {transform: `translate3d(${start}px,0,0)`},
      {transform: `translate3d(${end}px,0,0)`},
    ], {duration: (flying ? 16000 : 28000) + Math.random() * 6000, easing:'linear', fill:'forwards'});
    const entry = {node, pose, animation, flying, right, hit: false};
    active.add(entry);
    animation.finished.then(() => { node.remove(); active.delete(entry); }).catch(() => {});
  };
  const react = event => {
    const {clientX, clientY} = event;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      for (const entry of active) {
        if (entry.hit || !entry.flying) continue;
        const {left, top, width, height} = entry.node.getBoundingClientRect();
        const dx = clientX - left - width / 2;
        const dy = clientY - top - height / 2;
        const near = Math.hypot(dx, dy) < 165;
        entry.pose.style.setProperty('--alert-x', near ? Math.max(-16, Math.min(16, dx / 5)) + 'px' : '0px');
        entry.pose.style.setProperty('--alert-y', near ? Math.max(-16, Math.min(16, dy / 5)) + 'px' : '0px');
        entry.node.style.setProperty('--direction', near ? Math.sign(dx) || 1 : entry.right ? 1 : -1);
        entry.node.classList.toggle('ha-creature--alert', near);
      }
    });
  };
  const strike = event => {
    if (event.button !== 0 || event.defaultPrevented ||
        event.target.closest('a,button,input,select,textarea,label,summary,[role="button"],dialog,[contenteditable]')) return;
    const {clientX, clientY} = event;
    const entry = [...active].reverse().find(({pose, hit}) => {
      const box = pose.getBoundingClientRect();
      return !hit && clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
    });
    if (!entry) return;
    entry.hit = true;
    entry.animation.pause();
    entry.node.classList.remove('ha-creature--flying', 'ha-creature--walking', 'ha-creature--alert');
    const slash = document.createElement('span');
    slash.className = 'ha-creature-slash';
    entry.node.append(slash);
    const direction = entry.right ? -1 : 1;
    const fall = entry.pose.animate([
      {translate: 'var(--alert-x, 0px) var(--alert-y, 0px)', opacity: 1, filter: 'brightness(3)'},
      {translate: direction * 20 + 'px -19px', rotate: direction * 24 + 'deg', opacity: .9, offset: .28},
      {translate: direction * 53 + 'px 68px', rotate: direction * 85 + 'deg', opacity: 0},
    ], {duration: 520, easing: 'ease-in', fill: 'forwards'});
    for (let index = 0; index < 6; index++) {
      const mote = document.createElement('span');
      mote.className = 'ha-creature-mote';
      entry.node.append(mote);
      const angle = index * Math.PI / 3;
      const radius = 22 + Math.random() * 29;
      mote.animate([
        {transform:'translate(0, 0) scale(1)'},
        {transform:`translate(${Math.cos(angle) * radius}px, ${Math.sin(angle) * radius}px) scale(.35)`, opacity:0},
      ], {duration:420, easing:'ease-out', fill:'forwards'});
    }
    fall.finished.then(() => {
      entry.animation.cancel();
      entry.node.remove();
      active.delete(entry);
      if (!active.size) schedule(true);
    }).catch(() => {});
  };
  const schedule = (first = false) => {
    clearTimeout(timer);
    if (!enabled()) return;
    timer = setTimeout(() => { spawn(); schedule(); }, first ? 650 : 6300 + Math.random() * 5500);
  };
  const update = () => { clear(); schedule(true); };
  document.addEventListener('visibilitychange', update);
  document.addEventListener('pointermove', event => {
    if (active.size && event.pointerType === 'mouse') react(event);
  }, {passive: true});
  document.addEventListener('click', strike);
  reduced.addEventListener('change', update);
  addEventListener('ha:setting', update);
  addEventListener('storage', update);
  addEventListener('pagehide', clear);
  addEventListener('pageshow', update);
  schedule(true);
})();
