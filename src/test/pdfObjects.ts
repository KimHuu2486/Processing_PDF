import type { PDFObject } from "@cantoo/pdf-lib";

type Literal = LiteralObject | Literal[] | PDFObject | string | number | boolean | null | undefined;

/** What `context.obj` accepts for a dictionary; pdf-lib does not export it. */
export interface LiteralObject {
  [name: string]: Literal;
}
