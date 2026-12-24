import { FileText } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "text-to-pdf",
  capabilities: [22, 23],
  category: "to-pdf",
  execution: "local",
  title: { vi: "Văn bản sang PDF", en: "Text to PDF" },
  description: {
    vi: "Chuyển tệp TXT hoặc Markdown thành PDF",
    en: "Convert TXT or Markdown files to PDF",
  },
  aliases: {
    vi: ["txt sang pdf", "markdown sang pdf", "dán chữ", "hàng loạt"],
    en: ["txt", "md", "markdown", "plain text", "batch"],
  },
  icon: FileText,
  accept: ["text/plain", "text/markdown", ".txt", ".md", ".markdown"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
