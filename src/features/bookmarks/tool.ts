import { BookMarked } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "bookmarks",
  capabilities: [48],
  category: "edit",
  execution: "local",
  title: { vi: "Mục lục PDF", en: "Bookmarks" },
  description: {
    vi: "Thêm, đổi tên và sắp xếp các mục dấu trang",
    en: "Add, rename and arrange bookmarks",
  },
  aliases: {
    vi: ["dấu trang", "bookmark", "đánh dấu chương"],
    en: ["outline", "table of contents", "chapters"],
  },
  icon: BookMarked,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
