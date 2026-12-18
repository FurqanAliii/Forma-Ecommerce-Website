FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py schema.sql ./
USER 10001
CMD ["uvicorn","main:app","--host","0.0.0.0","--no-proxy-headers"]
