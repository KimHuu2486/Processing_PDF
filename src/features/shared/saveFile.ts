/** Safari reads the URL after the click, so it stays valid for a while. */
const URL_LIFETIME_MS = 60_000;

/** Downloads a file without a link on the screen. */
export function saveFile(name: string, blob: Blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), URL_LIFETIME_MS);
}
