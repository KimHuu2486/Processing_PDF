import { EyeOff } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "redact",
  capabilities: [53],
  category: "security",
  execution: "local",
  title: { vi: "Che và xóa nội dung", en: "Redact PDF" },
  shortTitle: { vi: "Che và xóa nội dung", en: "Redact" },
  description: {
    vi: "Xóa hẳn chữ và ảnh nhạy cảm khỏi trang",
    en: "Permanently remove sensitive text and images",
  },
  aliases: {
    vi: ["bôi đen", "ẩn thông tin", "xóa thông tin nhạy cảm"],
    en: ["black out", "censor", "hide text"],
  },
  icon: EyeOff,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
