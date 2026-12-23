import { FileOutput } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "extract-pages",
  capabilities: [4],
  category: "organize",
  execution: "local",
  title: { vi: "Trích trang", en: "Extract pages" },
  shortTitle: { vi: "Trích trang", en: "Extract" },
  description: { vi: "Lưu các trang đã chọn thành tệp mới", en: "Save selected pages as a new file" },
  aliases: {
    vi: ["lấy trang", "lưu một trang", "tách lấy trang"],
    en: ["pull pages", "save pages", "select pages"],
  },
  icon: FileOutput,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
