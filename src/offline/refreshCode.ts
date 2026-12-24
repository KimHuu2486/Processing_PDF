const LIMIT_MS = 10_000;

/**
 * Gets the files of the page anew. WebKit keeps scripts that failed in memory, even when the page is
 * loaded again, until something else asks for them past its caches. Says whether the network answers.
 */
export async function refreshCode(): Promise<boolean> {
  const files = document.querySelectorAll<HTMLLinkElement | HTMLScriptElement>(
    "link[rel=modulepreload], script[src]",
  );
  const addresses = new Set([...files].map((file) => ("href" in file ? file.href : file.src)));
  const signal = AbortSignal.timeout(LIMIT_MS);
  const answers = [...addresses].map(async (address) =>
    (await fetch(address, { cache: "reload", signal })).arrayBuffer(),
  );
  return (await Promise.allSettled(answers)).every(({ status }) => status === "fulfilled");
}
