import { ListOrdered } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "page-numbers",
  capabilities: [40, 43],
  category: "edit",
  execution: "local",
  title: { vi: "Số trang và đầu, chân trang", en: "Page numbers, header and footer" },
  shortTitle: { vi: "Đánh số", en: "Page numbers" },
  description: {
    vi: "Thêm số trang, ngày hoặc chữ ở mép trang",
    en: "Add page numbers, dates or text at page edges",
  },
  aliases: {
    vi: ["đánh số trang", "header", "footer", "tiêu đề trang", "hàng loạt"],
    en: ["numbering", "header", "footer", "batch"],
  },
  icon: ListOrdered,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
