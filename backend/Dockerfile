FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

WORKDIR /app

# 2. Install system dependencies (curl is kept for your healthcheck)
RUN apt-get update && apt-get install -y \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/*

# 3. Copy uv files
COPY pyproject.toml uv.lock* ./

# 4. Install dependencies using system python
RUN uv sync --frozen --system

# 5. Copy the rest of the code
COPY . .

# 6. Make sure the script is executable
RUN chmod +x ./start.sh
RUN mkdir -p ./uploads ./storage

EXPOSE 8000

CMD ["./start.sh"]
