import { Images } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "pdf-to-images",
  capabilities: [27, 28, 29, 35],
  category: "from-pdf",
  execution: "local",
  title: { vi: "PDF sang ảnh", en: "PDF to images" },
  description: {
    vi: "Lưu từng trang hoặc lấy các ảnh có trong tệp",
    en: "Save each page, or the pictures inside the file",
  },
  aliases: {
    vi: ["pdf sang jpg", "pdf sang png", "pdf sang webp", "trích ảnh", "hàng loạt"],
    en: ["pdf to jpg", "png", "webp", "extract images", "batch"],
  },
  icon: Images,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
