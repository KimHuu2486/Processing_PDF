import type vi from "./messages.vi";

const messages = {
  "repair.submit": "Repair PDF",
  "repair.done": "File repaired",
  "repair.limit-partial": "Parts that are damaged beyond reading cannot be recovered. Check every page of the result.",
  "repair.limit-undetected": "Damage inside pictures or fonts may go unnoticed.",
  "repair.no-damage": "No damage found in this file",
  "repair.lost-pages": "{count, plural, one {# page is} other {# pages are}} listed in the file but no longer in it, and could not be recovered.",
  "repair.empty-pages": "Page {pages}: no content. It may have been lost.",
  "repair.damaged-pages": "Page {pages}: only part of the content could be recovered.",
  "repair.damaged-parts": "{count, plural, one {# part} other {# parts}} of the file, such as pictures or fonts, could only be recovered in part.",
  "repair.order-rebuilt": "The list of pages was damaged and had to be rebuilt. Pages may be in another order, bookmarks and forms are lost, and pages deleted earlier may be back.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
