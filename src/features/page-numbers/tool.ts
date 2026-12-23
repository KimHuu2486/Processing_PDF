import { ListOrdered } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "page-numbers",
  capabilities: [40, 43],
  category: "edit",
  execution: "local",
  title: { vi: "Đánh số trang", en: "Page numbers" },
  shortTitle: { vi: "Đánh số", en: "Page numbers" },
  description: {
    vi: "Thêm số trang với vị trí, cỡ chữ và phạm vi tùy chọn.",
    en: "Add page numbers with the position, size and range you choose.",
  },
  aliases: {
    vi: ["số trang"],
    en: ["numbering"],
  },
  icon: ListOrdered,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
