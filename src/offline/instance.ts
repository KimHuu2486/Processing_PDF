import { useSyncExternalStore } from "react";

import { createInstallPrompt } from "./installPrompt";
import { createOffline } from "./offline";

export const offline = createOffline({
  container: navigator.serviceWorker,
  reload: () => window.location.reload(),
});
export const installPrompt = createInstallPrompt(window);

export const useOffline = () => useSyncExternalStore(offline.subscribe, offline.get);
export const useCanInstall = () => useSyncExternalStore(installPrompt.subscribe, installPrompt.isAvailable);
