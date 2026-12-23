import type { LucideIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button as AriaButton, Link } from "react-aria-components";

import { cn } from "../../lib/cn";
import { buttonStyles, type ButtonLook } from "./buttonStyles";
import { Icon } from "./Icon";

export interface ButtonProps extends ButtonLook {
  children: ReactNode;
  icon?: LucideIcon;
  onPress?: () => void;
  /** Renders a link, for downloads and navigation. */
  href?: string;
  download?: string;
  type?: "button" | "submit";
  form?: string;
  isDisabled?: boolean;
  className?: string;
  ref?: Ref<HTMLButtonElement | HTMLAnchorElement>;
  id?: string;
  "aria-describedby"?: string;
  "aria-label"?: string;
  "aria-expanded"?: boolean;
}

export function Button({
  children,
  icon,
  variant,
  tone,
  size,
  href,
  download,
  className,
  ref,
  type,
  form,
  ...props
}: ButtonProps) {
  const content = (
    <>
      {icon && <Icon icon={icon} className="text-current" />}
      {children}
    </>
  );
  const styles = cn(buttonStyles({ variant, tone, size }), className);
  if (href !== undefined) {
    return (
      <Link
        {...props}
        ref={ref as Ref<HTMLAnchorElement>}
        href={href}
        download={download}
        className={styles}
      >
        {content}
      </Link>
    );
  }
  return (
    <AriaButton
      {...props}
      ref={ref as Ref<HTMLButtonElement>}
      type={type}
      form={form}
      className={styles}
    >
      {content}
    </AriaButton>
  );
}
