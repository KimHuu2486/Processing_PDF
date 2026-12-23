import { Files } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "organize",
  capabilities: [3, 8, 9],
  category: "organize",
  execution: "local",
  title: { vi: "Sắp xếp PDF", en: "Organize pages" },
  shortTitle: { vi: "Sắp xếp", en: "Organize" },
  description: {
    vi: "Đổi thứ tự, xoay hoặc xóa các trang trong tài liệu.",
    en: "Reorder, rotate or delete the pages of a document.",
  },
  aliases: {
    vi: ["đổi thứ tự trang", "xoay trang", "xóa trang"],
    en: ["reorder", "rearrange", "rotate", "delete pages"],
  },
  icon: Files,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
