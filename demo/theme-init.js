// Runs before first paint so the page never flashes the wrong theme; external so CSP needs no inline scripts.
try {
  const t = new URLSearchParams(location.search).get('theme') || localStorage.getItem('theme');
  const dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.classList.toggle('dark', dark);
} catch {}
