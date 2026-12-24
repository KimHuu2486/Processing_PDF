import { Highlighter } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "annotate",
  capabilities: [38],
  category: "edit",
  execution: "local",
  title: { vi: "Ghi chú PDF", en: "Annotate PDF" },
  description: {
    vi: "Tô sáng, gạch chân, vẽ và thêm ghi chú",
    en: "Highlight, underline, draw and add notes",
  },
  aliases: {
    vi: ["tô sáng", "đánh dấu", "bình luận", "vẽ", "gạch ngang", "xóa ghi chú"],
    en: ["highlight", "comment", "underline", "draw", "strike out", "sticky note", "remove annotations"],
  },
  icon: Highlighter,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
