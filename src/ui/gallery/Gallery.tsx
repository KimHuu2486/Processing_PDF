import { useEffect } from "react";

import { UiProvider } from "../UiProvider";
import { ActionStates } from "./ActionStates";
import { EditorScreen } from "./EditorScreen";
import { GridScreen } from "./GridScreen";
import { HomeGallery } from "./HomeGallery";
import { PrimitivesScreen } from "./PrimitivesScreen";
import { SimpleScreen } from "./SimpleScreen";
import { en, vi } from "./strings";
import type { Language } from "./text";

const screens: Record<string, (props: { language: Language }) => React.ReactNode> = {
  home: (props) => <HomeGallery {...props} />,
  "home-full": (props) => <HomeGallery {...props} isFull />,
  primitives: (props) => <PrimitivesScreen {...props} />,
  actions: (props) => <ActionStates {...props} />,
  "simple-empty": (props) => <SimpleScreen {...props} state="empty" />,
  "simple-files": (props) => <SimpleScreen {...props} state="files" />,
  "simple-batch": (props) => <SimpleScreen {...props} state="batch" />,
  grid: (props) => <GridScreen {...props} pageCount={24} />,
  "grid-selected": (props) => <GridScreen {...props} pageCount={24} initiallySelected={[2, 3]} />,
  "grid-600": (props) => <GridScreen {...props} pageCount={600} />,
  editor: (props) => <EditorScreen {...props} />,
  "editor-selected": (props) => <EditorScreen {...props} hasSelection />,
};

/** `?screen=grid&lang=en`. The theme is the stored one, so the bootstrap script is exercised too. */
export function Gallery() {
  const query = new URLSearchParams(location.search);
  const language: Language = query.get("lang") === "en" ? "en" : "vi";
  const screen = screens[query.get("screen") ?? ""];

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <UiProvider strings={language === "vi" ? vi : en}>
      {screen ? screen({ language }) : <Index />}
    </UiProvider>
  );
}

function Index() {
  return (
    <main className="p-6">
      <h1 className="mb-4 text-xl font-semibold">UI gallery</h1>
      <ul>
        {Object.keys(screens).flatMap((name) =>
          (["vi", "en"] as const).map((language) => (
            <li key={name + language}>
              <a
                className="inline-flex min-h-11 items-center underline"
                href={`?screen=${name}&lang=${language}`}
              >
                {name} ({language})
              </a>
            </li>
          )),
        )}
      </ul>
    </main>
  );
}
