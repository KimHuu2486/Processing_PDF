import pytest

from app.settings import Settings, SettingsError


def test_defaults_are_safe() -> None:
    settings = Settings.from_env({})
    assert settings.environment == "production"
    assert settings.allowed_origins == ()
    assert settings.max_upload_bytes == 20 * 1024 * 1024
    assert settings.max_waiting == 2
    assert settings.lease_seconds == 90
    assert settings.retention_seconds == 600
    assert settings.memory_limit_bytes == 400 * 1024 * 1024
    assert settings.trusted_proxy_hops == 0
    assert settings.daily_outbound_bytes == 100 * 1024 * 1024
    assert settings.client_daily_outbound_bytes is None
    assert settings.jobs_per_window == 5
    assert settings.job_window_seconds == 150


def test_reads_values_from_the_environment() -> None:
    settings = Settings.from_env(
        {
            "PDF_TOOLS_ALLOWED_ORIGINS": "https://a.example, https://b.example:8443",
            "PDF_TOOLS_MAX_WAITING": "1",
            "PORT": "18300",
            "UNRELATED": "x",
        }
    )
    assert settings.allowed_origins == ("https://a.example", "https://b.example:8443")
    assert settings.max_waiting == 1
    assert settings.port == 18300


@pytest.mark.parametrize(
    "origin",
    [
        "*",
        "https://a.example/",
        "https://a.example/path",
        "a.example",
        "http://a.example",
        "https://*.example",
        "null",
        "https://user@a.example",
        "http://localhost:5173",
    ],
)
def test_rejects_origins_that_are_not_exact_https_origins(origin: str) -> None:
    with pytest.raises(SettingsError, match="ALLOWED_ORIGINS"):
        Settings.from_env({"PDF_TOOLS_ALLOWED_ORIGINS": origin})


def test_allows_localhost_in_development_only() -> None:
    settings = Settings.from_env(
        {
            "PDF_TOOLS_ENVIRONMENT": "development",
            "PDF_TOOLS_ALLOWED_ORIGINS": "http://localhost:5173,http://127.0.0.1:4173",
        }
    )
    assert settings.allowed_origins == ("http://localhost:5173", "http://127.0.0.1:4173")


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("RETENTION_SECONDS", "601"),
        ("MAX_WAITING", "-1"),
        ("LEASE_SECONDS", "soon"),
        ("MAX_UPLOAD_BYTES", "0"),
        ("WORK_DIR", "relative/dir"),
    ],
)
def test_rejects_invalid_values_without_echoing_them(name: str, value: str) -> None:
    with pytest.raises(SettingsError, match=name):
        Settings.from_env({f"PDF_TOOLS_{name}": value})


def test_rejects_misspelt_settings() -> None:
    with pytest.raises(SettingsError, match="PDF_TOOLS_ALOWED_ORIGINS"):
        Settings.from_env({"PDF_TOOLS_ALOWED_ORIGINS": "https://a.example"})
