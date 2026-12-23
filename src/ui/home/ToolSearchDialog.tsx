import { X } from "lucide-react";
import { Dialog, Modal, ModalOverlay } from "react-aria-components";

import { cn } from "../../lib/cn";
import { IconButton } from "../primitives/IconButton";
import { overlayStyles, sheetStyles } from "../primitives/overlayStyles";
import type { ToolItem } from "../tools";
import { useStrings } from "../uiContext";
import { ToolSearchField, ToolSearchResults } from "./ToolSearch";
import { useToolSearch } from "./useToolSearch";

export interface ToolSearchDialogProps {
  tools: readonly ToolItem[];
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

function SearchBody({ tools, onClose }: { tools: readonly ToolItem[]; onClose: () => void }) {
  const strings = useStrings();
  const search = useToolSearch(tools, { showAllWhenEmpty: true });
  return (
    <>
      <div className="flex items-center gap-1 border-b border-border p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pl-4">
        <ToolSearchField search={search} autoFocus className="flex-1" />
        <IconButton label={strings.close} icon={X} onPress={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <ToolSearchResults search={search} onOpen={onClose} />
      </div>
    </>
  );
}

/** Header search: the whole screen below 1024, a panel under the header above it. */
export function ToolSearchDialog({ tools, isOpen, onOpenChange }: ToolSearchDialogProps) {
  const strings = useStrings();
  return (
    <ModalOverlay
      isDismissable
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      className={cn(overlayStyles, "items-stretch lg:items-start lg:pt-16")}
    >
      <Modal
        className={cn(sheetStyles, "w-full rounded-none lg:max-h-[75%] lg:max-w-160 lg:rounded-lg")}
      >
        <Dialog aria-label={strings.search} className="flex min-h-0 flex-1 flex-col">
          <SearchBody tools={tools} onClose={() => onOpenChange(false)} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
