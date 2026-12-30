"""The fifteen tables, with PostGIS shapes and their indexes on PostgreSQL."""
from alembic import op

from app.db.models import Base

revision = "0001"
down_revision = None


def upgrade() -> None:
    db = op.get_bind()
    if db.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    Base.metadata.create_all(db)
    if db.dialect.name != "postgresql":
        return
    for table in ("villages", "water_sources"):
        op.execute(
            f"ALTER TABLE {table} ADD COLUMN place geography(Point, 4326) "
            "GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography) STORED"
        )
        op.execute(f"CREATE INDEX ix_{table}_place ON {table} USING gist (place)")
    # roads are written once, after this migration, so a trigger builds each line from its points
    op.execute("ALTER TABLE road_segments ADD COLUMN line geography(LineString, 4326)")
    op.execute("""
        CREATE FUNCTION road_line() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          SELECT ST_MakeLine(ST_SetSRID(ST_MakePoint((p->>1)::float, (p->>0)::float), 4326) ORDER BY n)::geography
            INTO NEW.line FROM jsonb_array_elements(NEW.shape) WITH ORDINALITY AS t(p, n);
          RETURN NEW;
        END $$""")
    op.execute("CREATE TRIGGER road_line BEFORE INSERT OR UPDATE OF shape ON road_segments "
               "FOR EACH ROW EXECUTE FUNCTION road_line()")
    op.execute("CREATE INDEX ix_road_line ON road_segments USING gist (line)")


def downgrade() -> None:
    db = op.get_bind()
    Base.metadata.drop_all(db)
    if db.dialect.name == "postgresql":
        op.execute("DROP FUNCTION IF EXISTS road_line")
