import { FileSpreadsheet } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "excel-to-pdf",
  capabilities: [20],
  category: "to-pdf",
  execution: "server",
  title: { vi: "Excel sang PDF", en: "Excel to PDF" },
  description: {
    vi: "Chuyển bảng tính XLSX thành PDF",
    en: "Convert XLSX spreadsheets to PDF",
  },
  aliases: {
    vi: ["bảng tính sang pdf", "xlsx sang pdf"],
    en: ["xlsx", "spreadsheet"],
  },
  icon: FileSpreadsheet,
  accept: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
