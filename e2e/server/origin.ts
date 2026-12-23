/** The backend container, for requests by the tests themselves. */
export const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT ?? 18330);
export const BACKEND = `http://127.0.0.1:${BACKEND_PORT}`;
/** The proxy in front of it, which is what the app talks to. */
export const API_PORT = Number(process.env.E2E_API_PORT ?? 4190);
export const API_ORIGIN = `http://127.0.0.1:${API_PORT}`;
