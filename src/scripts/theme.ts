export type Theme = "light" | "dark";

/** What a `themechange` event on `document` carries. */
export interface ThemeChange {
  theme: Theme;
}

declare global {
  interface DocumentEventMap {
    themechange: CustomEvent<ThemeChange>;
  }
}

// theme-init.js reads this key before the page is drawn.
const STORAGE_KEY = "theme-choice";

/** The `bg` token of each theme, for the browser's own UI. */
const THEME_COLORS: Record<Theme, string> = {
  light: "#fbfbfa",
  dark: "#0c0e13",
};

const systemDark = matchMedia("(prefers-color-scheme: dark)");

/** The choice made on this page. It counts even if storage refuses it. */
let pickedHere: Theme | undefined;

function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

function systemTheme(): Theme {
  return systemDark.matches ? "dark" : "light";
}

/** The theme the reader picked, if they ever picked one. */
function chosenTheme(): Theme | undefined {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isTheme(stored)) return stored;
  } catch {
    // Storage is blocked. Only a choice made on this page can count.
  }
  return pickedHere;
}

/** The theme the page is showing. */
export function getTheme(): Theme {
  const shown = document.documentElement.dataset.theme;
  return isTheme(shown) ? shown : systemTheme();
}

/** Shows `theme`. With `persist`, it becomes the reader's choice. */
export function setTheme(theme: Theme, persist: boolean): void {
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]:not([media])')
    ?.setAttribute("content", THEME_COLORS[theme]);

  if (persist) {
    pickedHere = theme;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Storage is blocked. The choice holds until the page is left.
    }
  }

  document.dispatchEvent(
    new CustomEvent<ThemeChange>("themechange", { detail: { theme } })
  );
}

/** Follows the system theme for as long as the reader has not picked one. */
export function watchSystemTheme(): void {
  const follow = (): void => {
    const theme = chosenTheme() ?? systemTheme();
    if (theme !== getTheme()) setTheme(theme, false);
  };

  systemDark.addEventListener("change", follow);
  // A page that returns from the back-forward cache missed what happened
  // while it was away, in this tab and in others.
  window.addEventListener("pageshow", event => {
    if (event.persisted) follow();
  });
}
