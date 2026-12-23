import { Info, LayoutGrid, Settings, ShieldCheck, Workflow } from "lucide-react";

import type { MenuSectionData } from "../primitives/Menu";
import { pick, type Language } from "./text";

export function galleryMenu(language: Language): MenuSectionData[] {
  const t = pick(language);
  return [
    {
      id: "main",
      items: [
        { id: "tools", label: t("Tất cả công cụ", "All tools"), icon: LayoutGrid, href: "#/" },
        { id: "workflows", label: t("Quy trình", "Workflows"), icon: Workflow, href: "#/workflows" },
        { id: "settings", label: t("Cài đặt", "Settings"), icon: Settings },
        { id: "privacy", label: t("Quyền riêng tư", "Privacy"), icon: ShieldCheck, href: "#/privacy" },
        { id: "about", label: t("Giới thiệu", "About"), icon: Info },
      ],
    },
    {
      id: "language",
      title: t("Ngôn ngữ", "Language"),
      selection: {
        value: language,
        onChange: (next) => {
          const query = new URLSearchParams(location.search);
          query.set("lang", next);
          location.search = query.toString();
        },
      },
      items: [
        { id: "vi", label: "Tiếng Việt" },
        { id: "en", label: "English" },
      ],
    },
  ];
}

export const galleryLinks = (language: Language) => [
  { id: "privacy", label: pick(language)("Quyền riêng tư", "Privacy"), href: "#/privacy" },
  { id: "source", label: pick(language)("Mã nguồn", "Source code"), href: "https://github.com" },
];
