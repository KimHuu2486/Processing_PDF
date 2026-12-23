import { Merge } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "merge",
  capabilities: [1, 10],
  category: "organize",
  execution: "local",
  title: { vi: "Gộp PDF", en: "Merge PDF" },
  shortTitle: { vi: "Gộp", en: "Merge" },
  description: {
    vi: "Ghép nhiều tệp PDF theo thứ tự bạn chọn",
    en: "Combine PDF files in the order you choose",
  },
  aliases: { vi: ["ghép pdf", "nối pdf"], en: ["combine", "join"] },
  icon: Merge,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
