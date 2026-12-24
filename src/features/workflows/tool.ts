import { Workflow } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "workflows",
  capabilities: [72],
  category: "utilities",
  execution: "hybrid",
  title: { vi: "Quy trình", en: "Workflows" },
  description: {
    vi: "Nối nhiều công cụ thành một lần chạy và lưu lại để dùng tiếp",
    en: "Run several tools in one go and save them for next time",
  },
  aliases: {
    vi: ["tự động", "nhiều bước", "hàng loạt", "nối công cụ"],
    en: ["automate", "batch", "steps", "chain", "pipeline"],
  },
  icon: Workflow,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: async () => (await import("./load")).load(),
};

export default tool;
