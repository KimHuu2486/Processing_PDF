import { useRef, useState } from "react";

import { JobError } from "../../platform/errors";
import { useI18n } from "../../platform/i18n";
import { messagesOf } from "../../platform/messages";
import { ActionBar, type ActionBarState } from "../../ui/action/ActionBar";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { PlainFile } from "../shared/PlainFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFileAdmission } from "../shared/useFileAdmission";
import { decodeHtml, printableHtml, type PrintableHtml } from "./htmlDocument";
import tool from "./tool";

type HtmlToPdfMessages = typeof import("./messages.vi").default;
const message = messagesOf<HtmlToPdfMessages>();

interface Source extends PrintableHtml {
  readonly file: File;
}

async function readHtml(file: File): Promise<Source> {
  const printable = printableHtml(decodeHtml(new Uint8Array(await file.arrayBuffer())));
  if (printable.isEmpty) throw new JobError("unsupported-file", { message: message("html-to-pdf.empty") });
  return { file, ...printable };
}

/**
 * Shows the file in a frame that runs no script and loads nothing, and prints that frame. The
 * browser writes the PDF, so the app never has it and cannot tell whether it was saved.
 */
export default function HtmlToPdfTool() {
  const { t } = useI18n<HtmlToPdfMessages>();
  const [source, setSource] = useState<Source | null>(null);
  const [printing, setPrinting] = useState<"opened" | "impossible" | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const admission = useFileAdmission({
    kind: "other",
    parse: readHtml,
    onAccepted: ([opened]) => {
      setSource(opened);
      setPrinting(null);
    },
  });

  function startOver() {
    admission.reset();
    setSource(null);
    setPrinting(null);
  }

  function print() {
    const content = frame.current?.contentWindow;
    if (typeof content?.print !== "function") {
      setPrinting("impossible");
      return;
    }
    content.focus();
    content.print();
    setPrinting("opened");
  }

  /** Following a link would replace the page that is about to be printed. */
  function holdLinks() {
    frame.current?.contentDocument?.addEventListener("click", (event) => event.preventDefault());
  }

  const state: ActionBarState =
    printing === "opened"
      ? {
          kind: "done",
          title: t("html-to-pdf.done"),
          note: t("html-to-pdf.done-note"),
          download: { label: t("html-to-pdf.again"), onAction: print },
          startOver: { label: t("core.result.start-over"), onAction: startOver },
        }
      : {
          kind: "ready",
          action: { label: t("html-to-pdf.submit"), onAction: print },
          status: printing ? { tone: "error", text: t("html-to-pdf.no-print") } : undefined,
        };

  return (
    <ToolPage tool={tool} isEmpty={!source} action={<ActionBar state={state} />}>
      <div className="grid min-w-0 gap-2">
        {source && <PlainFile file={source.file} onRemove={startOver} />}
        <ToolFiles
          tool={tool}
          admission={admission}
          onFiles={admission.addFiles}
          hasFiles={source !== null}
          types={t("html-to-pdf.types")}
        />
        {!source && <p className="text-sm text-text-2">{t("html-to-pdf.no-address")}</p>}
      </div>
      <p className="text-text-2">{t("html-to-pdf.how")}</p>
      {source && (
        <div className="grid min-w-0 gap-2">
          {source.isPartial && <StatusLine tone="warning" text={t("html-to-pdf.partial")} />}
          {source.hadScripts && <StatusLine tone="warning" text={t("html-to-pdf.scripts")} />}
          <iframe
            ref={frame}
            title={t("html-to-pdf.preview")}
            sandbox="allow-same-origin allow-modals"
            srcDoc={source.html}
            onLoad={holdLinks}
            className="h-[60vh] min-h-80 w-full rounded-md border border-border bg-white scheme-light"
          />
        </div>
      )}
    </ToolPage>
  );
}
