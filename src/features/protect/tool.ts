import { Lock } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "protect",
  capabilities: [49, 51, 52],
  category: "security",
  execution: "local",
  title: { vi: "Đặt mật khẩu", en: "Protect PDF" },
  description: {
    vi: "Đặt, đổi mật khẩu và giới hạn quyền sử dụng",
    en: "Set or change a password and limit permissions",
  },
  aliases: {
    vi: ["khóa pdf", "đổi mật khẩu", "chặn in", "chặn sao chép", "hàng loạt"],
    en: ["password", "encrypt", "lock", "permissions", "batch"],
  },
  icon: Lock,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
