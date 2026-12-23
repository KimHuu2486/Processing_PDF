import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderUi } from "../test/render";
import { MoreSettings } from "./SettingsPanel";

describe("MoreSettings", () => {
  it("opens and closes under its own title", async () => {
    const { user } = renderUi(<MoreSettings title="Limits">content</MoreSettings>);
    const button = screen.getByRole("button", { name: "Limits" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
  });

  it("can start open", () => {
    renderUi(<MoreSettings title="Limits" isInitiallyOpen>content</MoreSettings>);
    expect(screen.getByRole("button", { name: "Limits" })).toHaveAttribute("aria-expanded", "true");
  });
});
