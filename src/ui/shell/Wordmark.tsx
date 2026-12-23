import { cn } from "../../lib/cn";
import { useStrings } from "../uiContext";

/** A page with a folded corner, the only rich object of the product. */
function PageMark() {
  return (
    <svg aria-hidden width="20" height="24" viewBox="0 0 20 24" className="shrink-0">
      <path d="M2 1h10l7 7v13a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2Z" className="fill-brand" />
      <path d="M12 1v5a2 2 0 0 0 2 2h5Z" className="fill-bg" />
    </svg>
  );
}

export interface WordmarkProps {
  href?: string;
  /** Leaves out the byline below 360 px, where it does not fit beside a search button. */
  isTight?: boolean;
}

export function Wordmark({ href = "#/", isTight = false }: WordmarkProps) {
  const strings = useStrings();
  return (
    <div className="flex min-w-0 items-center md:gap-2" translate="no">
      <a
        href={href}
        className="-ml-2 flex min-h-11 items-center gap-2 rounded-md px-2 text-lg font-semibold whitespace-nowrap text-text no-underline"
      >
        <PageMark />
        {strings.productName}
      </a>
      <span
        className={cn("text-sm whitespace-nowrap text-text-2", isTight && "max-[359.98px]:hidden")}
      >
        {strings.byline}
      </span>
    </div>
  );
}
