import { useStrings } from "../uiContext";

export interface FooterProps {
  links: readonly { id: string; label: string; href: string }[];
}

export function Footer({ links }: FooterProps) {
  const strings = useStrings();
  return (
    <footer className="border-t border-border pb-[env(safe-area-inset-bottom)] text-sm text-text-2">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 px-4 py-2 md:px-6 lg:px-8">
        <span translate="no" className="py-2">
          {strings.productName} {strings.byline}
        </span>
        <ul className="-mx-2 flex flex-wrap">
          {links.map((link) => (
            <li key={link.id}>
              <a
                href={link.href}
                className="inline-flex min-h-11 items-center rounded-md px-2 text-text-2 underline underline-offset-4 hover:text-text"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
