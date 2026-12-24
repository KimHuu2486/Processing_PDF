"""Checks a running service from outside and prints timings.

python -m tests.smoke http://127.0.0.1:18310           every tool
python -m tests.smoke http://127.0.0.1:18311 --probes  failures, needs tests.serve
"""

import json
import sys
import threading
import time
from typing import Any

import httpx

from tests import office_samples, page_samples
from tests.samples import make_pdf


class Client:
    def __init__(self, url: str) -> None:
        self.http = httpx.Client(base_url=url, timeout=60)

    def wait_for_start(self) -> float:
        started = time.monotonic()
        while time.monotonic() - started < 120:
            try:
                if self.http.get("/health").status_code == 200:
                    return time.monotonic() - started
            except httpx.TransportError:
                time.sleep(0.1)
        raise SystemExit("the service did not start")

    def submit(
        self, tool: str, data: bytes, options: dict[str, Any], extension: str = "pdf"
    ) -> tuple[str, dict[str, str]]:
        files = {"file": (f"in.{extension}", data)}
        response = self.http.post(
            f"/v1/jobs/{tool}", files=files, data={"options": json.dumps(options)}
        )
        assert response.status_code == 202, response.text
        body = response.json()
        return f"/v1/jobs/{body['jobId']}", {"Authorization": f"Bearer {body['token']}"}

    def finish(self, url: str, headers: dict[str, str]) -> dict[str, Any]:
        while True:
            body: dict[str, Any] = self.http.get(url, headers=headers).json()
            if body["status"] not in ("queued", "running"):
                return body
            time.sleep(1.1)


def check_tools(client: Client) -> None:
    data = make_pdf(100, repeat=150, compress_streams=False)
    print(f"input: {len(data) / 1e6:.1f} MB, 100 pages")
    page = page_samples.Page().text(72, 60, "Heading", 24).lines(72, 100, *["Some text."] * 5)
    small = page_samples.draw(page.grid(72, 200, [["Item", "Price"], ["Pen", "12"]]))
    jobs: list[tuple[str, bytes, dict[str, Any], str]] = [
        ("repair", data, {}, "pdf"),
        ("optimize", data, {}, "pdf"),
        ("linearize", data, {}, "pdf"),
        ("sanitize", data, {}, "pdf"),
        ("compress", small, {}, "pdf"),
        ("deskew", small, {}, "pdf"),
        ("pdf-to-word", small, {}, "pdf"),
        ("pdf-to-excel", small, {}, "pdf"),
        ("pdf-to-html", small, {}, "pdf"),
        ("pdf-to-pdfa", small, {"asPictures": True}, "pdf"),
        ("word-to-pdf", office_samples.word(office_samples.VIETNAMESE), {}, "docx"),
        ("excel-to-pdf", office_samples.excel([["a", 1], ["b", 2]]), {}, "xlsx"),
        ("powerpoint-to-pdf", office_samples.powerpoint("Title"), {}, "pptx"),
    ]
    offered = {tool["id"] for tool in client.http.get("/v1/capabilities").json()["tools"]}
    assert offered == {tool for tool, *_ in jobs}
    for tool, content, options, extension in jobs:
        delays: list[float] = []
        done = threading.Event()

        def ping(delays: list[float] = delays, done: threading.Event = done) -> None:
            while not done.wait(0.5):
                started = time.monotonic()
                httpx.get(f"{client.http.base_url}/health", timeout=30).raise_for_status()
                delays.append(time.monotonic() - started)

        thread = threading.Thread(target=ping)
        started = time.monotonic()
        url, headers = client.submit(tool, content, options, extension)
        thread.start()
        body = client.finish(url, headers)
        seconds = time.monotonic() - started
        done.set()
        thread.join()
        assert body["status"] == "succeeded", body
        result = client.http.get(f"{url}/result", headers=headers)
        assert len(result.content) == body["result"]["bytes"]
        assert client.http.get(url, headers=headers).status_code == 404
        print(f"{tool}: {seconds:.1f} s, slowest health answer {max(delays, default=0):.2f} s")


def check_probes(client: Client) -> None:
    """The kernel kills the tool when the container is full, not the service."""
    expected = {
        "allocate-fast": "memory-limit",
        "sleep-with-family": "job-timeout",
        "crash": "conversion-failed",
    }
    for action, code in expected.items():
        url, headers = client.submit("probe-misbehave", make_pdf(1), {"action": action})
        body = client.finish(url, headers)
        assert body["error"]["code"] == code, body
        assert client.http.get("/health").status_code == 200
        print(f"{action}: {code}")
    tools = client.http.get("/v1/capabilities").json()["tools"]
    assert all(tool["available"] for tool in tools), "seccomp is not available here"
    print("network isolation works")


if __name__ == "__main__":
    service = Client(sys.argv[1])
    print(f"healthy after {service.wait_for_start():.1f} s")
    (check_probes if "--probes" in sys.argv else check_tools)(service)
