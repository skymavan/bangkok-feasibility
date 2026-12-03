# Bangkok Feasibility API — Cloud Run image.
# Lives at the repository root so the cached datasets in data/ are in the build
# context and `gcloud run deploy --source .` finds it.
#   docker build -t bangkok-feasibility-api .
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

COPY --from=ghcr.io/astral-sh/uv:0.12 /uv /usr/local/bin/uv

WORKDIR /app/services/api
COPY services/api/pyproject.toml services/api/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY services/api/ ./
COPY data/ /app/data/

ENV PATH="/app/services/api/.venv/bin:$PATH" PORT=8080
EXPOSE 8080
# One worker: the datasets are loaded into memory once (about 150 MB).
CMD ["sh", "-c", "uvicorn api.main:app --host 0.0.0.0 --port ${PORT} --workers 1"]
