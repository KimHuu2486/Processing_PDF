import { X } from "lucide-react";
import { useRef, type ReactNode, type SyntheticEvent } from "react";
import { Dialog, Heading, Modal, ModalOverlay, Popover } from "react-aria-components";

import { cn } from "../../lib/cn";
import { useIsCompact } from "../lib/useMediaQuery";
import { useStrings } from "../uiContext";
import { IconButton } from "./IconButton";
import { overlayStyles, popoverStyles, sheetStyles } from "./overlayStyles";

const LONG_LIST = 6;

export interface AdaptivePopoverProps {
  title: string;
  itemCount: number;
  className?: string;
  children: ReactNode;
}

/**
 * A mouse opens the sheet on press, right under the pointer. Without this the release of that
 * same press would choose the item it lands on.
 */
function SheetContent({ children }: { children: ReactNode }) {
  const hasPressed = useRef(false);
  const ignoreFirstRelease = (event: SyntheticEvent) => {
    if (!hasPressed.current) event.stopPropagation();
  };
  return (
    <div
      onPointerDownCapture={() => (hasPressed.current = true)}
      onPointerUpCapture={ignoreFirstRelease}
      onMouseUpCapture={ignoreFirstRelease}
      className="min-h-0 overflow-y-auto overscroll-contain p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      {children}
    </div>
  );
}

/** A popover that becomes a sheet on small screens when it lists more than six items. */
export function AdaptivePopover({ title, itemCount, className, children }: AdaptivePopoverProps) {
  const strings = useStrings();
  const isSheet = useIsCompact() && itemCount > LONG_LIST;

  if (isSheet) {
    return (
      <ModalOverlay isDismissable className={overlayStyles}>
        <Modal className={cn(sheetStyles, "max-h-[85%] w-full")}>
          <Dialog className="flex min-h-0 flex-col">
            {({ close }) => (
              <>
                <header className="flex items-center gap-2 border-b border-border py-1 pr-2 pl-4">
                  <Heading slot="title" className="min-w-0 flex-1 text-lg font-semibold">
                    {title}
                  </Heading>
                  <IconButton label={strings.close} icon={X} onPress={close} />
                </header>
                <SheetContent>{children}</SheetContent>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    );
  }

  return (
    <Popover
      offset={4}
      containerPadding={8}
      className={cn(popoverStyles, "min-w-56", className)}
    >
      {children}
    </Popover>
  );
}
