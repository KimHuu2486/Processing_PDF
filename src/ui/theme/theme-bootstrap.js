/*
 * Applies the stored or system theme before first paint.
 * Load it as a classic, blocking script in <head>, before any stylesheet:
 *   <script src="./theme-bootstrap.js"></script>
 * It must stay a separate same-origin file because the page policy blocks inline scripts.
 * The storage key and colours are mirrored in theme.ts; theme.test.tsx keeps them equal.
 */
(function () {
  var choice = null;
  try {
    choice = localStorage.getItem("pdf-tools.theme");
  } catch {
    // Storage can be blocked; the system theme still applies.
  }
  var dark =
    choice === "dark" ||
    (choice !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? "#1d1e20" : "#ffffff";
})();
