FROM python:3.13-slim

WORKDIR /app
COPY index.html style.css app.mjs visits.mjs record-form.mjs workspace.mjs sync.mjs care.mjs schedule.mjs manifest.webmanifest sw.js server.py ./
COPY icons/ ./icons/
COPY assets/ ./assets/

EXPOSE 8000
CMD ["python", "server.py", "--bind", "0.0.0.0"]
