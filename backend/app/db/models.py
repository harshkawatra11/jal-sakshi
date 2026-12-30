"""The fifteen tables. The same models run on SQLite and on PostgreSQL; PostGIS shapes are added by the migration.

`operational_events` is the source of truth: a district is rebuilt by running its events again. Every other table is
a record of what those events produced, kept for questions and audits, and could be written again from them.
"""
from sqlalchemy import JSON, Boolean, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

Json = JSON().with_variant(JSONB(), "postgresql")


class Base(DeclarativeBase):
    pass


def of_district() -> Mapped[str]:
    return mapped_column(ForeignKey("districts.id", ondelete="CASCADE"), index=True)


class District(Base):
    """One visitor's copy of the district."""

    __tablename__ = "districts"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    mode: Mapped[str] = mapped_column(String(8))
    seed: Mapped[int] = mapped_column(Integer)
    opened_day: Mapped[str] = mapped_column(String(10))
    opened_h: Mapped[float] = mapped_column(Float)
    weather: Mapped[dict | None] = mapped_column(Json)  # kept in live mode, so a replay meets the same forecast
    used_at: Mapped[float] = mapped_column(Float, index=True)
    state_version: Mapped[int] = mapped_column(Integer, default=0)


class VillageRow(Base):
    __tablename__ = "villages"
    district_id: Mapped[str] = mapped_column(ForeignKey("districts.id", ondelete="CASCADE"), primary_key=True)
    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    lat: Mapped[float] = mapped_column(Float)
    lon: Mapped[float] = mapped_column(Float)
    people: Mapped[int] = mapped_column(Integer)
    animals: Mapped[int] = mapped_column(Integer)
    capacity_l: Mapped[float] = mapped_column(Float)
    local_share: Mapped[float] = mapped_column(Float)


class WaterSource(Base):
    __tablename__ = "water_sources"
    district_id: Mapped[str] = mapped_column(ForeignKey("districts.id", ondelete="CASCADE"), primary_key=True)
    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    lat: Mapped[float] = mapped_column(Float)
    lon: Mapped[float] = mapped_column(Float)
    safe_l_day: Mapped[float] = mapped_column(Float)


class TankerRow(Base):
    __tablename__ = "tankers"
    district_id: Mapped[str] = mapped_column(ForeignKey("districts.id", ondelete="CASCADE"), primary_key=True)
    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    reg: Mapped[str] = mapped_column(String(20))
    litres: Mapped[float] = mapped_column(Float)


class RoadSegment(Base):
    """The road map is the same for everyone, so it is stored once."""

    __tablename__ = "road_segments"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    from_node: Mapped[int] = mapped_column(Integer, index=True)
    to_node: Mapped[int] = mapped_column(Integer, index=True)
    metres: Mapped[float] = mapped_column(Float)
    road_class: Mapped[str] = mapped_column(String(20))
    shape: Mapped[list] = mapped_column(Json)  # [[lat, lon], ...]


class Observation(Base):
    """One reading of a tank, with where it came from and how far to trust it."""

    __tablename__ = "observations"
    row: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    district_id: Mapped[str] = of_district()
    id: Mapped[str] = mapped_column(String(16))
    village_id: Mapped[str] = mapped_column(String(48), index=True)
    source: Mapped[str] = mapped_column(String(12))
    method: Mapped[str] = mapped_column(String(80))
    share: Mapped[float] = mapped_column(Float)
    sd_l: Mapped[float] = mapped_column(Float)
    at_h: Mapped[float] = mapped_column(Float)
    confidence: Mapped[float] = mapped_column(Float)
    used: Mapped[bool] = mapped_column(Boolean)
    simulated: Mapped[bool] = mapped_column(Boolean)


class WaterStateEstimate(Base):
    __tablename__ = "water_state_estimates"
    row: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    district_id: Mapped[str] = of_district()
    village_id: Mapped[str] = mapped_column(String(48))
    state_version: Mapped[int] = mapped_column(Integer)
    at_h: Mapped[float] = mapped_column(Float)
    level_l: Mapped[float] = mapped_column(Float)
    level_sd: Mapped[float] = mapped_column(Float)
    learned: Mapped[float] = mapped_column(Float)


class DemandForecast(Base):
    __tablename__ = "demand_forecasts"
    row: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    district_id: Mapped[str] = of_district()
    village_id: Mapped[str] = mapped_column(String(48))
    state_version: Mapped[int] = mapped_column(Integer)
    at_h: Mapped[float] = mapped_column(Float)
    use_l_day: Mapped[float] = mapped_column(Float)
    hours_to_reserve: Mapped[float | None] = mapped_column(Float)
    p_reserve_24h: Mapped[float] = mapped_column(Float)
    p_dry_48h: Mapped[float] = mapped_column(Float)
    unmet_72h_l: Mapped[float] = mapped_column(Float)
    risk: Mapped[float] = mapped_column(Float)


class AllocationPlan(Base):
    """A plan is never changed. A new one gets the next version."""

    __tablename__ = "allocation_plans"
    district_id: Mapped[str] = mapped_column(ForeignKey("districts.id", ondelete="CASCADE"), primary_key=True)
    version: Mapped[int] = mapped_column(Integer, primary_key=True)
    at_h: Mapped[float] = mapped_column(Float)
    why: Mapped[str] = mapped_column(Text)
    made_by: Mapped[str] = mapped_column(String(12))
    scope: Mapped[str] = mapped_column(String(12))
    objective: Mapped[dict] = mapped_column(Json)
    short: Mapped[list] = mapped_column(Json)
    changes: Mapped[list] = mapped_column(Json)


class DeliveryTask(Base):
    __tablename__ = "delivery_tasks"
    row: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    district_id: Mapped[str] = of_district()
    id: Mapped[str] = mapped_column(String(16))
    plan_version: Mapped[int] = mapped_column(Integer)
    well_id: Mapped[str] = mapped_column(String(48))
    village_id: Mapped[str] = mapped_column(String(48))
    tanker_id: Mapped[str] = mapped_column(String(16))
    depart_h: Mapped[float] = mapped_column(Float)
    arrive_h: Mapped[float] = mapped_column(Float)
    litres: Mapped[float] = mapped_column(Float)
    reason: Mapped[str] = mapped_column(Text)


class TripEvent(Base):
    """What a tanker did: back from a trip, shifted, or lost."""

    __tablename__ = "trip_events"
    row: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    district_id: Mapped[str] = of_district()
    trip_id: Mapped[str] = mapped_column(String(16))
    kind: Mapped[str] = mapped_column(String(12))
    at_h: Mapped[float] = mapped_column(Float)
    detail: Mapped[dict] = mapped_column(Json)


class OperationalEvent(Base):
    """Every command, in order. Running them again rebuilds the district; `check` proves that it did."""

    __tablename__ = "operational_events"
    district_id: Mapped[str] = mapped_column(ForeignKey("districts.id", ondelete="CASCADE"), primary_key=True)
    seq: Mapped[int] = mapped_column(Integer, primary_key=True)
    command: Mapped[str] = mapped_column(String(24))
    args: Mapped[dict] = mapped_column(Json)
    at_h: Mapped[float] = mapped_column(Float)
    state_version: Mapped[int] = mapped_column(Integer)
    check: Mapped[str] = mapped_column(String(16))


class SimulationRun(Base):
    __tablename__ = "simulation_runs"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    district_id: Mapped[str] = of_district()
    status: Mapped[str] = mapped_column(String(10))
    state_version: Mapped[int] = mapped_column(Integer)
    setting: Mapped[dict] = mapped_column(Json)
    result: Mapped[dict | None] = mapped_column(Json)


class Approval(Base):
    __tablename__ = "approvals"
    row: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    district_id: Mapped[str] = of_district()
    action: Mapped[str] = mapped_column(String(12))
    what: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text)
    decided_by: Mapped[str] = mapped_column(String(12))
    level: Mapped[str] = mapped_column(String(4))
    at_h: Mapped[float] = mapped_column(Float)


class VerificationRecord(Base):
    """The sealed record of bills, calls, verdicts and decisions. Each entry carries the hash of the one before."""

    __tablename__ = "verification_records"
    district_id: Mapped[str] = mapped_column(ForeignKey("districts.id", ondelete="CASCADE"), primary_key=True)
    seq: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String(16))
    body: Mapped[dict] = mapped_column(Json)
    prev: Mapped[str] = mapped_column(String(64))
    hash: Mapped[str] = mapped_column(String(64))


Index("ix_estimates_village", WaterStateEstimate.district_id, WaterStateEstimate.village_id, WaterStateEstimate.at_h)
