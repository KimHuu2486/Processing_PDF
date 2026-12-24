import json
import re
import time
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest

from tests.conftest import Server, StartServer
from tests.samples import encrypted_pdf, make_bomb, make_docx, make_pdf


def code(response: httpx.Response) -> str:
    error = response.json()["error"]
    assert set(error) <= {"code", "message", "retryable", "details"}
    return str(error["code"])


def test_health(server: Server) -> None:
    response = server.http.get("/health")
    assert response.json() == {"status": "ok", "version": "0.1.0"}


def test_capabilities_come_from_the_registry(server: Server) -> None:
    body = server.http.get("/v1/capabilities").json()
    assert body["retentionSeconds"] == 600
    assert body["leaseSeconds"] == 90
    tool = next(item for item in body["tools"] if item["id"] == "probe-echo")
    assert tool["available"] is True
    assert tool["maxBytes"] == 20 * 1024 * 1024
    assert tool["maxPages"] == 100
    assert tool["timeoutSeconds"] == 60
    assert tool["accepts"] == [{"extension": ".pdf", "mediaType": "application/pdf"}]
    assert tool["acceptsPassword"] is True
    assert tool["options"]["properties"]["note"]["type"] == "string"


def test_a_job_from_upload_to_download(server: Server) -> None:
    data = make_pdf(2)
    job = server.submit("probe-echo", data, {"note": "hello"})
    assert job.created["status"] == "queued"
    assert re.fullmatch(r"[0-9a-f]{32}", job.id)
    assert len(job.token) >= 22
    assert job.id not in job.token
    body = job.wait()
    assert body["status"] == "succeeded"
    assert body["result"]["bytes"] == len(data)
    assert body["result"]["filename"] == "echo.pdf"
    assert body["result"]["pages"] == 2
    assert body["result"]["report"]["note"] == "hello"
    response = job.result()
    assert response.content == data
    assert response.headers["content-disposition"] == 'attachment; filename="echo.pdf"'
    assert response.headers["content-length"] == str(len(data))
    # Downloaded once, then gone.
    assert code(job.result()) == "job-not-found"
    assert server.http.get(job.url, headers=job.headers).status_code == 404
    assert server.job_dirs() == []


def test_result_is_refused_until_the_job_has_finished(server: Server) -> None:
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "sleep"})
    response = job.result()
    assert (response.status_code, code(response)) == (409, "not-ready")
    job.delete()


def test_failed_job_reports_its_error_and_deletes_the_files(server: Server) -> None:
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "error"})
    body = job.wait()
    assert body["status"] == "failed"
    assert body["error"]["code"] == "no-tables-found"
    assert body["error"]["details"] == {"pages": 3}
    assert server.job_dirs() == []
    response = job.result()
    assert (response.status_code, code(response)) == (422, "no-tables-found")


@pytest.mark.parametrize("authorization", [None, "Bearer", "Bearer wrong", "Basic abc", "Bearer é"])
def test_wrong_tokens_are_refused(server: Server, authorization: str | None) -> None:
    job = server.submit("probe-echo", make_pdf(1))
    headers = {} if authorization is None else {"Authorization": authorization.encode()}
    for method, url in [("GET", job.url), ("GET", job.url + "/result"), ("DELETE", job.url)]:
        response = server.http.request(method, url, headers=headers)  # type: ignore[arg-type]
        assert (response.status_code, code(response)) == (401, "invalid-token")
        assert response.headers["www-authenticate"] == "Bearer"
    job.wait()
    assert job.delete().status_code == 204


def test_unknown_jobs_tools_and_addresses(server: Server) -> None:
    headers = {"Authorization": "Bearer x"}
    assert code(server.http.get(f"/v1/jobs/{'0' * 32}", headers=headers)) == "job-not-found"
    assert code(server.http.get("/v1/jobs/..%2f..%2fetc", headers=headers)) in {
        "job-not-found",
        "not-found",
    }
    assert code(server.post("nothing", make_pdf(1))) == "tool-not-found"
    assert code(server.http.get("/nowhere")) == "not-found"
    assert code(server.http.put("/health")) == "method-not-allowed"


def test_delete_is_idempotent(server: Server) -> None:
    job = server.submit("probe-echo", make_pdf(1))
    job.wait()
    assert job.delete().status_code == 204
    assert job.delete().status_code == 204
    assert server.job_dirs() == []


@pytest.mark.parametrize(
    "options", ['{"note": 5}', '{"unknown": "secret-value"}', "[]", "{", '"x"', "x" * 20_000]
)
def test_invalid_options(server: Server, options: str) -> None:
    response = server.http.post(
        "/v1/jobs/probe-echo", files={"file": ("a.pdf", make_pdf(1))}, data={"options": options}
    )
    assert (response.status_code, code(response)) == (400, "invalid-options")
    assert "secret-value" not in response.text
    assert server.job_dirs() == []


def test_invalid_multipart_requests(server: Server) -> None:
    url = "/v1/jobs/probe-echo"
    pdf = make_pdf(1)
    two = [("file", ("a.pdf", pdf)), ("file", ("b.pdf", pdf))]
    responses = [
        server.http.post(url, content=pdf, headers={"Content-Type": "application/pdf"}),
        server.http.post(url, content=b"", headers={"Content-Type": "multipart/form-data"}),
        server.http.post(
            url, content=b"junk", headers={"Content-Type": "multipart/form-data; boundary=x"}
        ),
        server.http.post(url, files={"other": ("a.pdf", pdf)}),
        server.http.post(url, files={"options": (None, "{}")}),
        server.http.post(url, files=two),
        server.http.post(url, files={"file": ("a.pdf", pdf)}, data={"password": "x" * 2000}),
    ]
    assert [code(item) for item in responses] == ["invalid-request"] * len(responses)
    assert server.job_dirs() == []


def test_wrong_type(server: Server) -> None:
    png = b"\x89PNG\r\n\x1a\n" + b"\0" * 100
    renamed = server.post("probe-echo", png, name="photo.pdf")
    assert (renamed.status_code, code(renamed)) == (415, "type-mismatch")
    honest = server.post("probe-echo", make_docx(), name="report.docx")
    assert (honest.status_code, code(honest)) == (415, "unsupported-type")
    assert server.job_dirs() == []


def test_size_limit_counts_received_bytes(start_server: StartServer) -> None:
    server = start_server(MAX_UPLOAD_BYTES="50000")
    head = b'--x\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\n\r\n%PDF-1.7'

    def endless() -> object:
        yield head
        for _ in range(100):
            yield b"a" * 10_000

    # Chunked, so there is no Content-Length to trust.
    response = server.http.post(
        "/v1/jobs/probe-echo",
        content=endless(),  # type: ignore[arg-type]
        headers={"Content-Type": "multipart/form-data; boundary=x"},
    )
    assert (response.status_code, code(response)) == (413, "file-too-large")
    assert response.json()["error"]["details"] == {"maxBytes": 50000}
    assert server.job_dirs() == []


@pytest.mark.parametrize(
    "name",
    ["../../../../tmp/evil.pdf", "/etc/passwd.pdf", "..\\..\\x.pdf", "a\x00b.pdf", "%2e%2e%2f"],
)
def test_client_file_names_are_never_used(server: Server, name: str) -> None:
    job = server.submit("probe-echo", make_pdf(1), name=name)
    assert job.wait()["result"]["filename"] == "echo.pdf"
    assert 'filename="echo.pdf"' in job.result().headers["content-disposition"]


@pytest.mark.needs_seccomp
def test_zip_bomb(server: Server) -> None:
    bomb = make_bomb(300 * 1024 * 1024)
    assert len(bomb) < 400_000
    body = server.submit("probe-strict", bomb, name="a.docx").wait()
    assert body["error"]["code"] == "archive-too-large"
    assert server.http.get("/health").status_code == 200


def test_encrypted_input(server: Server) -> None:
    data = encrypted_pdf(user="open-sesame")
    assert server.submit("probe-echo", data).wait()["error"]["code"] == "encrypted-pdf"
    wrong = server.submit("probe-echo", data, password="nope").wait()
    assert wrong["error"]["code"] == "wrong-password"
    right = server.submit("probe-echo", data, password="open-sesame")
    assert right.wait()["status"] == "succeeded"
    right.delete()


def test_four_simultaneous_submissions(start_server: StartServer) -> None:
    server = start_server(TRUSTED_PROXY_HOPS="1")
    data = make_pdf(1)

    def submit(client: int) -> httpx.Response:
        headers = {"X-Forwarded-For": f"203.0.113.{client}"}
        return server.post("probe-misbehave", data, {"action": "sleep"}, headers=headers)

    with ThreadPoolExecutor(4) as pool:
        responses = list(pool.map(submit, range(4)))
    assert sorted(item.status_code for item in responses) == [202, 202, 202, 429]
    refused = next(item for item in responses if item.status_code == 429)
    assert code(refused) == "queue-full"
    assert int(refused.headers["retry-after"]) > 0
    accepted = [item.json() for item in responses if item.status_code == 202]

    def status(job: dict[str, str]) -> dict[str, object]:
        headers = {"Authorization": f"Bearer {job['token']}"}
        body: dict[str, object] = server.http.get(
            f"/v1/jobs/{job['jobId']}", headers=headers
        ).json()
        return body

    seen = sorted((status(job) for job in accepted), key=lambda item: str(item["position"]))
    assert [(item["status"], item["position"]) for item in seen] == [
        ("running", 0),
        ("queued", 1),
        ("queued", 2),
    ]
    # Only one tool process runs at a time, and the queue moves when a job leaves it.
    first = next(job for job in accepted if status(job)["status"] == "running")
    headers = {"Authorization": f"Bearer {first['token']}"}
    server.http.delete(f"/v1/jobs/{first['jobId']}", headers=headers)
    rest = [job for job in accepted if job is not first]
    assert sorted(str(status(job)["position"]) for job in rest) == ["0", "1"]
    assert server.post("probe-misbehave", data, {"action": "sleep"}).status_code == 202


def test_rate_limits(start_server: StartServer) -> None:
    server = start_server(JOBS_PER_WINDOW="2", POLLS_PER_MINUTE="5")
    for _ in range(2):
        server.submit("probe-echo", make_pdf(1)).wait("succeeded", "running", "queued")
    refused = server.post("probe-echo", make_pdf(1))
    assert (refused.status_code, code(refused)) == (429, "rate-limited")
    assert int(refused.headers["retry-after"]) > 60
    headers = {"Authorization": "Bearer x"}
    responses = [server.http.get(f"/v1/jobs/{'0' * 32}", headers=headers) for _ in range(6)]
    assert responses[-1].status_code == 429
    # Deleting data and health checks must always work.
    assert server.http.delete(f"/v1/jobs/{'0' * 32}").status_code == 204
    assert all(server.http.get("/health").status_code == 200 for _ in range(10))


def test_daily_outbound_limit(start_server: StartServer) -> None:
    data = make_pdf(1)
    server = start_server(DAILY_OUTBOUND_BYTES=str(len(data) * 2 - 1))
    first = server.submit("probe-echo", data)
    first.wait()
    second = server.submit("probe-echo", data)
    body = second.wait()
    assert body["error"]["code"] == "daily-limit"
    assert 0 < body["error"]["details"]["retryAfter"] <= 86400
    # A result that is deleted without a download gives its share back.
    first.delete()
    third = server.submit("probe-echo", data)
    assert third.wait()["status"] == "succeeded"
    assert third.result().content == data


def test_daily_share_of_one_address(start_server: StartServer) -> None:
    data = make_pdf(1)
    server = start_server(CLIENT_DAILY_OUTBOUND_BYTES=str(len(data)), TRUSTED_PROXY_HOPS="1")
    first, second = ({"X-Forwarded-For": f"203.0.113.{item}"} for item in (1, 2))
    slow = server.submit("probe-misbehave", data, {"action": "sleep"}, headers=first)
    echo = server.submit("probe-echo", data, headers=first)
    waiting = server.submit("probe-misbehave", data, {"action": "sleep"}, headers=first)
    slow.delete()
    echo.wait("succeeded")
    # The share was used up while this one waited, so it does not start.
    assert waiting.wait()["error"]["code"] == "daily-limit"
    assert server.events("job-finished")[-1]["durationMs"] < 500
    assert echo.result().content == data

    refused = server.post("probe-echo", data, headers=first)
    assert (refused.status_code, code(refused)) == (429, "daily-limit")
    assert 0 < int(refused.headers["retry-after"]) <= 86400
    # Somebody else is not affected.
    assert server.submit("probe-echo", data, headers=second).wait()["status"] == "succeeded"
    assert "203.0.113" not in server.log()


def test_unread_results_cannot_fill_the_disk(start_server: StartServer) -> None:
    data = make_pdf(1)
    server = start_server(MAX_STORED_BYTES=str(len(data)))
    job = server.submit("probe-echo", data)
    job.wait()
    assert code(server.post("probe-echo", data)) == "queue-full"
    job.delete()
    server.submit("probe-echo", data).wait("succeeded")


def test_security_headers_are_on_every_response(server: Server) -> None:
    job = server.submit("probe-echo", make_pdf(1))
    job.wait()
    for response in [
        server.http.get("/health"),
        server.http.get("/nowhere"),
        server.http.get(job.url),
        job.result(),
    ]:
        assert response.headers["cache-control"] == "no-store"
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["content-security-policy"] == "default-src 'none'"
        assert response.headers["referrer-policy"] == "no-referrer"
        assert "server" not in response.headers


def test_cors_allows_exact_origins_only(server: Server) -> None:
    allowed = server.http.get("/v1/capabilities", headers={"Origin": "https://app.example"})
    assert allowed.headers["access-control-allow-origin"] == "https://app.example"
    assert "access-control-allow-credentials" not in allowed.headers
    exposed = allowed.headers["access-control-expose-headers"]
    assert {"Content-Disposition", "Retry-After"} <= set(exposed.split(", "))
    for origin in ["https://app.example.evil.test", "http://app.example", "null"]:
        refused = server.http.get("/v1/capabilities", headers={"Origin": origin})
        assert "access-control-allow-origin" not in refused.headers
    # The browser must be able to read errors too.
    failed = server.http.get("/v1/jobs/x", headers={"Origin": "https://app.example"})
    assert failed.headers["access-control-allow-origin"] == "https://app.example"


def test_cors_preflight(server: Server) -> None:
    def preflight(method: str) -> httpx.Response:
        return server.http.options(
            "/v1/jobs/x",
            headers={
                "Origin": "https://app.example",
                "Access-Control-Request-Method": method,
                "Access-Control-Request-Headers": "authorization",
            },
        )

    response = preflight("DELETE")
    assert response.status_code == 200
    methods = set(response.headers["access-control-allow-methods"].split(", "))
    assert methods == {"GET", "POST", "DELETE"}
    assert preflight("PUT").status_code == 400


def test_docs_are_disabled_in_production(server: Server, start_server: StartServer) -> None:
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert server.http.get(path).status_code == 404
    development = start_server(ENVIRONMENT="development")
    assert development.http.get("/openapi.json").status_code == 200


def test_logs_hold_no_user_data(start_server: StartServer) -> None:
    server = start_server()
    data = encrypted_pdf(user="hunter2-secret")
    job = server.submit(
        "probe-echo", data, {"note": "private-note"}, name="payroll.pdf", password="hunter2-secret"
    )
    assert job.wait()["status"] == "succeeded"
    server.post("probe-echo", data, {"nope": "private-note"}, name="payroll.pdf")
    server.submit("probe-misbehave", make_pdf(1), {"action": "raise"}).wait()
    log = server.log()
    for secret in ("hunter2", "private-note", "payroll", "secret detail", job.token, "127.0.0.1"):
        assert secret not in log
    finished = server.events("job-finished")
    assert finished[0].keys() == {
        "time", "level", "event", "job", "tool", "status", "sizeBucket", "pages",
        "durationMs", "exitCode",
    }  # fmt: skip
    assert finished[0]["job"] == job.id
    assert finished[1]["error"] == "conversion-failed"
    assert finished[1]["exception"] == "RuntimeError"


def test_password_never_appears_in_process_arguments(server: Server) -> None:
    from tests.processes import command_lines

    data = encrypted_pdf(user="hunter2-secret", pages=1)
    job = server.submit("probe-misbehave", data, {"action": "sleep"}, password="hunter2-secret")
    job.wait("running")
    # The job counts as running a moment before the process shows its own command line.
    seen: list[str] = []
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline and not any("app/child.py" in line for line in seen):
        seen += command_lines().values()
    assert any("app/child.py" in line for line in seen)
    assert not any("hunter2" in line for line in seen)
    job.delete()


def test_error_body_is_json_with_the_right_type(server: Server) -> None:
    response = server.http.get("/nowhere")
    assert response.headers["content-type"] == "application/json"
    assert json.loads(response.content)["error"]["retryable"] is False
