import { parseApiOrigin } from "./csp";

/** Origin of the server this build may use, or undefined when the app runs without one. */
export const apiOrigin = parseApiOrigin(import.meta.env.VITE_API_ORIGIN);
