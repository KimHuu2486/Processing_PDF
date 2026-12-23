import { readBookmarks, someBookmark, writeBookmarks } from "../../pdf/bookmarks";
import { loadPdf, savePdf } from "../../pdf/document";
import { validatePageIndices } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { message, writeBookmarksOperation } from "./operation";

export default defineOperation(writeBookmarksOperation, async ({ file, bookmarks, outputName }, context) => {
  const document = await loadPdf(file);
  const pages: number[] = [];
  someBookmark(bookmarks, ({ pageIndex }) => {
    if (pageIndex !== null) pages.push(pageIndex);
    return false;
  });
  validatePageIndices(pages, document.getPageCount());
  // Commands cannot be edited here, so replacing the list always drops them.
  const hadActions = someBookmark(readBookmarks(document), ({ unsupported }) => unsupported === true);
  writeBookmarks(document, bookmarks);
  const output = await savePdf(document, outputName, context);
  return { ...output, warnings: hadActions ? [message("bookmarks.warning.actions-removed")] : [] };
});
