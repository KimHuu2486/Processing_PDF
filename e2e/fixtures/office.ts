// Smallest Office files that LibreOffice opens, written part by part.
import { strToU8, zipSync } from "fflate";

const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const TYPES = "application/vnd.openxmlformats-officedocument.";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function pack(parts: Record<string, string>, types: Record<string, string>): Buffer {
  const overrides = Object.entries(types)
    .map(([part, type]) => `<Override PartName="/${part}" ContentType="${TYPES}${type}+xml"/>`)
    .join("");
  const all = {
    "[Content_Types].xml": `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides}</Types>`,
    ...parts,
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(all).map(([name, text]) => [name, strToU8(text)]))));
}

type Relationship = [id: string, type: string, target: string, mode?: "External"];
const relationships = (...entries: Relationship[]) =>
  `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries
    .map(([id, type, target, mode]) => `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"${mode ? ` TargetMode="${mode}"` : ""}/>`)
    .join("")}</Relationships>`;

/** A document with one paragraph per text. `linkedPicture` adds a picture that lives on another server. */
export function docx(paragraphs: string[], { linkedPicture = false } = {}): Buffer {
  const picture = `<w:p><w:r><w:pict><v:shape style="width:60pt;height:40pt"><v:imagedata r:id="rId9"/></v:shape></w:pict></w:r></w:p>`;
  const body = paragraphs.map((text) => `<w:p><w:r><w:t>${escape(text)}</w:t></w:r></w:p>`).join("");
  return pack(
    {
      "_rels/.rels": relationships(["rId1", "officeDocument", "word/document.xml"]),
      "word/document.xml": `${HEAD}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${OFFICE}" xmlns:v="urn:schemas-microsoft-com:vml"><w:body>${body}${linkedPicture ? picture : ""}<w:sectPr/></w:body></w:document>`,
      ...(linkedPicture && {
        "word/_rels/document.xml.rels": relationships(["rId9", "image", "https://pictures.example/a.png", "External"]),
      }),
    },
    { "word/document.xml": "wordprocessingml.document.main" },
  );
}

/** A workbook with one sheet of texts and numbers. */
export function xlsx(rows: (string | number)[][]): Buffer {
  const column = (index: number): string =>
    index < 26 ? String.fromCharCode(65 + index) : column(Math.floor(index / 26) - 1) + column(index % 26);
  const cell = (value: string | number, row: number, index: number) =>
    typeof value === "number"
      ? `<c r="${column(index)}${row + 1}"><v>${value}</v></c>`
      : `<c r="${column(index)}${row + 1}" t="inlineStr"><is><t>${escape(value)}</t></is></c>`;
  const data = rows.map((row, index) => `<row r="${index + 1}">${row.map((value, at) => cell(value, index, at)).join("")}</row>`);
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  return pack(
    {
      "_rels/.rels": relationships(["rId1", "officeDocument", "xl/workbook.xml"]),
      "xl/workbook.xml": `${HEAD}<workbook xmlns="${main}" xmlns:r="${OFFICE}"><sheets><sheet name="Trang 1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      "xl/_rels/workbook.xml.rels": relationships(["rId1", "worksheet", "worksheets/sheet1.xml"]),
      "xl/worksheets/sheet1.xml": `${HEAD}<worksheet xmlns="${main}"><sheetData>${data.join("")}</sheetData></worksheet>`,
    },
    { "xl/workbook.xml": "spreadsheetml.sheet.main", "xl/worksheets/sheet1.xml": "spreadsheetml.worksheet" },
  );
}

/** A presentation with one text box per slide. */
export function pptx(slides: string[]): Buffer {
  const names = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${OFFICE}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
  const tree = (shapes: string) =>
    `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld>`;
  const box = (text: string) =>
    `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Text"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="7315200" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="vi-VN" sz="2800"/><a:t>${escape(text)}</a:t></a:r></a:p></p:txBody></p:sp>`;
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const line = `<a:ln w="6350">${fill}</a:ln>`;
  const effect = "<a:effectStyle><a:effectLst/></a:effectStyle>";
  const colors = ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"]
    .map((name) => `<a:${name}><a:srgbClr val="${name.startsWith("lt") ? "FFFFFF" : "222222"}"/></a:${name}>`)
    .join("");
  const font = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
  const slide = (index: number) => `ppt/slides/slide${index + 1}.xml`;
  return pack(
    {
      "_rels/.rels": relationships(["rId1", "officeDocument", "ppt/presentation.xml"]),
      "ppt/presentation.xml": `${HEAD}<p:presentation ${names}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdM"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, index) => `<p:sldId id="${256 + index}" r:id="rId${index}"/>`).join("")}</p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
      "ppt/_rels/presentation.xml.rels": relationships(
        ["rIdM", "slideMaster", "slideMasters/slideMaster1.xml"],
        ...slides.map((_, index): Relationship => [`rId${index}`, "slide", `slides/slide${index + 1}.xml`]),
      ),
      "ppt/slideMasters/slideMaster1.xml": `${HEAD}<p:sldMaster ${names}>${tree("")}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
      "ppt/slideMasters/_rels/slideMaster1.xml.rels": relationships(["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "theme", "../theme/theme1.xml"]),
      "ppt/slideLayouts/slideLayout1.xml": `${HEAD}<p:sldLayout ${names}>${tree("")}</p:sldLayout>`,
      "ppt/slideLayouts/_rels/slideLayout1.xml.rels": relationships(["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]),
      "ppt/theme/theme1.xml": `${HEAD}<a:theme ${names} name="T"><a:themeElements><a:clrScheme name="T">${colors}</a:clrScheme><a:fontScheme name="T"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="T"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${effect.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`,
      ...Object.fromEntries(
        slides.flatMap((text, index) => [
          [slide(index), `${HEAD}<p:sld ${names}>${tree(box(text))}</p:sld>`],
          [`ppt/slides/_rels/slide${index + 1}.xml.rels`, relationships(["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"])],
        ]),
      ),
    },
    {
      "ppt/presentation.xml": "presentationml.presentation.main",
      "ppt/slideMasters/slideMaster1.xml": "presentationml.slideMaster",
      "ppt/slideLayouts/slideLayout1.xml": "presentationml.slideLayout",
      "ppt/theme/theme1.xml": "theme",
      ...Object.fromEntries(slides.map((_, index) => [slide(index), "presentationml.slide"])),
    },
  );
}
