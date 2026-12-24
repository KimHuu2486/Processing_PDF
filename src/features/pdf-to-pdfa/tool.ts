import { Archive } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "pdf-to-pdfa",
  capabilities: [34],
  category: "from-pdf",
  execution: "server",
  title: { vi: "PDF sang PDF/A", en: "PDF to PDF/A" },
  description: {
    vi: "Tạo bản lưu trữ lâu dài theo chuẩn PDF/A",
    en: "Create a long-term archive copy",
  },
  aliases: {
    vi: ["lưu trữ lâu dài", "chuẩn pdfa"],
    en: ["pdfa", "archive", "iso 19005"],
  },
  icon: Archive,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
