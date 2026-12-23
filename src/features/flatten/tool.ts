import { Layers2 } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "flatten",
  capabilities: [58],
  category: "forms",
  execution: "local",
  title: { vi: "Cố định nội dung", en: "Flatten PDF" },
  description: {
    vi: "Biến ô điền và ghi chú thành nội dung trang",
    en: "Turn form fields and notes into page content",
  },
  aliases: {
    vi: ["làm phẳng", "khóa biểu mẫu", "không cho sửa ô", "hàng loạt"],
    en: ["flatten form", "make non-editable", "batch"],
  },
  icon: Layers2,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
