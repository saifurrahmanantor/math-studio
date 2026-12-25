FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app app
RUN useradd --no-create-home api
USER api
EXPOSE 8000
# One process, because the rate limits live in memory. Set FORWARDED_ALLOW_IPS to your host's proxy
# address so that limits count real visitors instead of the proxy.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers"]
