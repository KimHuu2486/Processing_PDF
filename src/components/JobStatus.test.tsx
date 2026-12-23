import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { setLocale } from "../platform/i18n";
import { idleJob } from "../test/job";
import { JobErrorNotice, JobStatus } from "./JobStatus";

afterEach(() => act(() => setLocale("vi")));

const pdf = (name: string) => ({ name, mimeType: "application/pdf", size: 2048, url: `blob:${name}` });

describe("JobStatus", () => {
  it("shows the message and percentage of a running job", () => {
    render(
      <JobStatus
        job={idleJob({
          status: "processing",
          progress: { phase: "processing", fraction: 0.5, message: { key: "core.job.adding-image", params: { current: 1, total: 2 } } },
        })}
        onReset={() => {}}
      />,
    );
    expect(screen.getByText("Đang thêm ảnh 1/2")).toBeInTheDocument();
    expect(screen.getByText("45%")).toBeInTheDocument();
  });

  it("starts with the preparing message at 0%", () => {
    render(<JobStatus job={idleJob({ status: "processing" })} onReset={() => {}} />);
    expect(screen.getByText("Đang chuẩn bị tài liệu…")).toBeInTheDocument();
    expect(screen.getByText("0%")).toBeInTheDocument();
  });

  it("offers one direct download for a single PDF", () => {
    render(<JobStatus job={idleJob({ status: "done", files: [pdf("a.pdf")] })} onReset={() => {}} />);
    expect(screen.getByRole("link", { name: "Tải PDF xuống" })).toHaveAttribute("download", "a.pdf");
    expect(screen.getByText("a.pdf · 2.0 KB")).toBeInTheDocument();
  });

  it("lists several files and shows warnings", () => {
    render(
      <JobStatus
        job={idleJob({ status: "done", files: [pdf("a.pdf"), pdf("b.pdf")], warnings: [{ key: "core.job.queued" }] })}
        onReset={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: "Tải a.pdf xuống" })).toHaveAttribute("href", "blob:a.pdf");
    expect(screen.getByRole("link", { name: "Tải b.pdf xuống" })).toBeInTheDocument();
    expect(screen.getByText("Đang chờ tác vụ khác hoàn tất")).toBeInTheDocument();
  });
});

describe("JobErrorNotice", () => {
  it("names the failing file and follows the language", () => {
    render(
      <JobErrorNotice
        job={idleJob({
          status: "error",
          error: { code: "corrupt-pdf", message: { key: "core.error.corrupt-pdf" }, file: "a.pdf", retryable: false },
        })}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("“a.pdf”: Không thể đọc file PDF.");
    act(() => setLocale("en"));
    expect(screen.getByRole("alert")).toHaveTextContent("“a.pdf”: The PDF could not be read.");
  });
});
