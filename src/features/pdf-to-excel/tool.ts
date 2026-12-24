import { Sheet } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "pdf-to-excel",
  capabilities: [31],
  category: "from-pdf",
  execution: "server",
  title: { vi: "PDF sang Excel", en: "PDF to Excel" },
  description: {
    vi: "Lấy bảng trong PDF ra tệp XLSX",
    en: "Pull tables from a PDF into XLSX",
  },
  aliases: {
    vi: ["trích bảng", "pdf sang xlsx"],
    en: ["xlsx", "tables", "spreadsheet"],
  },
  icon: Sheet,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
