export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** In points from the top left of the displayed page. */
export interface Box extends Point, Size {}

export type Corner = "north-west" | "north-east" | "south-west" | "south-east";

export interface ResizeOptions {
  /** Shortest side, in points. */
  readonly minimum?: number;
  readonly keepsAspect?: boolean;
}

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function moveBox(box: Box, dx: number, dy: number, page: Size): Box {
  return {
    ...box,
    x: clamp(box.x + dx, 0, Math.max(0, page.width - box.width)),
    y: clamp(box.y + dy, 0, Math.max(0, page.height - box.height)),
  };
}

/** Moves one corner; the opposite corner stays where it is. */
export function resizeBox(
  box: Box,
  corner: Corner,
  dx: number,
  dy: number,
  page: Size,
  { minimum = 1, keepsAspect = false }: ResizeOptions = {},
): Box {
  const isWest = corner.endsWith("west");
  const isNorth = corner.startsWith("north");
  const [right, bottom] = [box.x + box.width, box.y + box.height];
  const room = {
    width: isWest ? right : page.width - box.x,
    height: isNorth ? bottom : page.height - box.y,
  };
  let width = box.width + (isWest ? -dx : dx);
  let height = box.height + (isNorth ? -dy : dy);
  if (keepsAspect) {
    const [across, down] = [width / box.width, height / box.height];
    const scale = clamp(
      Math.abs(across - 1) >= Math.abs(down - 1) ? across : down,
      minimum / Math.min(box.width, box.height),
      Math.min(room.width / box.width, room.height / box.height),
    );
    width = box.width * scale;
    height = box.height * scale;
  } else {
    width = clamp(width, Math.min(minimum, room.width), room.width);
    height = clamp(height, Math.min(minimum, room.height), room.height);
  }
  return { x: isWest ? right - width : box.x, y: isNorth ? bottom - height : box.y, width, height };
}

/** The box between two points, cut off at the edges of the page. */
export function boxAround(from: Point, to: Point, page: Size): Box {
  const [left, right] = [from.x, to.x].map((x) => clamp(x, 0, page.width)).sort((a, b) => a - b);
  const [top, bottom] = [from.y, to.y].map((y) => clamp(y, 0, page.height)).sort((a, b) => a - b);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Shrinks a box in proportion if it is larger than the page, and moves it onto the page. */
export function fitBox(box: Box, page: Size): Box {
  const scale = Math.min(1, page.width / box.width, page.height / box.height);
  return moveBox({ ...box, width: box.width * scale, height: box.height * scale }, 0, 0, page);
}

export function centeredBox(center: Point, size: Size, page: Size): Box {
  const scale = Math.min(1, page.width / size.width, page.height / size.height);
  const [width, height] = [size.width * scale, size.height * scale];
  return moveBox({ x: center.x - width / 2, y: center.y - height / 2, width, height }, 0, 0, page);
}

const GAP = 8;

/** The middle of the page, or the first place below it that covers none of `taken`. */
export function findFreePlace(size: Size, page: Size, taken: readonly Box[]): Box {
  const middle = centeredBox({ x: page.width / 2, y: page.height / 2 }, size, page);
  const covers = (box: Box) => (other: Box) =>
    box.x < other.x + other.width && other.x < box.x + box.width && box.y < other.y + other.height && other.y < box.y + box.height;
  let box = middle;
  for (let other = taken.find(covers(box)); other; other = taken.find(covers(box))) {
    box = { ...box, y: other.y + other.height + GAP };
    // The lower half is full. Beside the last one it can at least be seen and moved.
    if (box.y + box.height > page.height) return moveBox(middle, GAP * (taken.length % 10), GAP * (taken.length % 10), page);
  }
  return box;
}
