FROM python:3.12.13-slim-bookworm

WORKDIR /app
COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt
COPY run_contact.py serve.py ./

ENV WH_NEWTON_HOST=0.0.0.0 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

USER 65532:65532
EXPOSE 8080
CMD ["python", "serve.py"]
