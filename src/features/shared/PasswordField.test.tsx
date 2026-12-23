import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { renderUi } from "../../test/renderUi";
import { PasswordField } from "./PasswordField";

function Field() {
  const [value, setValue] = useState("");
  return <PasswordField label="Mật khẩu mới" value={value} onChange={setValue} />;
}

describe("PasswordField", () => {
  it("hides the password until the user asks to see it", async () => {
    const user = userEvent.setup();
    renderUi(<Field />);
    const field = screen.getByLabelText("Mật khẩu mới");
    await user.type(field, "Bí mật 1");
    expect(field).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Hiện mật khẩu: Mật khẩu mới" }));
    expect(field).toHaveAttribute("type", "text");
    expect(field).toHaveValue("Bí mật 1");
    await user.click(screen.getByRole("button", { name: "Ẩn mật khẩu: Mật khẩu mới" }));
    expect(field).toHaveAttribute("type", "password");
  });

  it("asks the browser not to fill in or correct anything", () => {
    renderUi(<Field />);
    const field = screen.getByLabelText("Mật khẩu mới");
    // Browsers ignore "off" for passwords and would offer those of this site.
    expect(field).toHaveAttribute("autocomplete", "new-password");
    expect(field).toHaveAttribute("autocapitalize", "none");
    expect(field).toHaveAttribute("spellcheck", "false");
  });
});
