"""Water left in a village. No village has a level sensor, so we keep an estimate with its error,
and each phone call narrows it (a one-number Kalman filter)."""
from math import erf, sqrt

from .types import Village

PEOPLE_LPCD = 55.0  # Jal Jeevan Mission service level, litres per person per day
ANIMAL_LPD = 30.0  # ASSUMPTION
DEMAND_ERR = 0.15  # ASSUMPTION: daily use is known to about 15 percent
CALL_ERR = 0.12  # ASSUMPTION: a spoken "half" is right to about 12 percent of the tank
LEARNED, LEARNED_FLOOR = (0.7, 1.4), 0.02  # the learned correction stays in this range
FILL = {"full": 0.95, "half": 0.50, "little": 0.15}


def heat_factor(tmax_c: float) -> float:
    return 1.0 + max(0.0, tmax_c - 35.0) * 0.02


def base_use(v: Village, tmax_c: float) -> float:
    """Litres a day the village tank has to supply: demand less what pipes and local sources give."""
    demand = v.people * PEOPLE_LPCD + v.animals * ANIMAL_LPD
    return demand * (1 - v.local_share) * heat_factor(tmax_c) * v.surge


def daily_use(v: Village, tmax_c: float) -> float:
    """The same, with the correction learned from this village's own readings."""
    return base_use(v, tmax_c) * v.learned


def advance(v: Village, hours: float, tmax_c: float) -> None:
    use = daily_use(v, tmax_c) * hours / 24
    v.used_l += base_use(v, tmax_c) * hours / 24
    v.level_l = max(0.0, v.level_l - use)
    v.level_sd = sqrt(v.level_sd**2 + (DEMAND_ERR * use) ** 2)


def deliver(v: Village, litres: float) -> None:
    v.level_l = min(v.capacity_l, v.level_l + litres)


def observe(v: Village, litres: float, sd: float, learn: bool = False) -> None:
    """Pull the estimate towards a reading, as far as the reading deserves. With learn, a tank that keeps
    reading lower than expected also raises this village's daily use, and the other way round."""
    gap, r = litres - v.level_l, sd**2
    p = max(v.level_sd**2, 1.0)
    if learn and v.used_l > 0:
        q = v.learned_sd**2
        k = q * v.used_l / (p + r + q * v.used_l**2)
        v.learned = min(LEARNED[1], max(LEARNED[0], v.learned - k * gap))
        v.learned_sd = sqrt(max((1 - k * v.used_l) * q, LEARNED_FLOOR**2))
    v.used_l = 0.0
    k = p / (p + r)
    v.level_l += k * gap
    v.level_sd = sqrt((1 - k) * p)


def hear(v: Village, fill: str, learn: bool = False) -> None:
    if fill in FILL:
        observe(v, FILL[fill] * v.capacity_l, CALL_ERR * v.capacity_l, learn)


def hours_left(v: Village, tmax_c: float) -> float:
    return 24 * v.level_l / max(daily_use(v, tmax_c), 1.0)


def p_dry(v: Village, hours: float, tmax_c: float) -> float:
    use = daily_use(v, tmax_c) * hours / 24
    sd = max(sqrt(v.level_sd**2 + (DEMAND_ERR * use) ** 2), 1.0)
    return 0.5 * (1 + erf((use - v.level_l) / (sd * sqrt(2))))
