import type vi from "./messages.vi";

const messages = {
  "html-to-pdf.submit": "Open the print dialog",
  "html-to-pdf.again": "Open the print dialog again",
  "html-to-pdf.done": "The print dialog was opened",
  "html-to-pdf.done-note":
    "The browser saves the PDF in the folder you choose in that dialog. If you canceled it, open it again.",
  "html-to-pdf.types": "HTML files",
  "html-to-pdf.no-address": "Web addresses cannot be opened. Save the page as an HTML file first.",
  "html-to-pdf.how":
    "The PDF is saved through the browser's print dialog. There, choose “Save as PDF” as the printer and press Save. Paper size and margins are set there too.",
  "html-to-pdf.preview": "Preview of the HTML page",
  "html-to-pdf.partial": "Images, fonts and styles stored outside the file are left out.",
  "html-to-pdf.scripts": "Code in the page does not run, so content that it creates is missing.",
  "html-to-pdf.empty": "This file has nothing to print. Its content may be created by code or loaded from the web.",
  "html-to-pdf.no-print": "This browser cannot print. Try another browser.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
