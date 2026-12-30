FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /bin/uv
WORKDIR /srv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PYTHONUNBUFFERED=1 PATH="/srv/.venv/bin:$PATH"
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY app app
COPY data data
COPY migrations migrations
COPY alembic.ini ./
RUN useradd --system app
USER app
# The live demo keeps its database in a temporary file: it is lost when the instance restarts.
# Set DATABASE_URL to a PostgreSQL address, and run "alembic upgrade head" once, to keep it.
ENV DATABASE_URL=sqlite:////tmp/district.db
# One worker on purpose: demo sessions live in this process.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
