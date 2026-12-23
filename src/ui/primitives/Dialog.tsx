import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Dialog as AriaDialog, Heading, Modal, ModalOverlay } from "react-aria-components";

import { cn } from "../../lib/cn";
import { useStrings } from "../uiContext";
import { IconButton } from "./IconButton";
import { overlayStyles, sheetStyles } from "./overlayStyles";

export interface DialogProps {
  title: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  children: ReactNode;
  /** Buttons, main action last. */
  footer?: ReactNode;
  /** `sheet` keeps the sheet up to 1024, for settings that become a side panel there. */
  kind?: "dialog" | "sheet";
  /** `alertdialog` for a question that must be answered before going on. */
  role?: "dialog" | "alertdialog";
}

/** A centred dialog that becomes a bottom sheet below 768. */
export function Dialog({
  title,
  isOpen,
  onOpenChange,
  children,
  footer,
  kind = "dialog",
  role,
}: DialogProps) {
  const strings = useStrings();
  return (
    <ModalOverlay
      isDismissable
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      className={cn(overlayStyles, kind === "dialog" && "md:items-center md:p-6")}
    >
      <Modal
        className={cn(
          sheetStyles,
          "max-h-[85%] w-full",
          kind === "dialog" ? "md:max-w-120 md:rounded-lg" : "md:max-w-160",
        )}
      >
        <AriaDialog role={role} className="flex min-h-0 flex-col">
          <header className="flex items-start gap-2 pt-2 pr-2 pl-4 md:pl-6">
            <Heading slot="title" className="min-w-0 flex-1 py-2.5 text-lg font-semibold text-balance">
              {title}
            </Heading>
            <IconButton label={strings.close} icon={X} onPress={() => onOpenChange(false)} />
          </header>
          <div
            className={cn(
              "min-h-0 overflow-y-auto overscroll-contain px-4 pt-2 pb-4 md:px-6",
              !footer && "pb-[max(1.5rem,env(safe-area-inset-bottom))]",
            )}
          >
            {children}
          </div>
          {footer && (
            <footer className="flex flex-col-reverse gap-2 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:flex-row md:justify-end md:px-6">
              {footer}
            </footer>
          )}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}
