// 首帧前应用主题，避免闪烁（与 src/composables/useTheme.ts 保持一致）。
// 放在外部文件而非内联，使 CSP 可以使用 script-src 'self'。
(function () {
  var mode = 'system';
  try { mode = localStorage.getItem('ts:theme') || 'system'; } catch (e) {}
  var dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
