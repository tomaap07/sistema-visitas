(() => {
  'use strict';
  const button = document.getElementById('evaluation-quick-login');
  const source = document.getElementById('evaluation-credentials');
  if (!button || !source) return;
  const {username, password} = JSON.parse(source.textContent);
  function fillCredentials() {
    const form = document.getElementById('login-form');
    form.elements.namedItem('username').value = username;
    form.elements.namedItem('password').value = password;
    form.querySelector('[type="submit"]').focus();
  }
  button.addEventListener('click', fillCredentials);
  if (new URLSearchParams(window.location.search).get('acceso') === 'rapido') {
    fillCredentials();
  }
})();
