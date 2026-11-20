// App-wide colour theme (Dark is the default, Light is the option).
// The value lives on <html data-theme="..."> so index.css can re-point its
// tokens, and is persisted so the choice survives reloads.

export const THEME_KEY = "firstkut_theme";

export function getTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* private mode: theme still applies for this session */
  }
  return next;
}

// Called before first paint so there is no flash of the wrong theme.
export function initTheme() {
  document.documentElement.setAttribute("data-theme", getTheme());
}
