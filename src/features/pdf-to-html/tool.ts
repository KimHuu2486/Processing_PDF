import { FileCode2 } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "pdf-to-html",
  capabilities: [36],
  category: "from-pdf",
  execution: "server",
  title: { vi: "PDF sang HTML", en: "PDF to HTML" },
  description: {
    vi: "Chuyển thành tệp mở được bằng trình duyệt",
    en: "Convert to a file that opens in a browser",
  },
  aliases: {
    vi: ["pdf sang trang web"],
    en: ["web page", "htm"],
  },
  icon: FileCode2,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
