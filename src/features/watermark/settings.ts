import { mmToPoints } from "../shared/units";
import type { MarkImage } from "./markImage";
import type { MarkPosition, WatermarkPlacement } from "./operation";

export type Mode = "watermark" | "background";
export type Kind = "text" | "image";

/** The settings of both modes, so that switching between them loses nothing. */
export interface Settings {
  mode: Mode;
  kind: Kind;
  text: string;
  color: string;
  fontSize: number;
  /** Percent of the page width. */
  imageWidth: number;
  position: MarkPosition | "tile";
  /** Counterclockwise degrees. Logos are usually upright, words often slanted. */
  angles: Readonly<Record<Kind, number>>;
  opacity: number;
  marginMm: number;
  gapMm: number;
  layer: "over" | "under";
  backgroundKind: "color" | "image";
  backgroundColor: string;
  backgroundOpacity: number;
  fit: "cover" | "contain" | "stretch";
  /** As typed. Empty means every page. */
  pages: string;
  /** The images the user chose. They live as long as the screen. */
  logo: MarkImage | null;
  picture: MarkImage | null;
}

export const defaults = (mode: Mode, text: string): Settings => ({
  mode,
  kind: "text",
  text,
  color: "#c62828",
  fontSize: 64,
  imageWidth: 30,
  position: "center",
  angles: { text: 45, image: 0 },
  opacity: 30,
  marginMm: 10,
  gapMm: 25,
  layer: "over",
  backgroundKind: "color",
  backgroundColor: "#fff3c4",
  backgroundOpacity: 100,
  fit: "cover",
  pages: "",
  logo: null,
  picture: null,
});

export const placementOf = ({ position, marginMm, gapMm }: Settings): WatermarkPlacement =>
  position === "tile"
    ? { kind: "tile", gap: mmToPoints(gapMm) }
    : { kind: "single", position, margin: mmToPoints(marginMm) };

