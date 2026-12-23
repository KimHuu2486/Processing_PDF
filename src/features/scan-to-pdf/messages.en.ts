import type vi from "./messages.vi";

const messages = {
  "scan-to-pdf.title": "Scan images to PDF",
  "scan-to-pdf.description": "Capture several pages with the rear camera, or choose existing images, and combine them into a PDF.",
  "scan-to-pdf.notice": "This tool only creates a PDF of images; it does not recognize text (OCR). The camera needs HTTPS and your permission.",
  "scan-to-pdf.camera": "Document camera",
  "scan-to-pdf.camera-hint": "Uses the rear camera on phones when possible.",
  "scan-to-pdf.camera-open": "Open camera",
  "scan-to-pdf.camera-opening": "Opening camera…",
  "scan-to-pdf.camera-close": "Turn off camera",
  "scan-to-pdf.camera-live": "Live camera image",
  "scan-to-pdf.capture": "Capture page",
  "scan-to-pdf.capture-replacement": "Capture replacement",
  "scan-to-pdf.capturing": "Saving image…",
  "scan-to-pdf.retake-cancel": "Cancel retake",
  "scan-to-pdf.camera-error": "Camera unavailable",
  "scan-to-pdf.error.denied": "Camera permission was denied. You can still choose images from your device.",
  "scan-to-pdf.error.not-found": "No camera was found. You can still choose images from your device.",
  "scan-to-pdf.error.camera": "The camera could not be opened. Check its permission or choose images from your device.",
  "scan-to-pdf.error.playback": "The camera opened but its image cannot be shown. Try again or choose images from your device.",
  "scan-to-pdf.error.unsupported": "This browser does not support the camera. Choose images from your device.",
  "scan-to-pdf.error.not-ready": "The camera is not ready. Wait a moment and try again.",
  "scan-to-pdf.error.capture": "The image could not be captured.",
  "scan-to-pdf.drop-title": "Or choose images from your device",
  "scan-to-pdf.drop-description": "Use this when there is no camera, permission was denied, or you already took the photos.",
  "scan-to-pdf.pages": "Scanned pages",
  "scan-to-pdf.sortable": "Sortable scanned pages",
  "scan-to-pdf.submit": "Create scanned PDF",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
