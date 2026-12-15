import type { Theme } from "./theme";

const GISCUS_ORIGIN = "https://giscus.app";

/** How near the window the comments come before they are loaded. */
const LOAD_MARGIN = "200px";

/** The theme that the page shows, as the script in the head set it. */
function shownTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/**
 * Loads the comments into `container` once the reader comes near them, in the
 * theme of the page, and keeps them in that theme. The settings of Giscus are
 * the `data-` attributes of the container.
 */
export function mountGiscus(container: HTMLElement): void {
  /** The theme that the frame of the comments was last given. */
  let given: Theme | undefined;
  /** Whether the frame has said that it is there to hear from the page. */
  let listening = false;

  const load = (): void => {
    given = shownTheme();

    const script = document.createElement("script");
    Object.assign(script.dataset, container.dataset, { theme: given });
    script.src = `${GISCUS_ORIGIN}/client.js`;
    script.crossOrigin = "anonymous";
    script.async = true;
    // Beside the container: the script empties the container for its frame.
    container.after(script);
  };

  const sync = (): void => {
    const theme = shownTheme();
    const frame = container.querySelector<HTMLIFrameElement>(
      "iframe.giscus-frame"
    );
    // A message to a frame that is still loading goes to the wrong
    // document, and the browser logs an error for it.
    if (!listening || theme === given || !frame?.contentWindow) return;

    frame.contentWindow.postMessage(
      { giscus: { setConfig: { theme } } },
      GISCUS_ORIGIN
    );
    given = theme;
  };

  window.addEventListener("message", event => {
    if (event.origin !== GISCUS_ORIGIN) return;
    listening = true;
    sync();
  });
  document.addEventListener("themechange", sync);

  const observer = new IntersectionObserver(
    entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      load();
    },
    { rootMargin: LOAD_MARGIN }
  );
  observer.observe(container);
}
