import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderUi } from "../../../test/renderUi";
import { BoxFields } from "./BoxFields";

const MM = 72 / 25.4;
const page = { width: 200 * MM, height: 250 * MM };
const box = { x: 10 * MM, y: 20 * MM, width: 50 * MM, height: 25 * MM };

async function fill(name: string, value: string, keepsAspect = false) {
  const onChange = vi.fn();
  const user = userEvent.setup();
  renderUi(<BoxFields box={box} page={page} onChange={onChange} keepsAspect={keepsAspect} />);
  const field = screen.getByRole("spinbutton", { name });
  await user.clear(field);
  await user.type(field, value);
  const last = onChange.mock.lastCall![0];
  return Object.values({ x: last.x, y: last.y, width: last.width, height: last.height }).map((value) => Math.round((value / MM) * 10) / 10);
}

describe("BoxFields", () => {
  it("shows and changes the place in millimetres", async () => {
    expect(await fill("Từ mép trái (mm)", "30")).toEqual([30, 20, 50, 25]);
  });

  it("changes one side", async () => {
    expect(await fill("Chiều rộng (mm)", "80")).toEqual([10, 20, 80, 25]);
  });

  it("keeps the proportions", async () => {
    expect(await fill("Chiều rộng (mm)", "80", true)).toEqual([10, 20, 80, 40]);
  });
});
