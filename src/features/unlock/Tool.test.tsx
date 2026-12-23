import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { JobError } from "../../platform/errors";
import type { JobOutput } from "../../platform/job";
import { coreMessage } from "../../platform/messages";
import { ALL_PERMISSIONS } from "../../pdf/permissions";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import type { ProtectionReport } from "../protect/operation";
import UnlockTool from "./Tool";

let job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
const report = vi.hoisted(() => ({ current: {} as unknown }));
vi.mock("../../platform/instance", () => ({
  privacyPolicy: { localOnly: false },
  jobRunner: {
    prepare: () => () => {},
    start: () => ({
      cancel: () => {},
      result: Promise.resolve<JobOutput>({
        files: [{ name: "a.json", mimeType: "application/json", blob: new Blob([JSON.stringify(report.current)]) }],
      }),
    }),
  },
}));

const locked: ProtectionReport = {
  isProtected: true, algorithm: "AES-256", permissions: ALL_PERMISSIONS, needsPasswordToOpen: true, access: null, canChange: false,
};

async function open(protection: ProtectionReport) {
  report.current = protection;
  const user = userEvent.setup();
  const { container } = renderUi(<UnlockTool />);
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["%PDF"], "a.pdf", { type: "application/pdf" }));
  return user;
}

describe("UnlockTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    job = idleJob();
  });

  it("sends the password the user typed", async () => {
    const user = await open(locked);
    await user.type(await screen.findByLabelText("Mật khẩu của tệp"), "Bí mật");
    await user.click(screen.getByRole("button", { name: "Gỡ mật khẩu" }));
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }), password: "Bí mật", outputName: "a_unlocked.pdf",
    });
  });

  it("asks for the password before it runs", async () => {
    const user = await open(locked);
    await user.click(await screen.findByRole("button", { name: "Gỡ mật khẩu" }));
    expect(job.run).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Nhập mật khẩu của tệp.");
  });

  it("asks for the owner password when the file has limits", async () => {
    await open({ ...locked, permissions: { ...ALL_PERMISSIONS, printing: "none" }, needsPasswordToOpen: false, access: "user" });
    expect(await screen.findByLabelText("Mật khẩu chủ sở hữu")).toHaveAccessibleDescription(/giới hạn quyền/);
  });

  it("needs no password for a file that everyone may change", async () => {
    const user = await open({ ...locked, needsPasswordToOpen: false, access: "user", canChange: true });
    await user.click(await screen.findByRole("button", { name: "Gỡ mật khẩu" }));
    expect(screen.queryByLabelText(/Mật khẩu/)).toBeNull();
    expect(job.run).toHaveBeenCalledWith(expect.objectContaining({ password: "" }));
  });

  it("does not open a file without a password", async () => {
    await open({ isProtected: false });
    expect(await screen.findByText(/Tệp này không có mật khẩu hay giới hạn nào/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Gỡ mật khẩu" })).toBeNull();
  });

  it("shows a wrong password at the field", async () => {
    job = idleJob({ status: "error", error: new JobError("encrypted-pdf", { message: coreMessage("core.error.password-wrong") }).info });
    await open(locked);
    const field = await screen.findByLabelText("Mật khẩu của tệp");
    expect(field).toBeInvalid();
    expect(screen.getByText(/Mật khẩu không đúng/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Gỡ mật khẩu" })).toBeVisible();
  });
});
