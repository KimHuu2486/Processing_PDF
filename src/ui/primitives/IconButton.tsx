import type { Ref } from "react";
import { Button, Link, Tooltip, TooltipTrigger } from "react-aria-components";

import { cn } from "../../lib/cn";
import { Icon, type IconComponent } from "./Icon";

export interface IconButtonProps {
  label: string;
  icon: IconComponent;
  onPress?: () => void;
  href?: string;
  isDisabled?: boolean;
  /** Set for on/off buttons such as Pin. */
  isPressed?: boolean;
  className?: string;
  iconClassName?: string;
  ref?: Ref<HTMLButtonElement>;
}

const styles =
  "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors duration-120 ease-ui hover:bg-text/8 active:bg-text/12 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent";

export function IconButton({
  label,
  icon,
  href,
  isPressed,
  isDisabled,
  className,
  iconClassName,
  ref,
  onPress,
}: IconButtonProps) {
  const glyph = <Icon icon={icon} className={iconClassName} />;
  return (
    <TooltipTrigger delay={500} closeDelay={0}>
      {href === undefined ? (
        <Button
          ref={ref}
          aria-label={label}
          aria-pressed={isPressed}
          isDisabled={isDisabled}
          onPress={onPress}
          className={cn(styles, className)}
        >
          {glyph}
        </Button>
      ) : (
        <Link aria-label={label} href={href} onPress={onPress} className={cn(styles, className)}>
          {glyph}
        </Link>
      )}
      <Tooltip
        offset={6}
        className="max-w-64 rounded-md bg-text px-2 py-1 text-sm text-bg transition-opacity duration-120 data-entering:opacity-0 data-exiting:opacity-0"
      >
        {label}
      </Tooltip>
    </TooltipTrigger>
  );
}
