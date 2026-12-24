import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button as AriaButton, Disclosure, DisclosurePanel, Heading } from "react-aria-components";

import { cn } from "../../lib/cn";
import { useHasNoSidePanel } from "../lib/useMediaQuery";
import { useStrings } from "../uiContext";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";

export interface SettingsFormProps {
  children: ReactNode;
  /** Rarely needed options, behind "More options". */
  more?: ReactNode;
}

export function SettingsForm({ children, more }: SettingsFormProps) {
  const strings = useStrings();
  return (
    // Its fields ask for the width of the form, which a side panel makes narrow in a wide window.
    <div className="@container grid gap-4">
      {children}
      {more && <MoreSettings title={strings.moreOptions}>{more}</MoreSettings>}
    </div>
  );
}

export interface MoreSettingsProps {
  title: string;
  isInitiallyOpen?: boolean;
  children: ReactNode;
}

/** Settings that stay closed until they are asked for. */
export function MoreSettings({ title, isInitiallyOpen = false, children }: MoreSettingsProps) {
  return (
    <Disclosure className="group" defaultExpanded={isInitiallyOpen}>
      <Heading level={3} className="m-0">
        <AriaButton
          slot="trigger"
          className="-mx-2 flex min-h-11 cursor-pointer items-center gap-1 rounded-md px-2 text-base font-semibold hover:bg-text/8"
        >
          <Icon
            icon={ChevronDown}
            className="transition-transform duration-120 ease-ui group-data-expanded:rotate-180"
          />
          {title}
        </AriaButton>
      </Heading>
      <DisclosurePanel className="grid gap-4 data-[expanded]:pt-2">{children}</DisclosurePanel>
    </Disclosure>
  );
}

export interface SettingsPanelProps extends SettingsFormProps {
  title: string;
  className?: string;
}

/** The same form as a 320 px side panel from 1024, and behind a button in a sheet below it. */
export function SettingsPanel({ title, className, ...form }: SettingsPanelProps) {
  const strings = useStrings();
  const [isOpen, setOpen] = useState(false);

  if (useHasNoSidePanel()) {
    return (
      <>
        <Button variant="quiet" icon={SlidersHorizontal} onPress={() => setOpen(true)}>
          {strings.options}
        </Button>
        <Dialog title={title} isOpen={isOpen} onOpenChange={setOpen} kind="sheet">
          <SettingsForm {...form} />
        </Dialog>
      </>
    );
  }
  return (
    <aside
      aria-label={title}
      className={cn("w-80 shrink-0 overflow-y-auto border-l border-border bg-surface p-6", className)}
    >
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      <SettingsForm {...form} />
    </aside>
  );
}
