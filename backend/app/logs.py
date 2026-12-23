"""Structured logs without user data.

Events carry named fields chosen by the caller. Exceptions are reduced to
their type and position, because messages can contain names, paths or content.
"""

import json
import logging
import time
import traceback
from typing import Any

_logger = logging.getLogger("app")
_BUCKETS_MIB = (1, 5, 10, 20)


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line: dict[str, Any] = {
            "time": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(record.created)),
            "level": record.levelname.lower(),
        }
        fields = getattr(record, "fields", None)
        line |= fields if fields is not None else {"event": "server", "message": record.msg}
        if record.exc_info and record.exc_info[0]:
            line["exception"] = record.exc_info[0].__name__
            frames = traceback.extract_tb(record.exc_info[2])
            if frames:
                line["at"] = f"{frames[-1].filename.rpartition('/')[2]}:{frames[-1].lineno}"
        return json.dumps(line)


def configure() -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    logging.basicConfig(level=logging.WARNING, handlers=[handler], force=True)
    _logger.setLevel(logging.INFO)


def event(name: str, *, level: int = logging.INFO, exc_info: bool = False, **fields: Any) -> None:
    kept = {key: value for key, value in fields.items() if value is not None}
    _logger.log(level, name, extra={"fields": {"event": name, **kept}}, exc_info=exc_info)


def size_bucket(size: int) -> str:
    for limit in _BUCKETS_MIB:
        if size <= limit * 1024 * 1024:
            return f"<={limit}MiB"
    return f">{_BUCKETS_MIB[-1]}MiB"
