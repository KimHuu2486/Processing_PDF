/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Origin of the optional backend, such as https://api.example.org. */
  readonly VITE_API_ORIGIN?: string;
  /** "off" ships a worker that removes the stored files and itself. */
  readonly VITE_SERVICE_WORKER?: string;
}
