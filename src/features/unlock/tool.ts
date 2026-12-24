import { LockOpen } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "unlock",
  capabilities: [50],
  category: "security",
  execution: "local",
  title: { vi: "Gỡ mật khẩu", en: "Unlock PDF" },
  description: {
    vi: "Bỏ mật khẩu khỏi tệp bạn mở được",
    en: "Remove the password from a file you can open",
  },
  aliases: {
    vi: ["mở khóa pdf", "xóa mật khẩu", "bỏ giới hạn quyền", "hàng loạt"],
    en: ["remove password", "decrypt", "remove limits", "batch"],
  },
  icon: LockOpen,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
