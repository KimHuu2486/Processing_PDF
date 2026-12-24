import { describe, expect, it } from "vitest";

import { type DataValue, FORM_DATA_LIMITS, type FormDataFormat, parseFormData, writeFormData } from "./formData";

const parse = (text: string) => Object.fromEntries(parseFormData(new TextEncoder().encode(text)));
const xfdf = (body: string, before = "") => `${before}<xfdf xmlns="http://ns.adobe.com/xfdf/"><fields>${body}</fields></xfdf>`;

describe("form data", () => {
  const data = new Map<string, DataValue>([
    ["ho so.ten", 'Nguyễn "Ánh" <An> & Bình; x, y'],
    ["ghi chu", "dòng 1\r\ndòng 2\n\tba"],
    ["congthuc", "=HYPERLINK(1)"],
    ["nhay", "'=1"],
    ["so", "-12.5"],
    ["trong", ""],
    ["__proto__", "x"],
  ]);

  it.each<FormDataFormat>(["json", "xfdf", "csv"])("keeps text through %s", (format) => {
    expect([...parseFormData(new TextEncoder().encode(writeFormData(data, format)))]).toEqual([...data]);
  });

  it("keeps types in JSON and writes boxes and lists for other apps", () => {
    const values = new Map<string, DataValue>([["a", true], ["b", false], ["c", null], ["d", ["x", "y"]]]);
    expect([...parseFormData(new TextEncoder().encode(writeFormData(values, "json")))]).toEqual([...values]);
    expect(parse(writeFormData(values, "xfdf"))).toEqual({ a: "true", b: "Off", c: "Off", d: ["x", "y"] });
    expect(parse(writeFormData(values, "csv"))).toEqual({ a: "true", b: "false", c: "", d: "x\ny" });
  });

  it("does not write cells that spreadsheets run", () => {
    const text = writeFormData(new Map([["=a", "@SUM(1)"], ["-1+1", "+84 90"], ["so", "-5"]]), "csv");
    expect(text).toBe("\uFEFFname,value\r\n'=a,'@SUM(1)\r\n'-1+1,'+84 90\r\nso,-5\r\n");
  });

  it("reads what other apps write", () => {
    expect(parse("Name;Value\r\na;1\r\n\r\nb;\"x;y\"\r\n")).toEqual({ a: "1", b: "x;y" });
    expect(parse('{"a": 5, "b": "x"}')).toEqual({ a: "5", b: "x" });
    expect(parse(xfdf('<field name="a"><field name=\'b\'><value>1<!-- x -->2</value></field></field><field name="c"/><field name="d"><value/></field>', '<?xml version="1.0"?>\n')))
      .toEqual({ "a.b": "12", d: "" });
    expect(parse(xfdf('<field name="a"><value><![CDATA[<b>&]]></value><value-richtext><body>x</body></value-richtext></field>'))).toEqual({ a: "<b>&" });
    const utf16 = new Uint8Array(new Uint16Array([..."\uFEFFname,value\nạ,ế"].map((character) => character.charCodeAt(0))).buffer);
    expect([...parseFormData(utf16)]).toEqual([["ạ", "ế"]]);
  });

  it.each([
    ["a document type", xfdf("", '<!DOCTYPE xfdf [<!ENTITY x SYSTEM "file:///etc/passwd">]>')],
    ["an unknown entity", xfdf('<field name="a"><value>&x;</value></field>')],
    ["wrong nesting", '<xfdf><fields></xfdf></fields>'],
    ["an open element", "<xfdf><fields>"],
    ["another root", "<html></html>"],
    ["two roots", "<xfdf/><xfdf/>"],
    ["text around", "<xfdf/>x"],
    ["a field without a name", xfdf("<field><value>1</value></field>")],
    ["broken JSON", '{"secret": '],
    ["nested JSON", '{"a": {"b": 1}}'],
    ["a CSV without its header", "a,1\nb,2"],
    ["open quotes", 'name,value\na,"1'],
    ["more columns", "name,value\na,1,2"],
    ["nothing", ""],
  ])("refuses %s without quoting the file", (_label, text) => {
    expect(() => parse(text)).toThrow(expect.objectContaining({ reason: "format", message: expect.not.stringContaining("secret") as string }));
  });

  it("limits size, depth and count", () => {
    const tooLarge = expect.objectContaining({ reason: "too-large" }) as Error;
    expect(() => parseFormData(new Uint8Array(FORM_DATA_LIMITS.bytes + 1))).toThrow(tooLarge);
    expect(() => parse(xfdf('<field name="a">'.repeat(100_000)))).toThrow(tooLarge);
    expect(() => parse(`name,value\n${"a,1\n".repeat(FORM_DATA_LIMITS.fields + 5)}`)).toThrow(tooLarge);
    expect(() => parseFormData(new Uint8Array([0x61, 0xff]))).toThrow(expect.objectContaining({ reason: "format" }) as Error);
  });

  it("stays fast on hostile input", () => {
    const start = performance.now();
    for (const text of [`<xfdf ${"a ".repeat(200_000)}`, `<xfdf${' a="1"'.repeat(100_000)}`, xfdf("&".repeat(200_000)), `name,value\n${'"'.repeat(500_001)}`]) {
      expect(() => parse(text)).toThrow();
    }
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
