# ⚡ SysMon Dashboard

A real-time system monitoring dashboard — CPU, memory, disk, and network metrics streamed live to the browser via WebSocket, fully containerized and deployed on Kubernetes with autoscaling.

## Architecture

```
Browser
   │
   ▼
Ingress Controller (Nginx)
   │
   ▼
Frontend Service → Frontend Pod (React + Vite + Recharts, served by Nginx)
   │   /ws/  and  /api/  proxied to backend
   ▼
Backend Service → Backend Pod(s) (FastAPI + psutil, WebSocket stream)
   │
   └── HPA (Horizontal Pod Autoscaler) scales backend 1→4 pods based on CPU
```

## Features

- **Live metrics** pushed every 2s over WebSocket (no polling)
- CPU — overall %, per-core %, top processes by usage
- Memory — used/free/cached + swap
- Disk — per-partition usage + read/write I/O rates
- Network — send/receive throughput, active TCP connections
- Threshold-based alert banner (CPU > 80%, memory > 85%, etc.)
- System info: hostname, OS, uptime, load average

## Tech Stack

| Layer | Tech |
|---|---|
| Backend | Python, FastAPI, psutil, WebSocket |
| Frontend | React, Vite, Recharts |
| Reverse Proxy | Nginx |
| Containers | Docker (multi-stage builds) |
| Orchestration | Kubernetes (Deployments, Services, Ingress, HPA) |
| Autoscaling | Horizontal Pod Autoscaler + metrics-server |

## Project Structure

```
sysmon-dashboard/
├── backend/
│   ├── main.py              # FastAPI app + psutil metric collectors
│   ├── requirements.txt
│   └── Dockerfile           # multi-stage Python build
├── frontend/
│   ├── src/App.jsx          # Dashboard UI
│   ├── nginx.conf           # Proxies /ws/ and /api/ to backend
│   └── Dockerfile           # multi-stage Node build → Nginx runtime
└── k8s/
    ├── namespace.yaml
    ├── backend-deployment.yaml
    ├── backend-service.yaml
    ├── frontend-deployment.yaml
    ├── frontend-service.yaml
    ├── hpa.yaml
    └── ingress.yaml
```

## Running Locally (without Kubernetes)

**Backend:**
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev -- --host
```

## Deploying on Kubernetes (Minikube)

```bash
# Build images
docker build -t sysmon-backend:v1 ./backend
docker build -t sysmon-frontend:v1 ./frontend

# Load into Minikube's internal registry
minikube image load sysmon-backend:v1
minikube image load sysmon-frontend:v1

# Enable required addons
minikube addons enable metrics-server
minikube addons enable ingress

# Deploy
kubectl apply -f k8s/

# Access (port-forward the ingress controller)
sudo kubectl port-forward --address 0.0.0.0 -n ingress-nginx svc/ingress-nginx-controller 80:80
```

Visit `http://<your-server-ip>` in the browser.

## Autoscaling

The backend automatically scales between 1–4 replicas based on CPU utilization (target: 60%), using a `HorizontalPodAutoscaler` backed by `metrics-server`.

```bash
kubectl get hpa -n sysmon
```


