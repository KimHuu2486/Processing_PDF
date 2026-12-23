import { FileText } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "word-to-pdf",
  capabilities: [19],
  category: "to-pdf",
  execution: "server",
  title: { vi: "Word sang PDF", en: "Word to PDF" },
  description: {
    vi: "Chuyển tệp DOCX thành PDF",
    en: "Convert DOCX files to PDF",
  },
  aliases: {
    vi: ["docx sang pdf", "văn bản word"],
    en: ["docx"],
  },
  icon: FileText,
  accept: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
