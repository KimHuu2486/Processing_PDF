import { Stamp } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "watermark",
  capabilities: [39, 45],
  category: "edit",
  execution: "local",
  title: { vi: "Hình mờ và nền", en: "Watermark and background" },
  shortTitle: { vi: "Hình mờ", en: "Watermark" },
  description: {
    vi: "Đặt chữ, logo hoặc màu nền lên trang",
    en: "Put text, a logo or a color behind or over pages",
  },
  aliases: {
    vi: ["đóng dấu", "chèn logo", "watermark", "màu nền", "hàng loạt"],
    en: ["stamp", "logo", "background color", "batch"],
  },
  icon: Stamp,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
