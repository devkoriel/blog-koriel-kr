import searchCode from "virtual:search-code";
import type { SearchControls } from "./controller";

/** What the search code exports, loaded when the dialog first opens. */
type SearchCode = typeof import("./controller");

/** The platforms on which the shortcut is Command K. */
const APPLE = /Mac|iPhone|iPad|iPod/;
const FIELD = /^(INPUT|TEXTAREA|SELECT)$/;
/** The key code Safari gives a key that ends an input method's composition. */
const COMPOSING_KEY_CODE = 229;

/**
 * Whether a key press belongs to text an input method is still composing.
 * The search code has the same check; sharing it would split it into a file
 * of its own that this script would have to load first.
 */
const isComposing = (event: KeyboardEvent): boolean =>
  event.isComposing ||
  (event as { keyCode?: number }).keyCode === COMPOSING_KEY_CODE;

/** Whether the reader writes into a field, where a slash is a character. */
const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || FIELD.test(target.tagName));

const dialog = document.querySelector<HTMLDialogElement>("#search-dialog");

if (dialog) {
  let search: Promise<SearchControls> | undefined;
  let opener: HTMLElement | null = null;
  let pressedOutside = false;

  const open = (from: Element | null): void => {
    // The search page has a search box of its own.
    const box = document.querySelector<HTMLElement>("[data-search-page] input");
    if (box) {
      box.focus();
      return;
    }
    if (!dialog.open) {
      opener = from instanceof HTMLElement ? from : null;
      dialog.showModal();
    }
    // Loaded by its address, the code comes without Vite's preload helper.
    search ??= (
      import(/* @vite-ignore */ searchCode) as Promise<SearchCode>
    ).then(({ mountSearch }) => mountSearch(dialog, { syncQuery: false }));
    search.then(
      controls => controls.focus(),
      // Without its code the dialog cannot search, and the page can.
      () => location.assign("/search")
    );
  };

  document.addEventListener("click", event => {
    const trigger =
      event.target instanceof Element &&
      event.target.closest("[data-search-open]");
    // With a modifier key, the link opens the search page the usual way.
    const modified =
      event.button || event.metaKey || event.ctrlKey || event.shiftKey;
    if (!trigger || modified || event.altKey) return;
    event.preventDefault();
    open(trigger);
  });

  document.addEventListener("keydown", event => {
    if (isComposing(event) || event.defaultPrevented) return;
    const key = event.key.toLowerCase();
    // A layout that writes no Latin letters still has a K key.
    const isK = key === "k" || (event.code === "KeyK" && !/^[a-z]$/.test(key));
    const command =
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      isK;
    const slash =
      key === "/" &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !isTyping(event.target);
    if (!command && !slash) return;
    event.preventDefault();
    open(document.activeElement);
  });

  // A click on the backdrop closes the dialog. The dialog has no padding, so
  // a press on the dialog itself is a press outside what it shows.
  dialog.addEventListener("pointerdown", event => {
    pressedOutside = event.target === dialog;
  });
  dialog.addEventListener("click", event => {
    if (pressedOutside && event.target === dialog) dialog.close();
  });
  // The browser gives the focus back to what had it before the dialog opened.
  // A link that took no focus from the click that opened it, as in Safari,
  // gets it here.
  dialog.addEventListener("close", () => opener?.focus());
  // Esc closes the dialog at once. In a search box that holds text, the
  // browser's own Esc would only empty the box.
  dialog.addEventListener("keydown", event => {
    if (event.key !== "Escape" || isComposing(event)) return;
    event.preventDefault();
    dialog.close();
  });

  if (APPLE.test(navigator.userAgent)) {
    for (const kbd of document.querySelectorAll("[data-search-kbd]")) {
      kbd.textContent = "⌘K";
    }
  }
}
