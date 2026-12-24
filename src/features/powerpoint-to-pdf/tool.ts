import { Presentation } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "powerpoint-to-pdf",
  capabilities: [21],
  category: "to-pdf",
  execution: "server",
  title: { vi: "PowerPoint sang PDF", en: "PowerPoint to PDF" },
  description: {
    vi: "Chuyển bản trình chiếu PPTX thành PDF",
    en: "Convert PPTX presentations to PDF",
  },
  aliases: {
    vi: ["trình chiếu sang pdf", "slide sang pdf"],
    en: ["pptx", "slides", "presentation"],
  },
  icon: Presentation,
  accept: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", ".pptx"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
