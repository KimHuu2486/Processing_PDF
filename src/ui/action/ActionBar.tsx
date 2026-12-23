import { CircleAlert, CircleCheck, ChevronDown, TriangleAlert } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";

import { FileName } from "../files/FileName";
import { formatElapsed, formatPercent } from "../lib/format";
import { Button } from "../primitives/Button";
import { Icon } from "../primitives/Icon";
import { Menu, type MenuItemData } from "../primitives/Menu";
import { Progress } from "../primitives/Progress";
import { StatusLine, type StatusLineProps } from "../primitives/StatusLine";
import { useStrings } from "../uiContext";

export interface ToolAction {
  label: string;
  onAction: () => void;
}
export interface DownloadAction {
  label: string;
  href: string;
  fileName: string;
}
interface ResultFields {
  /** What was done, when that needs more than the title. One line each. */
  facts?: readonly string[];
  /** A limit of the result, or how the server copy was handled. */
  note?: string;
  /** What was lost or changed on the way. One line each. */
  warnings?: readonly string[];
  /** A link to a file, or an action that makes the file first. */
  download?: DownloadAction | ToolAction;
  /** Each file on its own, when the main download is a ZIP. */
  files?: readonly { id: string; name: string; detail?: string; href: string }[];
  /** "Continue with this file" and the compatible tools. */
  next?: { label: string; items: readonly MenuItemData[] };
  startOver?: ToolAction;
}

export type ActionBarState =
  | {
      kind: "ready";
      action: ToolAction;
      /** What the user must still do. Shown when the button is pressed; the button stays enabled. */
      missing?: string;
      status?: StatusLineProps;
    }
  | { kind: "processing"; label: string; value: number | null; onCancel: () => void }
  | ({
      kind: "done";
      title: string;
      detail?: string;
      deleteFromServer?: ToolAction;
    } & ResultFields)
  | ({
      kind: "partial";
      title: string;
      failures: readonly { id: string; name: string; reason: string }[];
      retry: ToolAction;
    } & ResultFields)
  | { kind: "error"; title: string; detail: string; actions: readonly ToolAction[] }
  | {
      kind: "consent";
      text: string;
      learnMore?: { label: string; href: string };
      /** The labelled button is the consent, for example "Upload and convert to PDF". */
      action: ToolAction;
      useBrowser?: ToolAction;
    }
  | {
      kind: "waking";
      title: string;
      detail: string;
      /** Milliseconds, as from Date.now(). */
      startedAt: number;
      onCancel: () => void;
      /** Offered when the start takes long. Leave out while attempts go on by themselves. */
      retry?: ToolAction;
      useBrowser?: ToolAction;
    };

type Of<K extends ActionBarState["kind"]> = Extract<ActionBarState, { kind: K }>;
type FocusRef = RefObject<HTMLElement | null>;
const asButton = (ref: FocusRef) => ref as Ref<HTMLButtonElement>;

const SHOW_WAKING_AFTER = 3;
const OFFER_RETRY_AFTER = 90;

function Buttons({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 @min-[45rem]:flex-row @min-[45rem]:justify-end">{children}</div>
  );
}

function Ready({ state, focusRef }: { state: Of<"ready">; focusRef: FocusRef }) {
  const [shown, setShown] = useState<string>();
  const problem = state.missing !== undefined && shown === state.missing ? state.missing : undefined;
  return (
    <div className="grid gap-1 @min-[45rem]:flex @min-[45rem]:items-center @min-[45rem]:justify-end @min-[45rem]:gap-4">
      {problem ? (
        <StatusLine tone="error" text={problem} />
      ) : (
        state.status && <StatusLine {...state.status} />
      )}
      <Button
        ref={asButton(focusRef)}
        variant="primary"
        size="main"
        onPress={() => {
          if (state.missing === undefined) state.action.onAction();
          else setShown(state.missing);
        }}
      >
        {state.action.label}
      </Button>
    </div>
  );
}

function Processing({ state, focusRef }: { state: Of<"processing">; focusRef: FocusRef }) {
  const strings = useStrings();
  return (
    <div className="grid gap-3">
      <Progress label={state.label} value={state.value} />
      <Button ref={asButton(focusRef)} onPress={state.onCancel} className="justify-self-end">
        {strings.cancel}
      </Button>
    </div>
  );
}

function ResultHeading({
  tone,
  title,
  detail,
  focusRef,
}: {
  tone: "success" | "warning" | "danger";
  title: string;
  detail?: ReactNode;
  focusRef: FocusRef;
}) {
  const icon = { success: CircleCheck, warning: TriangleAlert, danger: CircleAlert }[tone];
  const color = { success: "text-success", warning: "text-warning", danger: "text-danger" }[tone];
  return (
    <div className="flex gap-3">
      <Icon icon={icon} className={`mt-[3px] ${color}`} />
      <div className="min-w-0 flex-1">
        <h2
          ref={focusRef as Ref<HTMLHeadingElement>}
          tabIndex={-1}
          className="text-lg font-semibold wrap-anywhere outline-none"
        >
          {title}
        </h2>
        {detail && <p className="wrap-anywhere text-text-2">{detail}</p>}
      </div>
    </div>
  );
}

function ResultActions({ download, files, next, startOver, children }: ResultFields & { children?: ReactNode }) {
  return (
    <>
      {files && files.length > 0 && (
        <ul className="max-h-48 overflow-y-auto overscroll-contain rounded-md border border-border">
          {files.map((file) => (
            <li key={file.id} className="border-b border-border last:border-b-0">
              <a
                href={file.href}
                download={file.name}
                className="flex min-h-11 items-center gap-3 px-3 text-text hover:bg-text/8 focus-visible:-outline-offset-2"
              >
                <FileName name={file.name} className="flex-1 underline underline-offset-4" />
                {file.detail && (
                  <span className="shrink-0 text-sm text-text-2 tabular-nums">{file.detail}</span>
                )}
              </a>
            </li>
          ))}
        </ul>
      )}
      <Buttons>
        {download && (
          <Button
            variant="primary"
            size="main"
            {...("href" in download
              ? { href: download.href, download: download.fileName }
              : { onPress: download.onAction })}
            className="@min-[45rem]:order-last"
          >
            {download.label}
          </Button>
        )}
        {children}
        {next && next.items.length > 0 && (
          <Menu
            title={next.label}
            sections={[{ id: "next", items: next.items }]}
            trigger={
              <Button className="min-h-12">
                {next.label}
                <Icon icon={ChevronDown} />
              </Button>
            }
          />
        )}
        {startOver && (
          <Button variant="quiet" className="min-h-12" onPress={startOver.onAction}>
            {startOver.label}
          </Button>
        )}
      </Buttons>
    </>
  );
}

function ResultDetails({
  facts,
  warnings,
  note,
  deleteFromServer,
}: Pick<ResultFields, "facts" | "warnings" | "note"> & { deleteFromServer?: ToolAction }) {
  return (
    <>
      {facts && facts.length > 0 && (
        <ul className="grid max-h-48 list-disc gap-1 overflow-y-auto overscroll-contain pl-8 text-sm">
          {facts.map((fact) => (
            <li key={fact} className="wrap-anywhere">
              {fact}
            </li>
          ))}
        </ul>
      )}
      {warnings && warnings.length > 0 && (
        <ul className="grid max-h-48 gap-2 overflow-y-auto overscroll-contain text-sm">
          {warnings.map((warning) => (
            <li key={warning} className="flex min-w-0 gap-2">
              <Icon icon={TriangleAlert} className="text-warning" />
              <span className="min-w-0 wrap-anywhere">{warning}</span>
            </li>
          ))}
        </ul>
      )}
      {(note || deleteFromServer) && (
        <div className="flex flex-wrap items-center gap-x-2 text-sm text-text-2">
          {note}
          {deleteFromServer && (
            <Button
              variant="quiet"
              tone="danger"
              className="px-2 text-sm"
              onPress={deleteFromServer.onAction}
            >
              {deleteFromServer.label}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

function Done({ state, focusRef }: { state: Of<"done">; focusRef: FocusRef }) {
  return (
    <div className="grid gap-4">
      <ResultHeading tone="success" title={state.title} detail={state.detail} focusRef={focusRef} />
      <ResultDetails {...state} />
      <ResultActions
        download={state.download}
        files={state.files}
        next={state.next}
        startOver={state.startOver}
      />
    </div>
  );
}

function Partial({ state, focusRef }: { state: Of<"partial">; focusRef: FocusRef }) {
  return (
    <div className="grid gap-4">
      <ResultHeading tone="warning" title={state.title} focusRef={focusRef} />
      <ul className="grid max-h-48 gap-2 overflow-y-auto overscroll-contain">
        {state.failures.map((failure) => (
          <li key={failure.id} className="min-w-0">
            <FileName name={failure.name} className="font-medium" />
            <p className="text-sm text-danger">{failure.reason}</p>
          </li>
        ))}
      </ul>
      <ResultDetails {...state} />
      <ResultActions
        download={state.download}
        files={state.files}
        next={state.next}
        startOver={state.startOver}
      >
        <Button className="min-h-12" onPress={state.retry.onAction}>
          {state.retry.label}
        </Button>
      </ResultActions>
    </div>
  );
}

function Failed({ state, focusRef }: { state: Of<"error">; focusRef: FocusRef }) {
  return (
    <div className="grid gap-4">
      <div role="alert">
        <ResultHeading tone="danger" title={state.title} detail={state.detail} focusRef={focusRef} />
      </div>
      {state.actions.length > 0 && (
        <Buttons>
          {state.actions.map((action, index) => (
            <Button
              key={action.label}
              variant={index === 0 ? "primary" : "secondary"}
              className={index === 0 ? "min-h-12 @min-[45rem]:order-last" : "min-h-12"}
              onPress={action.onAction}
            >
              {action.label}
            </Button>
          ))}
        </Buttons>
      )}
    </div>
  );
}

function Consent({ state, focusRef }: { state: Of<"consent">; focusRef: FocusRef }) {
  const textId = useId();
  return (
    <div className="grid gap-3">
      <div>
        <p id={textId} className="wrap-anywhere">
          {state.text}
        </p>
        {state.learnMore && (
          <a
            href={state.learnMore.href}
            className="inline-flex min-h-11 items-center rounded-md text-text underline underline-offset-4"
          >
            {state.learnMore.label}
          </a>
        )}
      </div>
      <Buttons>
        <Button
          ref={asButton(focusRef)}
          variant="primary"
          size="main"
          aria-describedby={textId}
          onPress={state.action.onAction}
          className="@min-[45rem]:order-last"
        >
          {state.action.label}
        </Button>
        {state.useBrowser && (
          <Button className="min-h-12" onPress={state.useBrowser.onAction}>
            {state.useBrowser.label}
          </Button>
        )}
      </Buttons>
    </div>
  );
}

function Waking({ state, focusRef }: { state: Of<"waking">; focusRef: FocusRef }) {
  const strings = useStrings();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  const elapsed = (now - state.startedAt) / 1000;
  const isShown = elapsed >= SHOW_WAKING_AFTER;
  const isLate = elapsed >= OFFER_RETRY_AFTER;

  useEffect(() => {
    if (isShown && document.activeElement === document.body) focusRef.current?.focus();
  }, [isShown, focusRef]);

  return (
    // The height is kept while nothing is shown, so a fast start does not move the page.
    <div className="grid min-h-28 content-start gap-3">
      <div className="flex items-start gap-4">
        <div role="status" className="min-w-0 flex-1">
          {isShown && (
            <>
              <p className="text-lg font-semibold">{state.title}</p>
              <p className="text-text-2">{state.detail}</p>
            </>
          )}
        </div>
        {isShown && (
          <span className="pt-0.5 text-text-2 tabular-nums">{formatElapsed(elapsed)}</span>
        )}
      </div>
      {isShown && (
        <Buttons>
          {isLate && state.retry && (
            <Button
              variant="primary"
              className="@min-[45rem]:order-last"
              onPress={state.retry.onAction}
            >
              {state.retry.label}
            </Button>
          )}
          {isLate && state.useBrowser && (
            <Button onPress={state.useBrowser.onAction}>{state.useBrowser.label}</Button>
          )}
          <Button ref={asButton(focusRef)} onPress={state.onCancel}>
            {strings.cancel}
          </Button>
        </Buttons>
      )}
    </div>
  );
}

/** Speaks the step at the start, about every quarter and at the end. */
function useProgressAnnouncement(state: ActionBarState) {
  const { locale } = useStrings();
  let key = "";
  let text = "";
  if (state.kind === "processing") {
    const { label, value } = state;
    key = value === null ? label : `quarter ${Math.floor(value / 25)}`;
    text = value === null ? label : `${label} ${formatPercent(value, locale)}`;
  }
  const [spoken, setSpoken] = useState({ key, text });
  if (spoken.key !== key) setSpoken({ key, text });
  return spoken.key === key ? spoken.text : text;
}

export interface ActionBarProps {
  state: ActionBarState;
}

/**
 * The action area of a tool. Its state replaces the content in place, and focus follows:
 * to Cancel while processing, back to the action, and to the heading of a result.
 */
export function ActionBar({ state }: ActionBarProps) {
  const root = useRef<HTMLDivElement>(null);
  const focusRef = useRef<HTMLElement>(null);
  const lastKind = useRef(state.kind);
  const announcement = useProgressAnnouncement(state);
  const { kind } = state;

  useEffect(() => {
    if (lastKind.current === kind) return;
    lastKind.current = kind;
    const active = document.activeElement;
    const isResult = kind === "done" || kind === "partial";
    const isFree = !active || active === document.body || root.current?.contains(active);
    if (isResult || isFree) focusRef.current?.focus();
  }, [kind]);

  return (
    <div ref={root} className="@container min-w-0">
      {state.kind === "ready" && <Ready state={state} focusRef={focusRef} />}
      {state.kind === "processing" && <Processing state={state} focusRef={focusRef} />}
      {state.kind === "done" && <Done state={state} focusRef={focusRef} />}
      {state.kind === "partial" && <Partial state={state} focusRef={focusRef} />}
      {state.kind === "error" && <Failed state={state} focusRef={focusRef} />}
      {state.kind === "consent" && <Consent state={state} focusRef={focusRef} />}
      {state.kind === "waking" && (
        <Waking key={state.startedAt} state={state} focusRef={focusRef} />
      )}
      {(state.kind === "processing" || state.kind === "ready") && (
        <p role="status" className="sr-only">
          {announcement}
        </p>
      )}
    </div>
  );
}
