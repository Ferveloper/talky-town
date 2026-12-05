from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest

SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"


def load(name: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def test_failed_download_removes_partial_file_and_reraises(tmp_path, monkeypatch):
    download = load("download_models")

    class Broken:
        def __init__(self):
            self.reads = 0

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self, _size):
            self.reads += 1
            if self.reads == 1:
                return b"partial bytes"
            raise TimeoutError("connection stalled")

    monkeypatch.setattr(download.urllib.request, "urlopen", lambda *a, **k: Broken())
    with pytest.raises(TimeoutError):
        download.fetch("voices-v1.0.bin", tmp_path)
    assert list(tmp_path.iterdir()) == []
