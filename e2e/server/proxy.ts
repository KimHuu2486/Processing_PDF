// Stands between the app and the backend like the proxy of a hosting service. It names the client
// for the limits of the backend, and it can fail in the ways a hosting service fails.
// Run directly by Node: node e2e/server/proxy.ts
import { createServer, request as send } from "node:http";
import { text } from "node:stream/consumers";

import { API_PORT, BACKEND_PORT } from "./origin.ts";

/** `asleep` answers with a page of the host, `down` not at all, `cut` drops the next result. */
export type ProxyMode = "up" | "asleep" | "down" | "cut";
export const CONTROL = "/__test";

let mode: ProxyMode = "up";
let address = "10.0.0.1";

if (import.meta.main) {
  createServer(async (request, response) => {
    if (request.url === CONTROL) {
      ({ mode, address } = { mode, address, ...(JSON.parse(await text(request)) as object) });
      response.end();
      return;
    }
    if (mode === "down") return void request.socket.destroy();
    if (mode === "asleep") {
      return void response.writeHead(503, { "content-type": "text/html" }).end("<h1>Starting</h1>");
    }
    const forwarded = send(
      {
        host: "127.0.0.1",
        port: BACKEND_PORT,
        path: request.url,
        method: request.method,
        headers: { ...request.headers, "x-forwarded-for": address },
      },
      async (answer) => {
        if (mode === "cut" && request.method === "GET" && request.url?.endsWith("/result")) {
          mode = "up";
          await text(answer);
          return void request.socket.destroy();
        }
        response.writeHead(answer.statusCode!, answer.headers);
        answer.pipe(response);
      },
    );
    forwarded.on("error", () => request.socket.destroy());
    response.on("close", () => forwarded.destroy());
    request.pipe(forwarded);
  }).listen(API_PORT, "127.0.0.1", () => console.log(`Proxy on ${API_PORT}`));
}
