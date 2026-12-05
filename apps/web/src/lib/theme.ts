export type Theme = 'light' | 'dark';

const KEY = 'theme';

function apply(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function setTheme(theme: Theme): void {
  apply(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage can be blocked; the theme still applies to this page.
  }
}

export function resetTheme(): Theme {
  const theme: Theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  apply(theme);
  try {
    localStorage.removeItem(KEY);
  } catch {
    // The system theme still applies in memory.
  }
  return theme;
}
