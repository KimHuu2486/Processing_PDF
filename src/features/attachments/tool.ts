import { Paperclip } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "attachments",
  capabilities: [69, 70],
  category: "utilities",
  execution: "local",
  title: { vi: "Tệp đính kèm", en: "Attachments" },
  description: {
    vi: "Thêm hoặc lấy tệp đính kèm trong PDF",
    en: "Add or save files attached to a PDF",
  },
  aliases: {
    vi: ["đính kèm tệp", "trích tệp đính kèm"],
    en: ["attach file", "embedded files"],
  },
  icon: Paperclip,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
