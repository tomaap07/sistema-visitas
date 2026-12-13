// El cliente de evaluación sólo se conecta a la base de prueba mediante su API.
(() => {
  const evaluation = location.hostname === 'hallow-agenda-cliente-es03.vercel.app';
  window.HALLOW_CONFIG = {
    evaluation,
    apiBase: evaluation ? 'https://hallow-agenda-evaluacion.vercel.app' : 'https://sistema-visitas-kohl.vercel.app',
  };
})();
