import { ClipboardPen } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "fill-form",
  capabilities: [56, 59, 60, 61],
  category: "forms",
  execution: "local",
  title: { vi: "Điền biểu mẫu", en: "Fill form" },
  description: {
    vi: "Điền, đặt lại, nhập hoặc xuất dữ liệu biểu mẫu",
    en: "Fill, reset, import or export form data",
  },
  aliases: {
    vi: ["điền đơn", "điền form", "xuất csv", "nhập dữ liệu"],
    en: ["form filler", "reset", "csv", "json"],
  },
  icon: ClipboardPen,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
