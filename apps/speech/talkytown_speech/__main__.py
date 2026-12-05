from __future__ import annotations

import uvicorn

from .app import create_app
from .config import Settings


def main() -> None:
    settings = Settings.from_env()
    # access_log only records method/path/status; request bodies (reply text) are never logged.
    uvicorn.run(create_app(settings), host=settings.host, port=settings.port, access_log=True)


if __name__ == "__main__":
    main()
