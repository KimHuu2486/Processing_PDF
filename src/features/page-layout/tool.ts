import { BookOpen } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "page-layout",
  capabilities: [65, 66, 67],
  category: "utilities",
  execution: "local",
  title: { vi: "Bố cục in", en: "Print layout" },
  description: {
    vi: "Nhiều trang một tờ, in sổ gấp hoặc cắt đôi trang",
    en: "Several pages per sheet, booklets, split pages",
  },
  aliases: {
    vi: ["2 trang 1 tờ", "in sách", "cắt đôi trang", "hàng loạt"],
    en: ["n-up", "2 up", "booklet", "imposition", "split in half", "batch"],
  },
  icon: BookOpen,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
