import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app/App";
import { offline } from "./offline/instance";
import { initLocale } from "./platform/i18n";
// Applies Local-only Mode before any tool can run.
import "./platform/instance";
import "./styles.css";

initLocale();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// After the page has loaded, so that storing files does not slow down the first visit.
if (import.meta.env.PROD && import.meta.env.VITE_SERVICE_WORKER !== "off") {
  window.addEventListener("load", () => void offline.start());
}
