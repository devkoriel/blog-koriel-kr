import { clipboardText } from "./clipboard-text";

/** How long a copy button and the status line say how a copy went. */
const FEEDBACK_MS = 2000;

/**
 * Where the upper part of the window ends, as a margin from its bottom
 * edge: the lower 70% is taken off.
 */
const BELOW_UPPER_PART = "-70%";

/**
 * Farther than a page is long. An observer with an edge moved out this far
 * sees everything on that side of the window.
 */
const FAR = "1000000px";

let statusTimer: ReturnType<typeof setTimeout> | undefined;

/** Tells a screen reader how a copy went, then takes the words away. */
function announce(text: string): void {
  const status = document.querySelector("#copy-status");
  if (!status) return;

  status.textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    status.textContent = "";
  }, FEEDBACK_MS);
}

/**
 * Shows the copy button of every code block under `root` and makes it copy
 * the code. Where the browser has no clipboard to write to, the buttons stay
 * hidden.
 */
export function initCopyButtons(root: ParentNode): void {
  // Missing on a page that was not served over HTTPS.
  if (!navigator.clipboard) return;

  for (const button of root.querySelectorAll<HTMLElement>(".code-copy")) {
    const pre = button.closest(".code-frame")?.querySelector("pre");
    const code = pre?.querySelector("code");
    if (!pre || !code) continue;

    const label = button.textContent;
    let timer: ReturnType<typeof setTimeout> | undefined;

    button.hidden = false;
    button.addEventListener("click", async () => {
      let done = "Copied";
      let said = "Code copied";
      try {
        await navigator.clipboard.writeText(
          clipboardText(code.textContent ?? "", pre.dataset.language)
        );
      } catch {
        done = said = "Copy failed";
      }

      button.textContent = done;
      announce(said);
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.textContent = label;
      }, FEEDBACK_MS);
    });
  }
}

/**
 * Scrolls a table of contents that is longer than its box, so that `link`
 * shows in it with the entry next to it. Only the box moves, never the page.
 */
function reveal(link: Element): void {
  const box = link.closest("[data-toc]");
  if (!box || box.scrollHeight <= box.clientHeight) return;

  const frame = box.getBoundingClientRect();
  const { top, bottom, height } = link.getBoundingClientRect();
  if (top - height < frame.top) {
    box.scrollTop -= frame.top - (top - height);
  } else if (bottom + height > frame.bottom) {
    box.scrollTop += bottom + height - frame.bottom;
  }
}

/**
 * Marks, in each table of contents, the link to the section that the reader
 * is in: the uppermost heading that shows in the upper part of the window,
 * so that a link the reader followed takes the mark even when the next
 * heading comes right under its own. When none shows there, it is the last
 * heading that went out past the top.
 */
export function initToc(): void {
  const linksOf = new Map<Element, Element[]>();
  for (const link of document.querySelectorAll("[data-toc] a")) {
    // The attribute as written. `hash` would give Hangul percent-encoded.
    const id = link.getAttribute("href")?.slice(1);
    const heading = id ? document.getElementById(id) : null;
    if (heading) linksOf.set(heading, [...(linksOf.get(heading) ?? []), link]);
  }

  // In the order of the page, as each table lists them.
  const headings = [...linksOf.keys()];
  /** The headings with their top in the upper part of the window or above. */
  const reached = new Set<Element>();
  /** The headings that went out of the window past its top. */
  const gone = new Set<Element>();
  let current: Element | undefined;

  const mark = (): void => {
    const seen = headings.filter(heading => reached.has(heading));
    const next = seen.find(heading => !gone.has(heading)) ?? seen.at(-1);
    if (next === current) return;

    for (const link of (current && linksOf.get(current)) ?? []) {
      link.removeAttribute("aria-current");
    }
    for (const link of (next && linksOf.get(next)) ?? []) {
      link.setAttribute("aria-current", "true");
      reveal(link);
    }
    current = next;
  };

  /**
   * Tells `note` which headings are inside the window once `rootMargin` has
   * moved its edges, at the start and whenever one comes in or goes out.
   * That holds for a jump down the page too, which a watch on the upper part
   * alone would miss for every heading the jump carried across it.
   */
  const watch = (
    rootMargin: string,
    note: (heading: Element, inside: boolean) => void
  ): void => {
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) note(entry.target, entry.isIntersecting);
        mark();
      },
      { rootMargin }
    );
    for (const heading of headings) observer.observe(heading);
  };

  // From far above the window to the end of its upper part.
  watch(`${FAR} 0px ${BELOW_UPPER_PART} 0px`, (heading, inside) => {
    if (inside) reached.add(heading);
    else reached.delete(heading);
  });
  // From the top of the window to far below it.
  watch(`0px 0px ${FAR} 0px`, (heading, inside) => {
    if (inside) gone.delete(heading);
    else gone.add(heading);
  });
}
