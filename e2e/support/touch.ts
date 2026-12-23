// Real touch input. Playwright only has taps, so this uses the Chromium protocol.
import type { Page } from "@playwright/test";

export interface Point {
  x: number;
  y: number;
}

export const center = (box: { x: number; y: number; width: number; height: number }): Point => ({
  x: Math.round(box.x + box.width / 2),
  y: Math.round(box.y + box.height / 2),
});

/** Presses, waits for `holdMs`, moves in small steps and lets go. */
export async function touchDrag(page: Page, from: Point, to: Point, { holdMs = 0, steps = 10 } = {}) {
  const session = await page.context().newCDPSession(page);
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
  await page.waitForTimeout(holdMs);
  for (let step = 1; step <= steps; step++) {
    const at = (start: number, end: number) => Math.round(start + ((end - start) * step) / steps);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: at(from.x, to.x), y: at(from.y, to.y) }],
    });
    await page.waitForTimeout(16);
  }
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await session.detach();
}
