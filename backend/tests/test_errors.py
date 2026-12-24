from app.errors import ERROR_STATUS, ApiError


def test_envelope_has_code_message_and_retryable() -> None:
    error = ApiError("queue-full", retry_after=30)
    assert error.status == 429
    assert error.body() == {
        "error": {"code": "queue-full", "message": error.message, "retryable": True}
    }
    assert error.headers() == {"Retry-After": "30"}


def test_details_are_included_when_present() -> None:
    body = ApiError("too-many-pages", details={"pages": 101, "maxPages": 100}).body()
    assert body["error"]["details"] == {"pages": 101, "maxPages": 100}
    assert body["error"]["retryable"] is False


def test_contract_codes_have_the_documented_status() -> None:
    documented = {
        400: ["invalid-options", "invalid-page-range"],
        401: ["invalid-token"],
        404: ["job-not-found"],
        413: ["file-too-large", "too-many-pages", "archive-too-large"],
        415: ["unsupported-type", "type-mismatch"],
        422: [
            "corrupt-file",
            "encrypted-pdf",
            "wrong-password",
            "active-content-blocked",
            "no-tables-found",
            "validation-failed",
            "conversion-failed",
        ],
        429: ["rate-limited", "queue-full"],
        503: ["server-restarting", "memory-limit"],
        504: ["job-timeout"],
    }
    for status, codes in documented.items():
        for code in codes:
            assert ERROR_STATUS[code] == status  # type: ignore[index]
