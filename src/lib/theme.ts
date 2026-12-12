/** 淺色（預設）／深色主題：在 <html> 切換 .dark，記在 localStorage。index.html 有同步的內嵌腳本避免閃爍。 */
export type Theme = 'light' | 'dark'
export const THEME_KEY = 'bazi-theme'

export function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function applyTheme(t: Theme) {
  const root = document.documentElement
  root.classList.toggle('dark', t === 'dark')
  root.style.colorScheme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#18191D' : '#FFFFFF')
  try {
    localStorage.setItem(THEME_KEY, t)
  } catch {
    /* ignore */
  }
}
