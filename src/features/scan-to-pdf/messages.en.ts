import type vi from "./messages.vi";

const messages = {
  "scan-to-pdf.camera": "Camera",
  "scan-to-pdf.camera-open": "Open camera",
  "scan-to-pdf.camera-opening": "Opening camera…",
  "scan-to-pdf.camera-close": "Turn off camera",
  "scan-to-pdf.camera-live": "Live camera image",
  "scan-to-pdf.capture": "Capture page",
  "scan-to-pdf.capture-replacement": "Capture replacement",
  "scan-to-pdf.capturing": "Saving image…",
  "scan-to-pdf.retake-cancel": "Cancel retake",
  "scan-to-pdf.error.denied": "Camera permission was denied. You can still choose images from your device.",
  "scan-to-pdf.error.not-found": "No camera was found. You can still choose images from your device.",
  "scan-to-pdf.error.camera": "The camera could not be opened. Check its permission or choose images from your device.",
  "scan-to-pdf.error.playback": "The camera opened but its image cannot be shown. Try again or choose images from your device.",
  "scan-to-pdf.error.unsupported": "This browser does not support the camera. Choose images from your device.",
  "scan-to-pdf.error.not-ready": "The camera is not ready. Wait a moment and try again.",
  "scan-to-pdf.error.capture": "The image could not be captured.",
  "scan-to-pdf.submit": "Create PDF",
  "scan-to-pdf.done": "PDF created from {count, plural, one {# image} other {# images}}",
  "scan-to-pdf.help": "The result contains only pictures, so its text cannot be searched or copied.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
