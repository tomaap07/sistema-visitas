'use strict';

const launcher = document.getElementById('ha-assistant-launch');
const widget = document.getElementById('ha-assistant-widget');
const assistantFrame = widget.querySelector('iframe');

launcher.addEventListener('click', () => {
  if (!assistantFrame.hasAttribute('src')) assistantFrame.src = assistantFrame.dataset.url;
  widget.showModal();
  launcher.setAttribute('aria-expanded', 'true');
});

widget.addEventListener('close', () => {
  launcher.setAttribute('aria-expanded', 'false');
  launcher.focus();
});
