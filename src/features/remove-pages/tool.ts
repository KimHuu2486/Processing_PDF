import { FileX } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "remove-pages",
  capabilities: [5, 7],
  category: "organize",
  execution: "local",
  title: { vi: "Xóa trang", en: "Remove pages" },
  shortTitle: { vi: "Xóa trang", en: "Remove" },
  description: {
    vi: "Bỏ các trang không cần, kể cả trang trắng",
    en: "Delete unwanted pages, including blank ones",
  },
  aliases: {
    vi: ["bỏ trang", "xóa trang trắng", "loại trang"],
    en: ["delete pages", "remove blank pages"],
  },
  icon: FileX,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
