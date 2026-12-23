import { useState } from "react";

import { Button } from "../primitives/Button";
import { Dialog } from "../primitives/Dialog";
import { parsePageRange } from "../primitives/pageRange";
import { PageRangeField } from "../primitives/PageRangeField";
import { useStrings } from "../uiContext";

export interface SelectPagesDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  pageCount: number;
  /** Receives page numbers, starting at 1. */
  onSelect: (pages: number[]) => void;
}

function SelectPagesBody({ onOpenChange, pageCount, onSelect }: SelectPagesDialogProps) {
  const strings = useStrings();
  const [text, setText] = useState("");
  const submit = () => {
    const range = parsePageRange(text, pageCount);
    if (!range.ok) return;
    onSelect(range.pages);
    onOpenChange(false);
  };
  return (
    <div className="grid gap-4">
      <PageRangeField
        label={strings.pages.selectPages}
        value={text}
        onChange={setText}
        pageCount={pageCount}
        emptyHelp={strings.rangeSyntax}
        onEnter={submit}
        autoFocus
      />
      <Button variant="primary" className="min-h-12" onPress={submit}>
        {strings.done}
      </Button>
    </div>
  );
}

/** Selects pages by number, for files too long to tap through. */
export function SelectPagesDialog(props: SelectPagesDialogProps) {
  const strings = useStrings();
  return (
    <Dialog title={strings.pages.selectPages} isOpen={props.isOpen} onOpenChange={props.onOpenChange}>
      <SelectPagesBody {...props} />
    </Dialog>
  );
}
