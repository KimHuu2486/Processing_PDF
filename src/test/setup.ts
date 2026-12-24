import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";

import { registerMessages } from "../platform/i18n";
import type { Catalog } from "../platform/messages";

// Screens load their code first, which takes longer than a second on a busy machine.
configure({ asyncUtilTimeout: 4000 });

// The app loads these with each tool; tests render tools directly.
const catalogs = (locale: string) =>
  Object.assign(
    {},
    ...Object.entries(
      import.meta.glob<Catalog>("../features/*/messages.*.ts", { eager: true, import: "default" }),
    )
      .filter(([path]) => path.endsWith(`.${locale}.ts`))
      .map(([, messages]) => messages),
  ) as Catalog;
registerMessages({ vi: catalogs("vi"), en: catalogs("en") });

// jsdom has FileReader but does not implement Blob.arrayBuffer yet.
if (!Blob.prototype.arrayBuffer) {
  Object.defineProperty(Blob.prototype, "arrayBuffer", {
    configurable: true,
    value: function (this: Blob): Promise<ArrayBuffer> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(this);
      });
    },
  });
}

if (!("DOMMatrix" in globalThis)) {
  Object.defineProperty(globalThis, "DOMMatrix", {
    configurable: true,
    value: class DOMMatrix {},
  });
}

if (!URL.createObjectURL) {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: () => `blob:test-${crypto.randomUUID()}`,
  });
}

if (!URL.revokeObjectURL) {
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => undefined,
  });
}

// jsdom lays nothing out: no media query matches and nothing scrolls.
if (typeof window !== "undefined" && !window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (media: string) => ({
      media,
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

if (typeof Element !== "undefined" && !Element.prototype.scrollTo) {
  Object.defineProperty(Element.prototype, "scrollTo", {
    configurable: true,
    writable: true,
    value: () => undefined,
  });
}
