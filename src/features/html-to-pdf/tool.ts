import { FileCode } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "html-to-pdf",
  capabilities: [24],
  category: "to-pdf",
  execution: "local",
  title: { vi: "HTML sang PDF", en: "HTML to PDF" },
  description: {
    vi: "Chuyển tệp HTML thành PDF",
    en: "Convert an HTML file to PDF",
  },
  aliases: {
    vi: ["trang web sang pdf", "tệp html"],
    en: ["web page", "htm"],
  },
  icon: FileCode,
  accept: ["text/html", ".html", ".htm"],
  load: () => import("./Tool"),
};

export default tool;
