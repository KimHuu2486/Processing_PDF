const POINTS_PER_MM = 72 / 25.4;

/** Screens show millimetres; documents are measured in points. */
export const mmToPoints = (millimetres: number) => millimetres * POINTS_PER_MM;

/** Rounded to a tenth, which is as fine as the screens show. */
export const pointsToMm = (points: number) => Math.round((points / POINTS_PER_MM) * 10) / 10;
