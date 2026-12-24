/** Writes the parts of a PowerPoint file (ECMA-376) whose slides show one picture each. */
import { strToU8, zipSync } from "fflate";

export interface Slide {
  readonly image: Uint8Array;
  readonly extension: "png" | "jpg";
  readonly description: string;
  /** Size in points as displayed. */
  readonly width: number;
  readonly height: number;
}

const EMU_PER_POINT = 12_700;
/** ST_SlideSizeCoordinate: 1 to 56 inches. */
const MIN_SIDE = 914_400;
const MAX_SIDE = 51_206_400;

const DECLARATION = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
const MAIN = "http://schemas.openxmlformats.org/drawingml/2006/main";
const RELATIONSHIPS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PRESENTATION = "http://schemas.openxmlformats.org/presentationml/2006/main";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const NAMESPACES = `xmlns:a="${MAIN}" xmlns:r="${RELATIONSHIPS}" xmlns:p="${PRESENTATION}"`;
const TYPE = "application/vnd.openxmlformats-officedocument";

function escapeXml(text: string): string {
  const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  return [...text]
    .filter((character) => character >= " ")
    .join("")
    .replace(/[&<>"]/g, (character) => entities[character]);
}

/** Relationship ids are rId1, rId2, … in the given order. */
function relationships(items: readonly (readonly [type: string, target: string])[]): string {
  const entries = items.map(([type, target], index) => {
    const uri = type.startsWith("metadata/") ? `${PACKAGE}/relationships/${type}` : `${RELATIONSHIPS}/${type}`;
    return `<Relationship Id="rId${index + 1}" Type="${uri}" Target="${target}"/>`;
  });
  return `<Relationships xmlns="${PACKAGE}/relationships">${entries.join("")}</Relationships>`;
}

const EMPTY_GROUP =
  `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
  `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`;

const COLORS: readonly (readonly [name: string, value: string])[] = [
  ["dk1", "000000"], ["lt1", "FFFFFF"], ["dk2", "44546A"], ["lt2", "E7E6E6"],
  ["accent1", "4472C4"], ["accent2", "ED7D31"], ["accent3", "A5A5A5"], ["accent4", "FFC000"],
  ["accent5", "5B9BD5"], ["accent6", "70AD47"], ["hlink", "0563C1"], ["folHlink", "954F72"],
];

function theme(): string {
  const colors = COLORS.map(([name, value]) => `<a:${name}><a:srgbClr val="${value}"/></a:${name}>`).join("");
  const font = `<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>`;
  const fill = `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>`;
  const three = (item: string) => item.repeat(3);
  return (
    `<a:theme xmlns:a="${MAIN}" name="Office"><a:themeElements>` +
    `<a:clrScheme name="Office">${colors}</a:clrScheme>` +
    `<a:fontScheme name="Office"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme>` +
    `<a:fmtScheme name="Office"><a:fillStyleLst>${three(fill)}</a:fillStyleLst>` +
    `<a:lnStyleLst>${three(`<a:ln w="6350">${fill}</a:ln>`)}</a:lnStyleLst>` +
    `<a:effectStyleLst>${three(`<a:effectStyle><a:effectLst/></a:effectStyle>`)}</a:effectStyleLst>` +
    `<a:bgFillStyleLst>${three(fill)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`
  );
}

function slideXml({ description, width, height }: Slide, number: number, size: { cx: number; cy: number }): string {
  const scale = Math.min(size.cx / width, size.cy / height);
  const [cx, cy] = [Math.round(width * scale), Math.round(height * scale)];
  const [x, y] = [Math.round((size.cx - cx) / 2), Math.round((size.cy - cy) / 2)];
  return (
    `<p:sld ${NAMESPACES}><p:cSld><p:spTree>${EMPTY_GROUP}<p:pic>` +
    `<p:nvPicPr><p:cNvPr id="2" name="Page ${number}" descr="${escapeXml(description)}"/>` +
    `<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
    `<p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
    `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
    `</p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
  );
}

/** PowerPoint has one slide size per file: that of the first slide, within its limits. */
export function slideSize({ width, height }: Pick<Slide, "width" | "height">): { cx: number; cy: number } {
  const [w, h] = [width * EMU_PER_POINT, height * EMU_PER_POINT];
  const enlarge = Math.max(1, MIN_SIDE / Math.min(w, h));
  const factor = Math.min(enlarge, MAX_SIDE / Math.max(w, h));
  const clamp = (value: number) => Math.round(Math.min(MAX_SIDE, Math.max(MIN_SIDE, value * factor)));
  return { cx: clamp(w), cy: clamp(h) };
}

export function writePresentation(title: string, slides: readonly Slide[]): Uint8Array<ArrayBuffer> {
  const size = slideSize(slides[0]);
  const numbers = slides.map((_, index) => index + 1);
  const override = (path: string, type: string) => `<Override PartName="/${path}" ContentType="${type}"/>`;
  const parts: [path: string, xml: string][] = [
    ["[Content_Types].xml",
      `<Types xmlns="${PACKAGE}/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>` +
      override("ppt/presentation.xml", `${TYPE}.presentationml.presentation.main+xml`) +
      override("ppt/slideMasters/slideMaster1.xml", `${TYPE}.presentationml.slideMaster+xml`) +
      override("ppt/slideLayouts/slideLayout1.xml", `${TYPE}.presentationml.slideLayout+xml`) +
      override("ppt/theme/theme1.xml", `${TYPE}.theme+xml`) +
      numbers.map((number) => override(`ppt/slides/slide${number}.xml`, `${TYPE}.presentationml.slide+xml`)).join("") +
      override("docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml") +
      `</Types>`],
    ["_rels/.rels", relationships([
      ["officeDocument", "ppt/presentation.xml"],
      ["metadata/core-properties", "docProps/core.xml"],
    ])],
    ["docProps/core.xml",
      `<cp:coreProperties xmlns:cp="${PACKAGE}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">` +
      `<dc:title>${escapeXml(title)}</dc:title></cp:coreProperties>`],
    ["ppt/presentation.xml",
      `<p:presentation ${NAMESPACES}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${numbers.map((number) => `<p:sldId id="${255 + number}" r:id="rId${number + 2}"/>`).join("")}</p:sldIdLst>` +
      `<p:sldSz cx="${size.cx}" cy="${size.cy}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
    ["ppt/_rels/presentation.xml.rels", relationships([
      ["slideMaster", "slideMasters/slideMaster1.xml"],
      ["theme", "theme/theme1.xml"],
      ...numbers.map((number) => ["slide", `slides/slide${number}.xml`] as const),
    ])],
    ["ppt/theme/theme1.xml", theme()],
    ["ppt/slideMasters/slideMaster1.xml",
      `<p:sldMaster ${NAMESPACES}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>` +
      `<p:spTree>${EMPTY_GROUP}</p:spTree></p:cSld>` +
      `<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>` +
      `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>` +
      `<p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`],
    ["ppt/slideMasters/_rels/slideMaster1.xml.rels", relationships([
      ["slideLayout", "../slideLayouts/slideLayout1.xml"],
      ["theme", "../theme/theme1.xml"],
    ])],
    ["ppt/slideLayouts/slideLayout1.xml",
      `<p:sldLayout ${NAMESPACES} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${EMPTY_GROUP}</p:spTree></p:cSld>` +
      `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
    ["ppt/slideLayouts/_rels/slideLayout1.xml.rels", relationships([["slideMaster", "../slideMasters/slideMaster1.xml"]])],
    ...slides.flatMap((slide, index): [string, string][] => [
      [`ppt/slides/slide${index + 1}.xml`, slideXml(slide, index + 1, size)],
      [`ppt/slides/_rels/slide${index + 1}.xml.rels`, relationships([
        ["slideLayout", "../slideLayouts/slideLayout1.xml"],
        ["image", `../media/image${index + 1}.${slide.extension}`],
      ])],
    ]),
  ];
  return zipSync({
    ...Object.fromEntries(parts.map(([path, xml]) => [path, strToU8(DECLARATION + xml)])),
    // Images are compressed already.
    ...Object.fromEntries(slides.map(({ image, extension }, index) =>
      [`ppt/media/image${index + 1}.${extension}`, [image, { level: 0 as const }]])),
  });
}
