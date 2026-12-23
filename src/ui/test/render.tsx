import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";

import { en } from "../gallery/strings";
import { UiProvider } from "../UiProvider";

/** Renders with the English strings and a user-event session. */
export function renderUi(element: ReactElement) {
  const user = userEvent.setup();
  const view = render(element, {
    wrapper: ({ children }) => <UiProvider strings={en}>{children}</UiProvider>,
  });
  return { user, ...view };
}
