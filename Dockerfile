FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    NO_BROWSER=1 \
    CREATORFORGE_HOST=0.0.0.0 \
    CREATORFORGE_PORT=8765 \
    CREATORFORGE_WORKERS=2

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    chromium \
    espeak-ng \
    nodejs \
    libgl1 libegl1 fontconfig fonts-dejavu-core fonts-liberation2 \
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2t64 \
    && rm -rf /var/lib/apt/lists/* && mkdir -p /app/data

ENV CHROME_BIN=/usr/bin/chromium

WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8765
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD python -c "import os, urllib.request; port = os.environ.get('PORT') or os.environ.get('CREATORFORGE_PORT', '8765'); urllib.request.urlopen(f'http://127.0.0.1:{port}/api/health', timeout=3)" || exit 1
CMD ["python", "run.py"]
