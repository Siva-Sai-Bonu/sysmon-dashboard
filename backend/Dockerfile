# ── Stage 1: install dependencies ──────────────────────────────────────────
# Use a full image to compile any C extensions psutil needs
FROM python:3.11-slim AS builder

WORKDIR /app
COPY requirements.txt .

# Install to a local user dir so we can copy just the packages in Stage 2
RUN pip install --no-cache-dir --user -r requirements.txt


# ── Stage 2: lean runtime image ─────────────────────────────────────────────
FROM python:3.11-slim

WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /root/.local /root/.local
COPY main.py .

# Make sure the local bin (uvicorn) is on PATH
ENV PATH=/root/.local/bin:$PATH

# psutil needs to read /proc — no special privileges needed on Linux
EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
