import { GitCompareArrows } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "compare",
  capabilities: [63],
  category: "utilities",
  execution: "local",
  title: { vi: "So sánh PDF", en: "Compare PDFs" },
  description: {
    vi: "Tìm điểm khác nhau giữa hai tệp",
    en: "Find the differences between two files",
  },
  aliases: {
    vi: ["đối chiếu", "khác nhau", "hai phiên bản"],
    en: ["diff", "changes", "versions"],
  },
  icon: GitCompareArrows,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
