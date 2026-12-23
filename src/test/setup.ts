import "@testing-library/jest-dom/vitest";

import { registerMessages } from "../platform/i18n";
import type { Catalog } from "../platform/messages";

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
