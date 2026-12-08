"""
Headline embeddings for story clustering.

Uses all-MiniLM-L6-v2 through fastembed (ONNX, no torch): ~87 MB on first
download, ~4 s to load, well under a second to embed a day's headlines on a
GitHub runner. It maps a headline to a vector; it never writes text, so it
cannot invent anything that ends up on the page.

If the model cannot be loaded -- fastembed missing, Hugging Face unreachable,
DIGEST_EMBEDDINGS=off -- encode() returns None and rank.dedupe falls back to
word overlap alone. A digest with some duplicates beats no digest.
"""

import os
import sys

MODEL = "sentence-transformers/all-MiniLM-L6-v2"
CACHE_DIR = os.getenv("FASTEMBED_CACHE_PATH", os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".cache", "fastembed"))


class Embedder:
    def __init__(self, model: str = MODEL, cache_dir: str = CACHE_DIR):
        self.model_name = model
        self.cache_dir = cache_dir
        self._model = None
        self._failed = os.getenv("DIGEST_EMBEDDINGS", "on").lower() in ("off", "0", "false")
        self.reason = "disabled by DIGEST_EMBEDDINGS" if self._failed else None

    @property
    def available(self) -> bool:
        return self._load() is not None

    def _load(self):
        if self._model is not None or self._failed:
            return self._model
        try:
            from fastembed import TextEmbedding
            self._model = TextEmbedding(self.model_name, cache_dir=self.cache_dir)
        except Exception as exc:                      # noqa: BLE001
            self._failed = True
            self.reason = f"{type(exc).__name__}: {str(exc)[:120]}"
            print(f"  [warn] embeddings unavailable ({self.reason}); "
                  f"deduping on word overlap only", file=sys.stderr)
        return self._model

    def encode(self, texts):
        """Unit-length vectors, one row per text, or None if the model is unavailable."""
        model = self._load()
        if model is None or not texts:
            return None
        import numpy as np
        vecs = np.asarray(list(model.embed(list(texts))), dtype="float32")
        norms = np.linalg.norm(vecs, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        return vecs / norms
