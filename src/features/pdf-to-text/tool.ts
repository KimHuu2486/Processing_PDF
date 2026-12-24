import { FileType } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "pdf-to-text",
  capabilities: [33],
  category: "from-pdf",
  execution: "local",
  title: { vi: "PDF sang văn bản", en: "PDF to text" },
  description: {
    vi: "Lấy phần chữ trong PDF ra tệp TXT",
    en: "Save the text in a PDF as a TXT file",
  },
  aliases: {
    vi: ["trích chữ", "lấy chữ", "sao chép văn bản", "pdf sang txt", "hàng loạt"],
    en: ["txt", "extract text", "copy text", "batch"],
  },
  icon: FileType,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
