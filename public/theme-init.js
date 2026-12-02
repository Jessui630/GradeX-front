(function () {
  try {
    var guardado = localStorage.getItem('gradex-theme');
    var tema = guardado === 'light' || guardado === 'dark'
      ? guardado
      : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = tema;
    document.documentElement.style.colorScheme = tema;
  } catch {
    // Si el almacenamiento está bloqueado, el tema del sistema seguirá aplicándose.
  }
})();
