export type Mode = "select" | "text" | "image" | "shape" | "link" | "replace";
export const SHAPES = ["rectangle", "ellipse", "line", "arrow", "cover"] as const;
export type Shape = (typeof SHAPES)[number];
