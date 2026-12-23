import { SquarePen } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "create-form",
  capabilities: [57],
  category: "forms",
  execution: "local",
  title: { vi: "Tạo biểu mẫu", en: "Create form" },
  description: {
    vi: "Thêm ô nhập, ô chọn và danh sách vào PDF",
    en: "Add text boxes, checkboxes and lists to a PDF",
  },
  aliases: {
    vi: ["thiết kế biểu mẫu", "thêm ô điền"],
    en: ["form builder", "fields", "checkbox"],
  },
  icon: SquarePen,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
