import { FileArchive } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "compress",
  capabilities: [11, 13, 16],
  category: "optimize",
  execution: "hybrid",
  title: { vi: "Giảm dung lượng", en: "Compress PDF" },
  shortTitle: { vi: "Giảm dung lượng", en: "Compress" },
  description: {
    vi: "Làm tệp nhẹ hơn để gửi hoặc lưu",
    en: "Make a file smaller to send or store",
  },
  aliases: {
    vi: ["nén pdf", "giảm mb", "làm nhẹ tệp", "hàng loạt"],
    en: ["reduce size", "shrink", "optimize", "batch"],
  },
  icon: FileArchive,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
