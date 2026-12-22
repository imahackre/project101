export type RaquoTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'raquo:theme';

export function readStoredTheme(): RaquoTheme {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
  } catch {
    // Ignore restricted storage access
  }
  return 'light';
}

export function persistTheme(theme: RaquoTheme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore restricted storage access
  }
}

const THEME_META_COLOR: Record<RaquoTheme, string> = {
  light: '#FFFFFF',
  dark: '#1B262C',
};

export function applyDocumentTheme(theme: RaquoTheme): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.dataset.theme = theme;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META_COLOR[theme]);
  }
}
