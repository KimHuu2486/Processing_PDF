import { FilePenLine } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "pdf-to-word",
  capabilities: [30],
  category: "from-pdf",
  execution: "server",
  title: { vi: "PDF sang Word", en: "PDF to Word" },
  description: {
    vi: "Chuyển thành DOCX để sửa nội dung",
    en: "Convert to DOCX so you can edit the content",
  },
  aliases: {
    vi: ["pdf sang docx", "chuyển word"],
    en: ["docx", "editable"],
  },
  icon: FilePenLine,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
