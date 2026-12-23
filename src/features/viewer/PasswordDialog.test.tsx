import { act, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderUi } from "../../test/renderUi";
import { PasswordDialog } from "./PasswordDialog";
import { usePasswordQuestion } from "./usePasswordQuestion";

describe("usePasswordQuestion", () => {
  it("asks, answers once and forgets the question", async () => {
    const { result } = renderHook(() => usePasswordQuestion());
    let answer!: Promise<string | null>;
    act(() => void (answer = result.current.ask("a.pdf", false)));
    expect(result.current.question).toMatchObject({ name: "a.pdf", isRetry: false });
    act(() => result.current.question!.answer("bí mật"));
    await expect(answer).resolves.toBe("bí mật");
    expect(result.current.question).toBeNull();
  });

  it("goes away without a password when the file is no longer wanted", async () => {
    const { result } = renderHook(() => usePasswordQuestion());
    const controller = new AbortController();
    let answer!: Promise<string | null>;
    act(() => void (answer = result.current.ask("a.pdf", false, controller.signal)));
    act(() => controller.abort());
    await expect(answer).resolves.toBeNull();
    expect(result.current.question).toBeNull();
  });
});

describe("PasswordDialog", () => {
  it("shows a wrong password until the user types again", async () => {
    const answer = vi.fn();
    renderUi(<PasswordDialog question={{ name: "a.pdf", isRetry: true, answer }} />);
    const wrong = "Mật khẩu không đúng. Kiểm tra lại chữ hoa và chữ thường.";
    expect(await screen.findByText(wrong)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Mật khẩu"), "x");
    expect(screen.queryByText(wrong)).not.toBeInTheDocument();
    await userEvent.keyboard("{Enter}");
    expect(answer).toHaveBeenCalledExactlyOnceWith("x");
  });
});
