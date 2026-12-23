import { Menu as MenuIcon, Search } from "lucide-react";
import { useState } from "react";

import { ToolSearchDialog } from "../home/ToolSearchDialog";
import { useSearchShortcut } from "../home/useSearchShortcut";
import { Button } from "../primitives/Button";
import { Icon } from "../primitives/Icon";
import { IconButton } from "../primitives/IconButton";
import { Menu, type MenuSectionData } from "../primitives/Menu";
import type { ToolItem } from "../tools";
import { useStrings } from "../uiContext";
import { SkipLink } from "./SkipLink";
import { Wordmark } from "./Wordmark";

export interface AppHeaderProps {
  menu: readonly MenuSectionData[];
  /** Turns on header search. Leave out on the homepage, where the field is in the page. */
  tools?: readonly ToolItem[];
  homeHref?: string;
}

function HeaderSearch({ tools }: { tools: readonly ToolItem[] }) {
  const strings = useStrings();
  const [isOpen, setOpen] = useState(false);
  const open = () => setOpen(true);
  useSearchShortcut(open);
  return (
    <>
      <IconButton label={strings.search} icon={Search} onPress={open} className="lg:hidden" />
      <button
        type="button"
        onClick={open}
        className="hidden min-h-11 w-80 cursor-pointer items-center gap-2 rounded-md border border-control bg-surface px-3 text-left text-base text-text-2 hover:bg-sunken lg:flex"
      >
        <Icon icon={Search} />
        <span className="flex-1">{strings.search}</span>
        <kbd aria-hidden className="rounded-sm border border-border px-1.5 font-sans text-sm">
          /
        </kbd>
      </button>
      <ToolSearchDialog tools={tools} isOpen={isOpen} onOpenChange={setOpen} />
    </>
  );
}

export function AppHeader({ menu, tools, homeHref }: AppHeaderProps) {
  const strings = useStrings();
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-bg pt-[env(safe-area-inset-top)]">
      <SkipLink />
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 md:px-6 lg:px-8">
        <Wordmark href={homeHref} isTight={tools !== undefined} />
        <div className="flex shrink-0 items-center md:gap-2">
          {tools && <HeaderSearch tools={tools} />}
          <Menu
            title={strings.menu}
            sections={menu}
            trigger={
              <Button variant="quiet" icon={MenuIcon} className="-mr-2 px-2">
                {strings.menu}
              </Button>
            }
          />
        </div>
      </div>
    </header>
  );
}
