import { Download, RotateCw, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "../primitives/Button";
import { Checkbox, Switch } from "../primitives/Checkbox";
import { Dialog } from "../primitives/Dialog";
import { IconButton } from "../primitives/IconButton";
import { Menu } from "../primitives/Menu";
import { NumberField } from "../primitives/NumberField";
import { PageRangeField } from "../primitives/PageRangeField";
import { Progress } from "../primitives/Progress";
import { Segmented } from "../primitives/Segmented";
import { Select } from "../primitives/Select";
import { StatusLine } from "../primitives/StatusLine";
import { TextField } from "../primitives/TextField";
import { useTheme } from "../theme/useTheme";
import { AppHeader } from "../shell/AppHeader";
import { useStrings } from "../uiContext";
import { galleryMenu } from "./galleryMenu";
import { pick, type Language } from "./text";
import { galleryTools } from "./tools";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 content-start gap-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const PAPERS = ["A3", "A4", "A5", "A6", "Letter", "Legal", "Tabloid", "Executive"].map((label) => ({
  id: label.toLowerCase(),
  label,
}));

export function PrimitivesScreen({ language }: { language: Language }) {
  const t = pick(language);
  const strings = useStrings();
  const [theme, setTheme] = useTheme();
  const [name, setName] = useState("");
  const [range, setRange] = useState("1-3, 8, 40");
  const [margin, setMargin] = useState(12.5);
  const [paper, setPaper] = useState("a4");
  const [mode, setMode] = useState<"a" | "b" | "c">("a");
  const [isWeb, setWeb] = useState(true);
  const [isLocal, setLocal] = useState(true);
  const [isOpen, setOpen] = useState(false);

  return (
    <>
      <AppHeader menu={galleryMenu(language)} tools={galleryTools(language)} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl px-4 py-6 md:px-6">
        <h1 className="mb-6 text-xl font-semibold">Primitives</h1>
        <div className="grid gap-8 md:grid-cols-2">
          <Group title={t("Nút", "Buttons")}>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary">{t("Gộp PDF", "Merge PDF")}</Button>
              <Button icon={Download}>{t("Tải xuống", "Download")}</Button>
              <Button variant="quiet">{t("Làm tệp khác", "Start with another file")}</Button>
              <Button tone="danger" onPress={() => setOpen(true)}>
                {t("Xóa vĩnh viễn 3 vùng", "Remove 3 areas permanently")}
              </Button>
              <Button isDisabled>{t("Không dùng được", "Unavailable")}</Button>
              <IconButton label={t("Xoay", "Rotate")} icon={RotateCw} />
              <Menu
                title={t("Khổ giấy", "Paper")}
                trigger={<Button>{t("Mở menu dài", "Open long menu")}</Button>}
                sections={[{ id: "papers", items: PAPERS }, { id: "delete", items: [{ id: "x", label: t("Xóa", "Delete"), icon: Trash2, tone: "danger" }] }]}
              />
            </div>
            <Segmented
              label={t("Giao diện", "Theme")}
              value={theme}
              onChange={setTheme}
              options={[
                { id: "system", label: t("Theo hệ thống", "System") },
                { id: "light", label: t("Sáng", "Light") },
                { id: "dark", label: t("Tối", "Dark") },
              ]}
            />
            <Segmented
              label={t("Phương thức nén", "Compression method")}
              value={mode}
              onChange={setMode}
              options={[
                { id: "a", label: t("Giữ nguyên chất lượng hình ảnh", "Keep the original image quality") },
                { id: "b", label: t("Cân bằng dung lượng và chất lượng", "Balance size and quality") },
                { id: "c", label: t("Nhỏ nhất có thể để gửi qua thư điện tử", "Smallest possible file for email") },
              ]}
            />
          </Group>
          <Group title={t("Ô nhập", "Fields")}>
            <TextField
              label={t("Tên tệp", "File name")}
              value={name}
              onChange={setName}
              suffix=".pdf"
              help={t("Có thể để trống.", "You can leave this empty.")}
            />
            <TextField
              label={t("Mật khẩu", "Password")}
              type="password"
              value="abc"
              onChange={() => undefined}
              error={t(
                "Mật khẩu không đúng. Kiểm tra lại chữ hoa và chữ thường.",
                "Wrong password. Check upper and lower case.",
              )}
            />
            <PageRangeField label={t("Trang", "Pages")} value={range} onChange={setRange} pageCount={24} />
            <NumberField label={t("Lề (mm)", "Margin (mm)")} value={margin} onChange={setMargin} max={100} />
            <Select label={t("Khổ giấy", "Paper size")} value={paper} onChange={setPaper} options={PAPERS} />
          </Group>
          <Group title={t("Bật tắt", "Toggles")}>
            <Checkbox
              label={t("Mở nhanh khi xem trên web", "Open faster on the web")}
              isSelected={isWeb}
              onChange={setWeb}
            />
            <Checkbox label={t("Trang bìa riêng", "Separate cover")} isSelected={false} onChange={() => undefined} />
            <Switch
              label={t("Chỉ xử lý trên máy này", "Process on this device only")}
              help={t("Ẩn các công cụ cần tải tệp lên.", "Hides tools that need an upload.")}
              isSelected={isLocal}
              onChange={setLocal}
            />
            <Switch label={t("Tắt", "Off")} isSelected={false} onChange={() => undefined} />
          </Group>
          <Group title={t("Trạng thái", "Status")}>
            <Progress label={t("Đang gộp tệp 2 / 3", "Merging file 2 of 3")} value={58} />
            <Progress label={t("Đang lưu", "Saving")} value={null} />
            <StatusLine
              text={t("Đã xóa 3 trang.", "3 pages deleted.")}
              action={{ label: strings.undo, onAction: () => undefined }}
            />
            <StatusLine tone="success" text={t("Đã xóa khỏi máy chủ", "Deleted from server")} />
            <StatusLine
              tone="warning"
              text={t(
                "Một số ứng dụng có thể bỏ qua các giới hạn này.",
                "Some apps may ignore these limits.",
              )}
            />
            <StatusLine tone="error" text={t("Cần giữ lại ít nhất một trang.", "Keep at least one page.")} />
          </Group>
        </div>
        <Dialog
          title={t("Xóa vĩnh viễn 3 vùng", "Permanently remove 3 areas")}
          isOpen={isOpen}
          onOpenChange={setOpen}
          footer={
            <>
              <Button onPress={() => setOpen(false)}>{strings.cancel}</Button>
              <Button tone="danger" onPress={() => setOpen(false)}>
                {t("Xóa vĩnh viễn", "Remove permanently")}
              </Button>
            </>
          }
        >
          <p>
            {t(
              "Tệp mới sẽ không còn nội dung này.",
              "The new file will not contain this content.",
            )}
          </p>
        </Dialog>
      </main>
    </>
  );
}
