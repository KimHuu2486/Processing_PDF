"""Typed settings read from environment variables."""

import re
from collections.abc import Mapping
from pathlib import Path
from typing import Annotated, Any, Literal, Self
from urllib.parse import urlsplit

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    ValidationError,
    model_validator,
)

PREFIX = "PDF_TOOLS_"
MIB = 1024 * 1024
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]"}
_ORIGIN = re.compile(r"(https?)://([a-z0-9.-]+|\[[0-9a-f:]+\])(:\d{1,5})?")


class SettingsError(ValueError):
    pass


def _split(value: object) -> object:
    if isinstance(value, str):
        return tuple(item.strip() for item in value.split(",") if item.strip())
    return value


class Settings(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    environment: Literal["production", "development"] = "production"
    host: str = "0.0.0.0"  # noqa: S104 - the container is the network boundary
    port: int = Field(default=8000, ge=1, le=65535)
    allowed_origins: Annotated[tuple[str, ...], BeforeValidator(_split)] = ()
    trusted_proxy_hops: int = Field(default=0, ge=0, le=5)

    work_dir: Path = Path("/tmp/pdf-tools-jobs")  # noqa: S108 - created 0700 and checked at startup
    retention_seconds: float = Field(default=600, gt=0, le=600)
    sweep_seconds: float = Field(default=60, gt=0, le=60)
    max_stored_bytes: int = Field(default=100 * MIB, ge=1)

    max_upload_bytes: int = Field(default=20 * MIB, ge=1)
    upload_timeout_seconds: float = Field(default=120, gt=0, le=600)

    max_waiting: int = Field(default=2, ge=0, le=20)
    lease_seconds: float = Field(default=90, gt=0, le=600)
    inspect_timeout_seconds: float = Field(default=10, gt=0, le=60)
    memory_limit_bytes: int = Field(default=400 * MIB, ge=32 * MIB)

    jobs_per_window: int = Field(default=5, ge=1)
    job_window_seconds: float = Field(default=150, gt=0)
    polls_per_minute: int = Field(default=60, ge=1)
    daily_outbound_bytes: int = Field(default=100 * MIB, ge=1)
    client_daily_outbound_bytes: int | None = Field(default=None, ge=1)

    @model_validator(mode="after")
    def _check(self) -> Self:
        for origin in self.allowed_origins:
            match = _ORIGIN.fullmatch(origin)
            if match is None or urlsplit(origin).hostname is None:
                raise ValueError(
                    "ALLOWED_ORIGINS must list exact origins such as https://a.example"
                )
            local = match[2] in _LOCAL_HOSTS
            if local and self.environment == "production":
                raise ValueError("ALLOWED_ORIGINS may contain localhost only in development")
            if not local and match[1] != "https":
                raise ValueError("ALLOWED_ORIGINS must use https")
        if not self.work_dir.is_absolute() or self.work_dir == Path("/"):
            raise ValueError("WORK_DIR must be an absolute path to a dedicated directory")
        return self

    @classmethod
    def from_env(cls, env: Mapping[str, str]) -> Self:
        values: dict[str, Any] = {}
        if "PORT" in env:
            values["port"] = env["PORT"]
        for name, value in env.items():
            if not name.startswith(PREFIX):
                continue
            field = name.removeprefix(PREFIX).lower()
            if field not in cls.model_fields:
                raise SettingsError(f"unknown setting {name}")
            values[field] = value
        try:
            return cls.model_validate(values)
        except ValidationError as error:
            problems = "; ".join(
                f"{PREFIX}{str(item['loc'][0]).upper()}: {item['msg']}"
                if item["loc"]
                else item["msg"]
                for item in error.errors(include_input=False)
            )
            raise SettingsError(problems) from None
