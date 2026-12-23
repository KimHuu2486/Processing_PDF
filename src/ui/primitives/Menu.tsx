import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Header, Menu as AriaMenu, MenuItem, MenuSection, MenuTrigger } from "react-aria-components";

import { cn } from "../../lib/cn";
import { AdaptivePopover } from "./AdaptivePopover";
import { Icon, type IconComponent } from "./Icon";
import { itemStyles } from "./overlayStyles";

export interface MenuItemData {
  id: string;
  label: string;
  icon?: IconComponent;
  /** Quiet text after the label, such as a shortcut. */
  detail?: string;
  href?: string;
  tone?: "default" | "danger";
  isDisabled?: boolean;
  onAction?: () => void;
}

export interface MenuSectionData {
  id: string;
  title?: string;
  items: readonly MenuItemData[];
  /** Makes the section a single choice, for example the language. */
  selection?: { value: string; onChange: (id: string) => void };
}

export interface MenuProps {
  /** A Button or IconButton. */
  trigger: ReactNode;
  /** Names the menu and heads the sheet on small screens. */
  title: string;
  sections: readonly MenuSectionData[];
}

export function Menu({ trigger, title, sections }: MenuProps) {
  const shown = sections.filter((section) => section.items.length > 0);
  const itemCount = shown.reduce((count, section) => count + section.items.length, 0);
  return (
    <MenuTrigger>
      {trigger}
      <AdaptivePopover title={title} itemCount={itemCount}>
        <AriaMenu aria-label={title} className="outline-none">
          {shown.map((section, index) => (
            <MenuSection
              key={section.id}
              // Sections and items share one key space. A section with the id of its own item would
              // contain itself, and the next update of the open menu would never end.
              id={`section:${section.id}`}
              aria-label={section.title ?? title}
              selectionMode={section.selection ? "single" : "none"}
              disallowEmptySelection
              selectedKeys={section.selection ? [section.selection.value] : []}
              onSelectionChange={(keys) => {
                const next = keys === "all" ? undefined : [...keys][0];
                if (next !== undefined) section.selection?.onChange(String(next));
              }}
              className={cn(index > 0 && "mt-1 border-t border-border pt-1")}
            >
              {section.title && (
                <Header className="px-3 pt-2 pb-1 text-sm text-text-2">{section.title}</Header>
              )}
              {section.items.map((item) => (
                <MenuItem
                  key={item.id}
                  id={item.id}
                  textValue={item.label}
                  {...(item.href ? { href: item.href } : {})}
                  isDisabled={item.isDisabled}
                  onAction={item.onAction}
                  className={cn(itemStyles, item.tone === "danger" && "text-danger")}
                >
                  {({ isSelected }) => (
                    <>
                      {item.icon && (
                        <Icon
                          icon={item.icon}
                          className={item.tone === "danger" ? "text-danger" : undefined}
                        />
                      )}
                      <span className="min-w-0 flex-1">{item.label}</span>
                      {item.detail && <span className="text-sm text-text-2">{item.detail}</span>}
                      {isSelected && <Icon icon={Check} className="text-select" />}
                    </>
                  )}
                </MenuItem>
              ))}
            </MenuSection>
          ))}
        </AriaMenu>
      </AdaptivePopover>
    </MenuTrigger>
  );
}
