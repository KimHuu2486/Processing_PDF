import { FileSearch } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { readDataOutput } from "../../pdf/jobData";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { useJob } from "../../platform/useJob";
import { Checkbox } from "../../ui/primitives/Checkbox";
import type { StatusLineProps } from "../../ui/primitives/StatusLine";
import { useStrings } from "../../ui/uiContext";
import { filePages, pageIds, selectedPages } from "../shared/filePages";
import { toInputFile } from "../shared/inputFile";
import { PageGridScreen } from "../shared/PageGridScreen";
import { routeParam } from "../shared/routeParam";
import { useOutputName } from "../shared/useOutputName";
import { usePageGrid } from "../shared/usePageGrid";
import { useToolJob } from "../shared/useToolJob";
import {
  DEFAULT_BLANK_THRESHOLD,
  findBlankPagesOperation,
  type BlankPageReport,
  type FindBlankPagesInput,
} from "./findBlankPages";
import { removePagesOperation, type RemovePagesInput, type RemovePagesMessages } from "./operation";
import tool from "./tool";

const execution: Execution<RemovePagesInput> = { kind: "local", local: removePagesOperation };
const search: Execution<FindBlankPagesInput> = { kind: "local", local: findBlankPagesOperation };

/** Room for a page number or scanner specks, but not for a line of text. */
const NEARLY_BLANK_THRESHOLD = 0.0005;

export default function RemovePagesTool() {
  const { t, text } = useI18n<RemovePagesMessages>();
  const strings = useStrings();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [includeNearly, setIncludeNearly] = useState(false);
  const [found, setFound] = useState<number | null>(null);
  const finder = useJob(search);
  const input = usePageGrid((opened) => {
    setSelected(new Set());
    if (routeParam("mode") === "blank") finder.run({ file: toInputFile(opened) });
  });
  const { source } = input;
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_removed"));
  const job = useToolJob(execution, { changes: [selected, name.fileName] });
  const pages = useMemo(() => filePages(source?.pageCount ?? 0), [source]);
  const pageIndices = selectedPages(pages, selected);
  const count = pageIndices.length;
  const isFinding = finder.status === "processing";

  const { status: finderStatus, files: findings } = finder;
  useEffect(() => {
    if (finderStatus !== "done") return;
    let isCurrent = true;
    void readDataOutput<BlankPageReport>({ files: findings }).then(({ ink }) => {
      if (!isCurrent) return;
      const threshold = includeNearly ? NEARLY_BLANK_THRESHOLD : DEFAULT_BLANK_THRESHOLD;
      const blank = [...ink.keys()].filter((pageIndex) => ink[pageIndex] <= threshold);
      setSelected(pageIds(blank));
      setFound(blank.length);
    });
    return () => {
      isCurrent = false;
    };
  }, [finderStatus, findings, includeNearly]);

  function status(): StatusLineProps | undefined {
    if (isFinding) {
      return { text: t("remove-pages.finding"), action: { label: strings.cancel, onAction: finder.reset } };
    }
    if (finder.status === "error" && finder.error) return { tone: "error", text: text(finder.error.message) };
    if (finder.status !== "done" || found === null) return undefined;
    return { text: found === 0 ? t("remove-pages.found-none") : t("remove-pages.found", { count: found }) };
  }

  function find() {
    if (!source) return;
    setFound(null);
    finder.run({ file: toInputFile(source) });
  }

  function missing() {
    if (count === 0) return t("remove-pages.error.empty");
    return count === pages.length ? t("remove-pages.error.all") : undefined;
  }

  function startOver() {
    input.close();
    finder.reset();
    setFound(null);
    setSelected(new Set());
    name.reset();
    job.reset();
  }

  return (
    <PageGridScreen
      tool={tool}
      input={input}
      pages={pages}
      selected={selected}
      onSelectedChange={(next) => !job.isProcessing && setSelected(next)}
      actions={[
        {
          id: "find",
          label: t("remove-pages.find"),
          icon: FileSearch,
          isDisabled: isFinding || job.isProcessing,
          onAction: find,
        },
      ]}
      settings={
        <Checkbox
          label={t("remove-pages.nearly-blank")}
          help={t("remove-pages.nearly-blank-help")}
          isSelected={includeNearly}
          isDisabled={job.isProcessing}
          onChange={setIncludeNearly}
        />
      }
      name={name}
      job={job}
      label={count === 0 ? t("remove-pages.submit-empty") : t("remove-pages.submit", { count })}
      missing={missing()}
      status={status()}
      onRun={() => {
        if (!source) return;
        if (isFinding) finder.reset();
        job.run({ file: toInputFile(source), pageIndices, outputName: name.fileName });
      }}
      doneTitle={t("remove-pages.done", { count })}
      onStartOver={startOver}
    />
  );
}
