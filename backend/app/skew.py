"""Measures by how much the lines of text on a page are turned.

Never import this in the API process.
"""

from typing import Any

import numpy as np

DPI = 100
MAX_ANGLE = 10.0
_COARSE, _FINE = 0.25, 0.05
_MAX_POINTS = 100_000
_MIN_POINTS = 150
_MIN_CONTRAST = 2.0
"""How much clearer the lines must be at the best angle than at most others."""

_MIN_LINES = 2.5


def measure(page: Any, max_angle: float = MAX_ANGLE) -> float | None:
    """Degrees counterclockwise, or None when there are no clear lines."""
    bitmap = page.render(scale=_scale(page), grayscale=True)
    try:
        return estimate(bitmap.to_numpy().reshape(bitmap.height, -1)[:, : bitmap.width], max_angle)
    finally:
        bitmap.close()


def _scale(page: Any) -> float:
    width, height = page.get_size()
    return float(min(DPI / 72, (4_000_000 / (width * height)) ** 0.5))


def estimate(grey: Any, max_angle: float = MAX_ANGLE) -> float | None:
    height, width = grey.shape
    # Scans have dark edges, which are straight even when the paper is not.
    grey = grey[height // 30 : height - height // 30, width // 30 : width - width // 30]
    dark = grey < 0.6 * np.median(grey)
    # The lower ends of letters are sharper lines than whole letters, and the
    # inside of pictures does not count.
    y, x = np.nonzero(dark[:-1] & ~dark[1:])
    if len(y) < _MIN_POINTS:
        return None
    if len(y) > _MAX_POINTS:
        chosen = np.random.default_rng(0).choice(len(y), _MAX_POINTS, replace=False)
        y, x = y[chosen], x[chosen]

    angles = np.arange(-max_angle, max_angle + _COARSE / 2, _COARSE)
    scores = np.array([_sharpness(x, y, angle) for angle in angles])
    best = float(angles[scores.argmax()])
    if scores.max() < _MIN_CONTRAST * np.median(scores) or _lines(x, y, best) < _MIN_LINES:
        return None
    angles = np.arange(best - _COARSE, best + _COARSE + _FINE / 2, _FINE)
    scores = np.array([_sharpness(x, y, angle) for angle in angles])
    return round(float(angles[scores.argmax()]), 2)


def _steps(x: Any, y: Any, angle: float) -> Any:
    """How much the number of points changes from one line in this direction to the next."""
    turn = np.radians(angle)
    rows = np.rint(y * np.cos(turn) + x * np.sin(turn)).astype(np.int64)
    counts = np.bincount(rows - rows.min())
    return np.diff(counts, prepend=0, append=0).astype(float) ** 2


def _sharpness(x: Any, y: Any, angle: float) -> float:
    """High when many points share a line in this direction and few lie between."""
    return float(_steps(x, y, angle).sum())


def _lines(x: Any, y: Any, angle: float) -> float:
    """Roughly how many lines carry the result. The edge of a picture is only one."""
    steps = _steps(x, y, angle)
    return float(steps.sum() ** 2 / (steps**2).sum()) / 2
