#!/usr/bin/env python3
"""Coverage-aware, weighted empirical climate distributions.

Grid weights must be supplied by the caller: e.g. 1 per matched cell, its
covered land area, or eligible address count in that cell within one
versioned geography. This module does not turn addresses into dwellings,
choose a hazard direction, infer coverage, or compute property risk.
"""
from dataclasses import dataclass
from typing import Dict
import numpy as np


@dataclass(frozen=True)
class Distribution:
    """Ascending adverse-direction support with cumulative positive weights."""
    values: np.ndarray
    cumulative_weight: np.ndarray  # leading zero
    eligible_weight: float
    valid_weight: float
    valid_rows: int
    direction: int

    @property
    def coverage(self):
        return self.valid_weight / self.eligible_weight if self.eligible_weight else None

    def rank(self, values):
        """Return fractions strictly below and at/below, and exact tie mass.

        Rows outside the fitted support can be evaluated (e.g. a new
        address). NaN and infinities remain missing. An all-tied reference
        has rank interval [0, 1] for that value, not a fabricated ordering.
        """
        x = np.asarray(values, dtype='float64') * self.direction
        finite = np.isfinite(x)
        lo = np.full(x.shape, np.nan)
        hi = lo.copy()
        if self.valid_weight > 0:
            target = x[finite]
            left = np.searchsorted(self.values, target, side='left')
            right = np.searchsorted(self.values, target, side='right')
            lo[finite] = self.cumulative_weight[left] / self.valid_weight
            hi[finite] = self.cumulative_weight[right] / self.valid_weight
        return lo, hi, hi-lo

    @property
    def distinct_values(self):
        return len(self.values)

    @property
    def tied_reference(self):
        return self.distinct_values == 1

    def mass_at(self, value):
        return float(self.rank(value)[2])


def fit(values, weights=None, *, direction=1):
    """Fit one distribution in O(n log n). direction=-1 ranks lower values higher.

    Weights refer to the entire eligible population, including nonfinite
    (unmapped/unknown) values. Invalid weights are rejected. Zero-weight
    cells are not members but can later be queried. Missing is not zero.
    """
    if direction not in (-1, 1):
        raise ValueError('direction must be 1 or -1')
    x = np.asarray(values, dtype='float64')
    if x.ndim != 1:
        raise ValueError('reference values must be a one-dimensional array')
    w = np.ones(x.shape, dtype='float64') if weights is None else np.asarray(weights, dtype='float64')
    if w.shape != x.shape or not np.isfinite(w).all() or (w < 0).any():
        raise ValueError('reference weights must match values, be finite and nonnegative')
    total = float(w.sum(dtype='float64'))
    if not np.isfinite(total):
        raise ValueError('total eligible weight is not finite')
    mask = np.isfinite(x) & (w > 0)
    x, w = x[mask] * direction, w[mask]
    order = np.argsort(x, kind='stable')
    x, w = x[order], w[order]
    if len(x):
        starts = np.flatnonzero(np.r_[True, x[1:] != x[:-1]])
        support = x[starts]
        cumulative = np.r_[0.0, np.cumsum(np.add.reduceat(w, starts), dtype='float64')]
        valid_weight = float(cumulative[-1])
        if not np.isfinite(valid_weight) or valid_weight <= 0:
            raise ValueError('invalid total covered weight')
    else:
        support = np.array([], dtype='float64')
        cumulative = np.array([0.], dtype='float64')
        valid_weight = 0.
    # Arrays are immutable so lookup cannot change the fitted reference.
    support.flags.writeable = False
    cumulative.flags.writeable = False
    return Distribution(support, cumulative, total, valid_weight, len(x), direction)


def fit_groups(values, groups, weights=None, *, direction=1) -> Dict:
    """Fit distributions per official geography ID.

    Each row is a weighted contribution to *one* geography, not a centroid
    assignment. A cell crossing boundaries can appear once per area with
    its respective verified address count/covered area. Invoke separately
    for each geography scale; version official boundaries upstream.
    """
    x = np.asarray(values, dtype='float64')
    g = np.asarray(groups)
    w = np.ones(x.shape, dtype='float64') if weights is None else np.asarray(weights, dtype='float64')
    if x.ndim != 1 or x.shape != g.shape or x.shape != w.shape:
        raise ValueError('values, groups and weights must be aligned 1D arrays')
    if g.dtype.kind not in ('i', 'u', 'U'):
        raise ValueError('geography IDs must be nonmissing integers or strings')
    if g.dtype.kind == 'U' and (np.char.str_len(np.char.strip(g))==0).any():
        raise ValueError('geography IDs must not be blank')
    if not np.isfinite(w).all() or (w<0).any():
        raise ValueError('weights must be finite and nonnegative')
    if direction not in (-1,1):
        raise ValueError('direction must be 1 or -1')
    if not len(x):
        return {}
    order = np.argsort(g, kind='stable')
    gs = g[order]
    starts = np.flatnonzero(np.r_[True,gs[1:]!=gs[:-1]])
    ends = np.r_[starts[1:],len(gs)]
    return {gs[start].item():fit(x[order[start:end]],w[order[start:end]],direction=direction)
            for start,end in zip(starts,ends)}
