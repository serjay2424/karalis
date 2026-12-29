FROM python:3.12-slim@sha256:df5f432ededef71dda688441d1e57f631b2427541ac6cce5cf65da41745d3f76
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DB=/data/orders.db FORWARDED_ALLOW_IPS=""
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.txt && pip check \
    && groupadd --gid 10001 karalis \
    && useradd --no-create-home --uid 10001 --gid 10001 karalis \
    && install -d -m 0700 -o karalis -g karalis /data /snapshots
COPY backend backend
COPY frontend frontend
COPY business.json pantry.json ./
COPY static static
USER 10001:10001
CMD ["uvicorn","backend.server:app","--host","0.0.0.0","--port","8000","--no-access-log","--no-server-header"]
