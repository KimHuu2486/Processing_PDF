import { useEffect, useState } from "react";

import { useFileAdmission } from "../shared/useFileAdmission";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { PasswordDialog } from "./PasswordDialog";
import tool from "./tool";
import { usePasswordQuestion } from "./usePasswordQuestion";
import { openViewerFile, type OpenedPdf } from "./viewerDocument";
import { ViewerScreen } from "./ViewerScreen";

export default function ViewerTool() {
  const [opened, setOpened] = useState<OpenedPdf | null>(null);
  const password = usePasswordQuestion();
  const admission = useFileAdmission<OpenedPdf>({
    kind: "pdf",
    parse: (file, signal) => openViewerFile(file, signal, password.ask),
    onAccepted: ([next]) => setOpened(next),
    release: (unused) => void unused.close(),
  });
  useEffect(() => () => void opened?.close(), [opened]);

  if (opened) return <ViewerScreen opened={opened} onOpenAnother={() => setOpened(null)} />;
  return (
    <ToolPage tool={tool} isEmpty action={null}>
      <ToolFiles tool={tool} admission={admission} onFiles={(files) => void admission.addFiles(files)} hasFiles={false} />
      <PasswordDialog question={password.question} />
    </ToolPage>
  );
}
