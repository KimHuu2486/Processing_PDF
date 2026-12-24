import type vi from "./messages.vi";

const messages = {
  "compare.submit": "Compare",
  "compare.done": "{count, plural, one {# page is different} other {# pages are different}}",
  "compare.done-same": "The two files are the same",
  "compare.finished": "Comparison finished",
  "compare.note": "The downloaded images show the differences in red.",
  "compare.before": "Old version",
  "compare.after": "New version",
  "compare.file": "{role}, {pages, plural, one {# page} other {# pages}}, {size}",
  "compare.order-help": "The first file is the old version, the second is the new one.",
  "compare.need-two": "Add one more file to compare.",
  "compare.too-many": "This tool compares two files. The other files were not added.",
  "compare.pages-help":
    "Page 1 is compared with page 1, page 2 with page 2. If one version has an extra page in the middle, the pages after it count as different.",
  "compare.sensitivity": "Differences in appearance",
  "compare.sensitivity.normal": "Standard",
  "compare.sensitivity.low": "Ignore small ones",
  "compare.changes": "Pages that differ",
  "compare.page": "Page {page}",
  "compare.pane": "{role}, page {page}",
  "compare.kind.added": "only in the new version",
  "compare.kind.removed": "only in the old version",
  "compare.kind.text": "text changed",
  "compare.kind.look": "appearance changed",
  "compare.kind.size": "page size changed",
  "compare.same-pages": "{count, plural, one {The other page is} other {The other # pages are}} the same.",
  "compare.missing-page": "This version has no page {page}.",
  "compare.text": "Changes in the text",
  "compare.removed-text": "removed",
  "compare.added-text": "added",
  "compare.progress": "Comparing page {page} of {total}",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
