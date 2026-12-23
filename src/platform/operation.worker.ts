/// <reference lib="webworker" />

import { createOperationHost, type WorkerRequest } from "./operationHost";
import { loadOperation } from "./operations";

const scope = self as unknown as DedicatedWorkerGlobalScope;

const handle = createOperationHost({
  load: loadOperation,
  post: (event) => scope.postMessage(event),
  now: () => performance.now(),
});

scope.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  void handle(data);
};
