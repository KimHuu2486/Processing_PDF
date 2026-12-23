import { HomeScreen } from "../home/HomeScreen";
import { AppHeader } from "../shell/AppHeader";
import { Footer } from "../shell/Footer";
import { galleryLinks, galleryMenu } from "./galleryMenu";
import { pick, type Language } from "./text";
import { galleryCategories, galleryTools } from "./tools";

export function HomeGallery({ language, isFull = false }: { language: Language; isFull?: boolean }) {
  const t = pick(language);
  const tools = galleryTools(language, isFull ? ["merge", "page-numbers"] : []);
  const categories = galleryCategories(language);
  return (
    <>
      <AppHeader menu={galleryMenu(language)} />
      <HomeScreen
        title={t("Công cụ PDF", "PDF tools")}
        openLabel={t("Mở tệp", "Open file")}
        tools={isFull ? tools.filter((tool) => tool.execution !== "server") : tools}
        categories={categories}
        recent={isFull ? ["compress", "split", "images-to-pdf", "sign", "crop"] : []}
        onOpenFiles={() => undefined}
        notice={
          isFull && (
            <>
              {t(
                "11 công cụ cần tải tệp lên đang được ẩn.",
                "11 tools that need an upload are hidden.",
              )}{" "}
              <button type="button" className="min-h-11 cursor-pointer font-semibold text-text underline underline-offset-4">
                {t("Hiện lại", "Show them")}
              </button>
            </>
          )
        }
      />
      <Footer links={galleryLinks(language)} />
    </>
  );
}
