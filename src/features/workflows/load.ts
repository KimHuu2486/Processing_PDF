import { loadMessages } from "../../platform/registry";
import { steps } from "../shared/steps";

/** The forms of the steps use the messages of their tools. */
export async function load() {
  const [screen] = await Promise.all([import("./Tool"), ...[...steps.keys()].map(loadMessages)]);
  return screen;
}
