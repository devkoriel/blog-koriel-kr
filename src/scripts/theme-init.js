(() => {
  let theme;
  try {
    theme = localStorage.getItem("theme-choice");
  } catch {
    // Storage is blocked, so the system setting decides.
  }
  if (theme !== "light" && theme !== "dark") {
    theme = matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  document.documentElement.dataset.theme = theme;

  // Browsers take the first theme-color tag that applies. This one is first.
  const meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = theme === "dark" ? "#0c0e13" : "#fbfbfa";
  document.head.append(meta);
})();
