import { AlignVerticalSpaceAround } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "deskew",
  capabilities: [15],
  category: "optimize",
  execution: "server",
  title: { vi: "Chỉnh thẳng trang", en: "Deskew pages" },
  description: {
    vi: "Làm thẳng các trang quét bị nghiêng",
    en: "Straighten tilted scanned pages",
  },
  aliases: {
    vi: ["trang bị nghiêng", "làm thẳng bản quét"],
    en: ["straighten", "tilted scan"],
  },
  icon: AlignVerticalSpaceAround,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
