import { useState } from "react";

import { Button } from "../primitives/Button";
import { Dialog } from "../primitives/Dialog";
import { NumberField } from "../primitives/NumberField";
import { useStrings } from "../uiContext";

export interface MoveDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  pageCount: number;
  /** `after` is a page number: 0 is the start. It is also the index that PageGrid's onMove takes. */
  onMove: (after: number) => void;
}

function MoveBody({ onOpenChange, pageCount, onMove }: MoveDialogProps) {
  const strings = useStrings();
  const [after, setAfter] = useState(1);
  const [typed, setTyped] = useState<number | null>(1);
  const move = (page: number) => {
    onMove(page);
    onOpenChange(false);
  };
  return (
    <div className="grid gap-4">
      <NumberField
        label={strings.move.after}
        value={after}
        onChange={setAfter}
        onTypedChange={setTyped}
        onEnter={move}
        min={0}
        max={pageCount}
        allowDecimals={false}
        autoFocus
      />
      <div className="grid grid-cols-2 gap-2">
        <Button onPress={() => move(0)}>{strings.move.start}</Button>
        <Button onPress={() => move(pageCount)}>{strings.move.end}</Button>
      </div>
      <Button
        variant="primary"
        className="min-h-12"
        onPress={() => {
          if (typed !== null) move(typed);
        }}
      >
        {strings.move.confirm}
      </Button>
    </div>
  );
}

/** The path without dragging, for long files. */
export function MoveDialog(props: MoveDialogProps) {
  const strings = useStrings();
  return (
    <Dialog title={strings.move.title} isOpen={props.isOpen} onOpenChange={props.onOpenChange}>
      <MoveBody {...props} />
    </Dialog>
  );
}
