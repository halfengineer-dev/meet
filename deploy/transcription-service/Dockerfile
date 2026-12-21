FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    OMP_NUM_THREADS=4 \
    CT2_VERBOSE=0

RUN apt-get update && apt-get install -y --no-install-recommends \
        libsndfile1 \
        curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch torchaudio \
    && pip install --no-cache-dir -r requirements.txt

# Pre-download Silero VAD ONNX model and verify faster-whisper imports cleanly
RUN python3 -c "from silero_vad import load_silero_vad; from faster_whisper import WhisperModel; load_silero_vad(onnx=True)"

COPY server.py benchmark.py test_server.py ./

EXPOSE 8000 8001

CMD ["python3", "server.py"]
