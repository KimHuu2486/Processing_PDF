"""Error codes shared by the API and the child processes.

Messages are English and generic. Clients translate the code.
"""

from typing import Any, Literal, get_args

ErrorCode = Literal[
    "invalid-options",
    "invalid-page-range",
    "invalid-request",
    "invalid-token",
    "job-not-found",
    "tool-not-found",
    "not-found",
    "method-not-allowed",
    "upload-timeout",
    "not-ready",
    "cancelled",
    "file-too-large",
    "too-many-pages",
    "archive-too-large",
    "unsupported-type",
    "type-mismatch",
    "corrupt-file",
    "encrypted-pdf",
    "wrong-password",
    "active-content-blocked",
    "no-tables-found",
    "no-text-found",
    "validation-failed",
    "conversion-failed",
    "rate-limited",
    "queue-full",
    "daily-limit",
    "internal-error",
    "server-restarting",
    "memory-limit",
    "tool-unavailable",
    "job-timeout",
]

_CODES: dict[ErrorCode, tuple[int, str]] = {
    "invalid-options": (400, "The options are not valid for this tool."),
    "invalid-page-range": (400, "The page range is not valid."),
    "invalid-request": (400, "The upload is not a valid multipart request."),
    "invalid-token": (401, "The job token is missing or wrong."),
    "job-not-found": (404, "The job does not exist or has expired."),
    "tool-not-found": (404, "The tool does not exist."),
    "not-found": (404, "The address does not exist."),
    "method-not-allowed": (405, "The method is not allowed for this address."),
    "upload-timeout": (408, "The upload took too long."),
    "not-ready": (409, "The job has not finished."),
    "cancelled": (409, "The job was cancelled."),
    "file-too-large": (413, "The file is too large."),
    "too-many-pages": (413, "The document has too many pages."),
    "archive-too-large": (413, "The file is too large when unpacked."),
    "unsupported-type": (415, "This tool does not accept this type of file."),
    "type-mismatch": (415, "The content does not match the type of the file."),
    "corrupt-file": (422, "The file is damaged and cannot be read."),
    "encrypted-pdf": (422, "The PDF needs a password."),
    "wrong-password": (422, "The password is wrong."),
    "active-content-blocked": (422, "The file contains active content, which is not accepted."),
    "no-tables-found": (422, "No tables were found."),
    "no-text-found": (422, "The file contains no text, only pictures of it."),
    "validation-failed": (422, "The result did not pass validation."),
    "conversion-failed": (422, "The file could not be processed."),
    "rate-limited": (429, "Too many requests."),
    "queue-full": (429, "The server is busy."),
    "daily-limit": (429, "The server has reached its daily transfer limit."),
    "internal-error": (500, "The server failed to handle the request."),
    "server-restarting": (503, "The server is restarting."),
    "memory-limit": (503, "The file needs more memory than is available."),
    "tool-unavailable": (503, "The tool is not available on this server."),
    "job-timeout": (504, "Processing took too long and was stopped."),
}
_RETRYABLE: frozenset[ErrorCode] = frozenset(
    {
        "upload-timeout",
        "not-ready",
        "rate-limited",
        "queue-full",
        "daily-limit",
        "internal-error",
        "server-restarting",
    }
)

ERROR_CODES: frozenset[str] = frozenset(get_args(ErrorCode))
ERROR_STATUS: dict[ErrorCode, int] = {code: status for code, (status, _) in _CODES.items()}


class ToolError(Exception):
    """A failure that a child process reports to the API by code."""

    def __init__(self, code: ErrorCode, details: dict[str, Any] | None = None) -> None:
        super().__init__(code)
        self.code: ErrorCode = code
        self.details = details


class ApiError(Exception):
    """A failure with an HTTP representation."""

    def __init__(
        self,
        code: ErrorCode,
        *,
        details: dict[str, Any] | None = None,
        retry_after: int | None = None,
    ) -> None:
        super().__init__(code)
        self.code: ErrorCode = code
        self.status, self.message = _CODES[code]
        self.details = details
        self.retry_after = retry_after

    def payload(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "code": self.code,
            "message": self.message,
            "retryable": self.code in _RETRYABLE,
        }
        if self.details:
            payload["details"] = self.details
        return payload

    def body(self) -> dict[str, Any]:
        return {"error": self.payload()}

    def headers(self) -> dict[str, str]:
        headers = {}
        if self.retry_after is not None:
            headers["Retry-After"] = str(self.retry_after)
        if self.status == 401:
            headers["WWW-Authenticate"] = "Bearer"
        return headers
