import { useRef, type ReactNode, type Ref } from "react";

import { Button, type ButtonProps } from "../primitives/Button";

export interface FileButtonProps
  extends Pick<ButtonProps, "variant" | "size" | "icon" | "className" | "isDisabled" | "aria-describedby"> {
  children: ReactNode;
  onFiles: (files: File[]) => void;
  /** Extensions and types for the system file dialog, such as `.pdf`. */
  accept?: readonly string[];
  multiple?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export function FileButton({ children, onFiles, accept, multiple, ref, ...button }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button {...button} ref={ref as ButtonProps["ref"]} onPress={() => input.current?.click()}>
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        multiple={multiple}
        accept={accept?.join(",")}
        disabled={button.isDisabled}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Choosing the same file again must fire another change event.
          event.target.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
    </>
  );
}
