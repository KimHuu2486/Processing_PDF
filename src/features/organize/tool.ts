import { Files } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "organize",
  capabilities: [3, 8, 9],
  category: "organize",
  execution: "local",
  title: { vi: "Sắp xếp trang", en: "Organize pages" },
  shortTitle: { vi: "Sắp xếp", en: "Organize" },
  description: {
    vi: "Đổi thứ tự, xoay, xóa hoặc chèn trang",
    en: "Reorder, rotate, delete or insert pages",
  },
  aliases: {
    vi: ["đổi thứ tự trang", "chèn trang trắng", "đảo ngược trang"],
    en: ["reorder", "rearrange", "insert blank", "reverse"],
  },
  icon: Files,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
