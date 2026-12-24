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
    vi: "Chia một tệp thành nhiều tệp nhỏ hơn",
    en: "Divide one file into several smaller files",
  },
  aliases: {
    vi: ["chia pdf", "cắt pdf", "tách trang chẵn lẻ", "hàng loạt"],
    en: ["separate", "divide", "page ranges", "odd even", "batch"],
  },
  icon: Scissors,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
