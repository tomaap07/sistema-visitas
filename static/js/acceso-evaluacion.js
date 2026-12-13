(() => {
  'use strict';
  const button = document.getElementById('evaluation-quick-login');
  const source = document.getElementById('evaluation-credentials');
  if (!button || !source) return;
  const {username, password} = JSON.parse(source.textContent);
  button.addEventListener('click', () => {
    const form = document.getElementById('login-form');
    form.elements.namedItem('username').value = username;
    form.elements.namedItem('password').value = password;
    form.querySelector('[type="submit"]').focus();
  });
})();
