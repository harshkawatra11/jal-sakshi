"""What each village tank will hold over the next 72 hours, and how sure that is.

Demand is people, animals and heat, less what pipes and local sources give, times a correction learned from the
village's own readings and any rise an engineer has reported. There is no seasonal term: we have no data for one.
"""
from math import sqrt

import numpy as np

from . import tank
from .allocate import reserve_l

HOURS = 72
Z80 = 1.2816  # an 80 percent band
LOAD_ERR = 0.3  # ASSUMPTION: one planned load in ten does not arrive, so sd = sqrt(0.1 x 0.9) of a load


def _phi(z):
    """Normal distribution function, for arrays (Zelen and Severo; error below 1e-7)."""
    t = 1 / (1 + 0.2316419 * np.abs(z))
    poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
    tail = np.exp(-z * z / 2) / sqrt(2 * np.pi) * poly
    return np.where(z >= 0, 1 - tail, tail)


class Forecast:
    """Hourly paths for every village at once, with a given list of trips."""

    def __init__(self, villages, trips, now_h: float, tmax, hours: int = HOURS):
        self.villages, self.now_h, self.hours = villages, now_h, hours
        index = {v.id: i for i, v in enumerate(villages)}
        n = len(villages)
        self.cap = np.array([v.capacity_l for v in villages])
        heats = [tmax(int((now_h + h) // 24)) for h in range(hours)]
        rate = {t: np.array([tank.daily_use(v, t) / 24 for v in villages]) for t in set(heats)}
        self.reserve = np.array([reserve_l(v, heats[0]) for v in villages])
        came = np.zeros((n, hours + 1))
        for t in trips:
            h = int(np.ceil(t.arrive_h - now_h))
            if t.village_id in index and 0 <= h <= hours:
                came[index[t.village_id], max(h, 1) if hours else 0] += t.litres
        mean, sd = np.zeros((n, hours + 1)), np.zeros((n, hours + 1))
        level = np.array([v.level_l for v in villages])
        base = np.array([v.level_sd for v in villages]) ** 2
        used, loads, short = np.zeros(n), np.zeros(n), np.zeros(n)
        mean[:, 0], sd[:, 0] = level, np.sqrt(base)
        self.short_by = np.zeros((n, hours + 1))
        need, below_zero = np.zeros((n, hours + 1)), level.copy()  # as the level, but owed water shows as negative
        need[:, 0] = level
        for h in range(1, hours + 1):
            use = rate[heats[h - 1]]
            wanted = level - use
            short += np.maximum(0, -wanted)
            level = np.minimum(self.cap, np.maximum(0, wanted) + came[:, h])
            below_zero = below_zero - use
            below_zero = np.where(came[:, h] > 0, np.minimum(self.cap, np.maximum(0, below_zero) + came[:, h]), below_zero)
            need[:, h] = below_zero
            used += use
            loads += (LOAD_ERR**2) * came[:, h] ** 2
            mean[:, h] = level
            sd[:, h] = np.sqrt(base + (tank.DEMAND_ERR * used) ** 2 + loads)
            self.short_by[:, h] = short
        self.mean, self.sd = mean, sd
        self.p_low = _phi((self.reserve[:, None] - need) / np.maximum(sd, 1.0))
        self.p_dry = _phi((0.0 - need) / np.maximum(sd, 1.0))
        self.index = index

    def first_below(self, i: int) -> float | None:
        """Hours until the expected level crosses the reserve, or None within the horizon."""
        gap = self.mean[i] - self.reserve[i]
        if gap[0] < 0:
            return 0.0
        below = np.flatnonzero(gap < 0)
        if not len(below):
            return None
        h = int(below[0])
        return round(float(h - 1 + gap[h - 1] / max(gap[h - 1] - gap[h], 1e-9)), 1)

    def safe_from(self, i: int) -> int | None:
        """The first hour from which the village stays above its reserve for a full day, or None."""
        ok = self.mean[i] >= self.reserve[i]
        return next((h for h in range(self.hours - 23) if ok[h : h + 24].all()), None)

    def below(self, within: int = HOURS) -> int:
        """Villages expected below reserve at some hour in the window."""
        return int((self.mean[:, 1 : within + 1] < self.reserve[:, None]).any(axis=1).sum())

    def summary(self, vid: str) -> dict:
        i = self.index[vid]
        return {
            "hours_to_reserve": self.first_below(i),
            "safe_from_h": self.safe_from(i),
            "low_share_24h": round(float(self.p_low[i, 1:25].mean()), 3),
            "p_reserve_24h": round(float(self.p_low[i, : 25].max()), 3),
            "p_dry_48h": round(float(self.p_dry[i, : 49].max()), 3),
            "unmet_72h_l": round(float(self.short_by[i, -1])),
            "lowest_l": round(float(self.mean[i].min())),
            "lowest_h": int(self.mean[i].argmin()),
        }

    def path(self, vid: str, step: int = 1) -> dict:
        i = self.index[vid]
        m, s = self.mean[i, ::step], self.sd[i, ::step] * Z80
        return {
            "step_h": step,
            "level": [round(float(x)) for x in m],
            "low": [round(float(x)) for x in np.maximum(0, m - s)],
            "high": [round(float(x)) for x in np.minimum(self.cap[i], m + s)],
            "p_low": [round(float(x), 3) for x in self.p_low[i, ::step]],
        }


def impact(v, biggest: int) -> float:
    """0.5 to 1. A village counts for at least half, however small, so size can never hide a dry tank."""
    return 0.5 + 0.5 * sqrt(v.people / max(biggest, 1))


def risk_score(p: float, v, biggest: int) -> float:
    """0 to 100: the share of the next 24 hours the village is expected to spend below its reserve, times how many
    people that touches."""
    return round(100 * p * impact(v, biggest), 1)


def demand_parts(v, tmax_c: float) -> list[dict]:
    """Litres a day, part by part. They add up to the tank's expected daily use."""
    people, animals = v.people * tank.PEOPLE_LPCD, v.animals * tank.ANIMAL_LPD
    heat = (people + animals) * (tank.heat_factor(tmax_c) - 1)
    gross = people + animals + heat
    local = -gross * v.local_share
    net = gross + local
    surge = net * (v.surge - 1)
    learned = (net + surge) * (v.learned - 1)
    parts = [("people", people), ("animals", animals), ("heat", heat), ("local", local), ("event", surge),
             ("learned", learned)]
    return [{"part": name, "litres": round(x)} for name, x in parts]
