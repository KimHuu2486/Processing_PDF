import { render } from "@testing-library/react";
import type { ReactElement } from "react";

import { AppUi } from "../app/AppUi";

/** Renders with the texts that the app gives to the shared components. */
export const renderUi = (element: ReactElement) => render(element, { wrapper: AppUi });
