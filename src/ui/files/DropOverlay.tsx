import { useStrings } from "../uiContext";

export function DropOverlay() {
  const strings = useStrings();
  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-bg/90 p-4">
      <p className="flex size-full items-center justify-center rounded-lg border-2 border-dashed border-select text-lg font-semibold">
        {strings.dropHere}
      </p>
    </div>
  );
}
