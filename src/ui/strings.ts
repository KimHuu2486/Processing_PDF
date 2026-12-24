/**
 * Every piece of text that the components produce on their own. Text that depends on the tool
 * (names, button labels, results) is passed as props instead.
 */
export interface UiStrings {
  /** BCP 47 tag used for Intl formatting. */
  locale: string;

  productName: string;
  byline: string;

  close: string;
  cancel: string;
  done: string;
  undo: string;
  redo: string;
  back: string;
  menu: string;
  more: string;
  options: string;
  moreOptions: string;
  skipToContent: string;
  pin: string;
  unpin: string;

  selectPlaceholder: string;
  increase(label: string): string;
  decrease(label: string): string;
  numberInvalid: string;
  numberRange(min: string, max: string): string;

  rangeCount(count: number): string;
  rangeEmpty: string;
  rangeSyntax: string;
  rangeOutside(page: number, pageCount: number): string;

  search: string;
  searchPlaceholder: string;
  clearSearch: string;
  searchResults(count: number): string;
  noSearchResults(query: string): string;
  categories: string;
  pinnedTools: string;
  recentTools: string;

  chooseFile: string;
  chooseFiles: string;
  addFiles: string;
  orPaste: string;
  dropHere: string;

  files: {
    label: string;
    handle(name: string): string;
    moveUp(name: string): string;
    moveDown(name: string): string;
    remove: string;
    removeFile(name: string): string;
    more(name: string): string;
    instructions: string;
    lifted(name: string, position: number, count: number): string;
    moved(name: string, position: number, count: number): string;
    dropped(name: string, position: number, count: number): string;
    dragCancelled(name: string): string;
  };

  pages: {
    label: string;
    instructions: string;
    /** For grids whose pages cannot be moved. */
    selectInstructions: string;
    page(position: number, count: number, original?: number): string;
    original(page: number): string;
    selected(count: number): string;
    moved(count: number, position: number): string;
    dragging(count: number): string;
    selectAll: string;
    selectPages: string;
    clear(count: number): string;
    actions: string;
  };

  move: {
    title: string;
    after: string;
    start: string;
    end: string;
    confirm: string;
  };

  editor: {
    tools: string;
    pages: string;
    properties: string;
    pageOf(page: number, count: number): string;
    previousPage: string;
    nextPage: string;
    zoom: string;
    zoomIn: string;
    zoomOut: string;
  };
}
