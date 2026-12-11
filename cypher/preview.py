"""Run a loopback API for an authenticated browser preview through a tunnel."""

import argparse
import os
import secrets
from urllib.parse import urlsplit

import uvicorn

from cypher.config import Settings, get_settings


def https_origin(value: str) -> str:
    try:
        origin = urlsplit(value)
        valid_port = origin.port in {None, 443}
    except ValueError as exc:
        raise argparse.ArgumentTypeError("Enter an HTTPS frontend origin.") from exc
    if (origin.scheme != "https" or not origin.hostname or not valid_port or origin.username is not None
            or origin.password is not None or origin.path not in {"", "/"} or origin.query or origin.fragment
            or any(char.isspace() for char in value)):
        raise argparse.ArgumentTypeError("Enter an HTTPS frontend origin with no path, query, or fragment.")
    return f"https://{origin.hostname}"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--frontend-origin", required=True, type=https_origin)
    args = parser.parse_args()

    settings = get_settings()
    current_secret = settings.jwt_secret_key
    default_secret = Settings.model_fields["jwt_secret_key"].default
    os.environ["JWT_SECRET_KEY"] = (
        current_secret if current_secret != default_secret and len(current_secret) >= 32 else secrets.token_urlsafe(48)
    )
    os.environ["APP_ENV"] = "preview"
    os.environ["ALLOW_ANONYMOUS_DEV_ACCESS"] = "false"
    os.environ["CORS_ORIGINS"] = ",".join(
        dict.fromkeys(["http://localhost:5173", "http://127.0.0.1:5173", args.frontend_origin])
    )
    get_settings.cache_clear()
    uvicorn.run("cypher.main:app", host="127.0.0.1", port=8000)


if __name__ == "__main__":
    main()
