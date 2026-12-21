"""Privacy-safe structured logging helper (does not log query text or PII)."""

from __future__ import annotations

import logging
import sys


def get_logger(name: str = "veda_ai") -> logging.Logger:
    """Return a configured logger writing concise messages to stderr."""
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stderr)
        formatter = logging.Formatter(
            "%(asctime)s | %(levelname)s | %(name)s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
        logger.propagate = False
    return logger
