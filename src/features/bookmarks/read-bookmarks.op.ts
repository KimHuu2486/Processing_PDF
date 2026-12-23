import { readBookmarks } from "../../pdf/bookmarks";
import { loadPdf } from "../../pdf/document";
import { jsonOutput } from "../../pdf/jsonOutput";
import { defineOperation } from "../../platform/operation";
import { type BookmarkList, readBookmarksOperation } from "./operation";

export default defineOperation(readBookmarksOperation, async ({ file }) => {
  const document = await loadPdf(file);
  const list: BookmarkList = { pageCount: document.getPageCount(), bookmarks: readBookmarks(document) };
  return jsonOutput(file.name, "_bookmarks", list);
});
