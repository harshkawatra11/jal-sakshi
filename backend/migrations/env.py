"""Run with DATABASE_URL set: uv run alembic upgrade head"""
import os

from alembic import context

from app.db.models import Base
from app.db.store import connect

url = context.config.get_main_option("sqlalchemy.url") or os.environ["DATABASE_URL"]
with connect(url).connect() as db:
    context.configure(connection=db, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
    db.commit()
