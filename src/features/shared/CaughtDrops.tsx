import { useFileIntake } from "../../ui/files/useFileIntake";

/** For screens that take no more files: a dropped file must not replace the page. */
export function CaughtDrops() {
  useFileIntake(() => {}, false);
  return null;
}
