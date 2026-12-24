import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { imageFile, stubImageDecoder } from "../../test/images";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import ImagesToPdfTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));

function tinyImages(count: number) {
  return Array.from(
    { length: count },
    (_, index) =>
      imageFile(`image-${index + 1}.png`),
  );
}

describe("ImagesToPdfTool large-input admission", () => {
  beforeEach(stubImageDecoder);
  afterEach(() => vi.unstubAllGlobals());
  it("warns at 201 image pages and lets the user cancel or continue", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<ImagesToPdfTool />);
    const input = container.querySelector('input[type="file"]');

    await user.upload(input as HTMLInputElement, tinyImages(201));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("201 trang");
    await user.click(screen.getByRole("button", { name: "Hủy" }));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/201 ảnh/)).not.toBeInTheDocument();

    await user.upload(input as HTMLInputElement, tinyImages(201));
    await user.click(
      await screen.findByRole("button", { name: "Vẫn tiếp tục" }),
    );
    expect(await screen.findByText(/201 ảnh/)).toBeInTheDocument();
  });

  it("sends the images in the order and rotation on screen, and frees removed previews", async () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const user = userEvent.setup();
    const { container, unmount } = renderUi(<ImagesToPdfTool />);
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      tinyImages(3),
    );
    await user.click(await screen.findByRole("button", { name: "Đưa image-2.png lên" }));
    await user.click(screen.getByRole("button", { name: "Xoay phải: image-2.png" }));
    revoke.mockClear();
    await user.click(screen.getByRole("button", { name: /^(Xóa|Bỏ).*image-3\.png/ }));
    expect(revoke).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Tạo PDF" }));
    expect(job.run).toHaveBeenCalledWith({
      images: [expect.objectContaining({ rotation: 90 }), expect.objectContaining({ rotation: 0 })],
      outputName: "image-2_images.pdf",
    });
    unmount();
    expect(revoke).toHaveBeenCalledTimes(3);
  });
});
