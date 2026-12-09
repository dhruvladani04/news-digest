import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import rank as R                      # noqa: E402
from similarity import Embedder       # noqa: E402


@pytest.fixture(scope="session")
def embedder():
    e = Embedder()
    if not e.available:
        pytest.skip(f"embedding model unavailable: {e.reason}")
    return e


def make_item(title, source="Outlet", tier=2, sector="entertainment", summary="", url=None,
              published="2026-12-07T06:00:00+00:00"):
    return {
        "title": title,
        "url": url or f"https://example.com/{abs(hash((title, source)))}",
        "canonical_url": R.canonical_url(url or f"https://example.com/{abs(hash((title, source)))}"),
        "source": source,
        "feed": source,
        "tier": tier,
        "sector": sector,
        "author": "",
        "published": published,
        "summary": summary,
        "also_in": [],
        "_tokens": R.title_tokens(title),
    }
