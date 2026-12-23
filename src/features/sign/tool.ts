import { Signature } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "sign",
  capabilities: [55],
  category: "forms",
  execution: "local",
  title: { vi: "Ký PDF", en: "Sign PDF" },
  description: {
    vi: "Vẽ, gõ hoặc tải lên hình chữ ký",
    en: "Draw, type or add an image of your signature",
  },
  aliases: {
    vi: ["chữ ký", "ký tên", "ký tài liệu"],
    en: ["signature", "esign", "initials"],
  },
  icon: Signature,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
