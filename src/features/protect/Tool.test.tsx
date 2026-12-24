import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { JobOutput } from "../../platform/job";
import { ALL_PERMISSIONS } from "../../pdf/permissions";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import type { ProtectionReport } from "./operation";
import ProtectTool from "./Tool";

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

async function open(protection: ProtectionReport = { isProtected: false }) {
  report.current = protection;
  const user = userEvent.setup();
  const { container } = renderUi(<ProtectTool />);
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["%PDF"], "a.pdf", { type: "application/pdf" }));
  await screen.findByLabelText("Mật khẩu mở tệp");
  return user;
}
const submit = (name = "Đặt mật khẩu") => screen.getByRole("button", { name });
const limits = () => screen.getByRole("button", { name: "Giới hạn quyền" });

describe("ProtectTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    job = idleJob();
  });
  afterEach(() => {
    window.location.hash = "";
  });

  it("needs only a password, and says that it cannot be recovered", async () => {
    const user = await open();
    expect(screen.getByLabelText("Mật khẩu mở tệp")).toHaveAccessibleDescription(/Chúng tôi không thể khôi phục/);
    await user.click(submit());
    expect(job.run).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Nhập mật khẩu mở tệp hoặc chọn quyền cần giới hạn.");
    await user.type(screen.getByLabelText("Mật khẩu mở tệp"), "mot-hai");
    await user.click(submit());
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      currentPassword: undefined, openPassword: "mot-hai", ownerPassword: undefined, permissions: ALL_PERMISSIONS,
      outputName: "a_protected.pdf",
    });
  });

  it("explains a password that other apps could not enter", async () => {
    const user = await open();
    await user.type(screen.getByLabelText("Mật khẩu mở tệp"), "ok😀");
    await user.tab();
    expect(screen.getByLabelText("Mật khẩu mở tệp")).toBeInvalid();
    await user.click(submit());
    expect(job.run).not.toHaveBeenCalled();
  });

  it("limits what others may do, with an owner password and a warning where it is set", async () => {
    const user = await open();
    await user.click(limits());
    expect(screen.getByText("Một số ứng dụng có thể bỏ qua các giới hạn này.")).toBeVisible();
    await user.click(screen.getByRole("checkbox", { name: "Sao chép chữ và ảnh" }));
    await user.click(submit());
    expect(screen.getByRole("alert")).toHaveTextContent(/mật khẩu chủ sở hữu/);
    await user.type(screen.getByLabelText("Mật khẩu chủ sở hữu"), "chu");
    await user.click(submit());
    expect(job.run).toHaveBeenCalledWith(expect.objectContaining({
      openPassword: undefined, ownerPassword: "chu", permissions: { ...ALL_PERMISSIONS, copying: false },
    }));
  });

  it("refuses the same password for opening and for the owner", async () => {
    const user = await open();
    await user.type(screen.getByLabelText("Mật khẩu mở tệp"), "chu");
    await user.click(limits());
    await user.click(screen.getByRole("checkbox", { name: "Sửa nội dung" }));
    await user.type(screen.getByLabelText("Mật khẩu chủ sở hữu"), "chu");
    await user.click(submit());
    expect(job.run).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/khác với mật khẩu mở tệp/);
  });

  it("changes the password of a protected file", async () => {
    const user = await open(locked);
    await user.click(submit("Đổi mật khẩu"));
    expect(screen.getByRole("alert")).toHaveTextContent("Nhập mật khẩu hiện tại của tệp.");
    await user.type(screen.getByLabelText("Mật khẩu hiện tại"), "cu");
    await user.type(screen.getByLabelText("Mật khẩu mở tệp"), "moi");
    await user.click(submit("Đổi mật khẩu"));
    expect(job.run).toHaveBeenCalledWith(expect.objectContaining({ currentPassword: "cu", openPassword: "moi" }));
  });

  it("starts from the limits that the file has", async () => {
    const user = await open({ ...locked, needsPasswordToOpen: false, access: "user", permissions: { ...ALL_PERMISSIONS, printing: "none" } });
    expect(limits()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /^Không cho in/ })).toBeVisible();
    expect(screen.getByLabelText("Mật khẩu chủ sở hữu hiện tại")).toBeVisible();
    expect(screen.getByLabelText("Mật khẩu mở tệp")).toHaveAccessibleDescription(/ai cũng mở được/);
    expect(user).toBeDefined();
  });

  it("opens the limits when a link asks for them", async () => {
    window.location.hash = "#/protect?mode=permissions";
    await open();
    expect(limits()).toHaveAttribute("aria-expanded", "true");
  });
});
