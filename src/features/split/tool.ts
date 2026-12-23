import { Scissors } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "split",
  capabilities: [2],
  category: "organize",
  execution: "local",
  title: { vi: "Tách PDF", en: "Split PDF" },
  shortTitle: { vi: "Tách", en: "Split" },
  description: {
    vi: "Trích một khoảng trang liên tục thành tệp PDF mới.",
    en: "Extract a continuous page range into a new PDF.",
  },
  aliases: {
    vi: ["chia pdf", "cắt pdf"],
    en: ["separate", "divide", "page ranges"],
  },
  icon: Scissors,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
