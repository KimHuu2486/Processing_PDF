import { Camera } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "scan-to-pdf",
  capabilities: [26],
  category: "to-pdf",
  execution: "local",
  title: { vi: "Quét sang PDF", en: "Scan to PDF" },
  shortTitle: { vi: "Quét", en: "Scan" },
  description: {
    vi: "Chụp giấy tờ bằng camera và lưu thành PDF",
    en: "Capture paper documents with your camera",
  },
  aliases: {
    vi: ["chụp tài liệu", "máy quét", "scan"],
    en: ["camera", "scanner", "document photo"],
  },
  icon: Camera,
  accept: ["image/jpeg", "image/png", ".jpg", ".jpeg", ".png"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
