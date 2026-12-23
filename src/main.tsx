import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app/App";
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
