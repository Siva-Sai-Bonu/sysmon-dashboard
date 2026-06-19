import time
import json
import asyncio
import psutil
import platform
import socket
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_prev_net  = {"sent": 0, "recv": 0, "ts": time.time()}
_prev_disk = {"read": 0, "write": 0, "ts": time.time()}


def collect_system_info():
    uptime = time.time() - psutil.boot_time()
    load   = psutil.getloadavg()
    return {
        "hostname":  socket.gethostname(),
        "os":        f"{platform.system()} {platform.release()}",
        "cpu_count": psutil.cpu_count(logical=True),
        "uptime_s":  int(uptime),
        "load_avg":  {"1m": round(load[0], 2), "5m": round(load[1], 2), "15m": round(load[2], 2)},
    }


def collect_cpu():
    overall  = psutil.cpu_percent()
    per_core = psutil.cpu_percent(percpu=True)
    procs = []
    for p in psutil.process_iter(["pid", "name", "cpu_percent", "memory_percent", "status"]):
        try:
            procs.append(p.info)
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            pass
    top = sorted(procs, key=lambda x: x["cpu_percent"] or 0, reverse=True)[:8]
    return {"overall": overall, "per_core": per_core, "top_processes": top}


def collect_memory():
    m = psutil.virtual_memory()
    s = psutil.swap_memory()
    return {
        "total": m.total, "used": m.used, "free": m.available, "percent": m.percent,
        "cached": getattr(m, "cached", 0),
        "swap": {"total": s.total, "used": s.used, "free": s.free, "percent": s.percent},
    }


def collect_disk():
    global _prev_disk
    partitions = []
    for part in psutil.disk_partitions(all=False):
        if any(skip in part.mountpoint for skip in ["/snap", "/sys", "/proc", "/dev"]):
            continue
        try:
            u = psutil.disk_usage(part.mountpoint)
            partitions.append({
                "mountpoint": part.mountpoint,
                "total": u.total, "used": u.used, "free": u.free, "percent": u.percent,
            })
        except PermissionError:
            pass

    io  = psutil.disk_io_counters()
    now = time.time()
    elapsed = now - _prev_disk["ts"] or 1
    read_rate  = (io.read_bytes  - _prev_disk["read"])  / elapsed / 1024
    write_rate = (io.write_bytes - _prev_disk["write"]) / elapsed / 1024
    _prev_disk = {"read": io.read_bytes, "write": io.write_bytes, "ts": now}

    return {
        "partitions": partitions,
        "io": {"read_kbps": round(read_rate, 2), "write_kbps": round(write_rate, 2)},
    }


def collect_network():
    global _prev_net
    net = psutil.net_io_counters()
    now = time.time()
    elapsed = now - _prev_net["ts"] or 1
    sent_rate = (net.bytes_sent - _prev_net["sent"]) / elapsed / 1024
    recv_rate = (net.bytes_recv - _prev_net["recv"]) / elapsed / 1024
    _prev_net = {"sent": net.bytes_sent, "recv": net.bytes_recv, "ts": now}

    try:
        conns = psutil.net_connections()
        connections = {
            "established": len([c for c in conns if c.status == "ESTABLISHED"]),
            "listening":   len([c for c in conns if c.status == "LISTEN"]),
            "total":       len(conns),
        }
    except Exception:
        connections = {"established": 0, "listening": 0, "total": 0}

    return {
        "sent_kbps": round(sent_rate, 2),
        "recv_kbps": round(recv_rate, 2),
        "connections": connections,
    }


def get_all_metrics():
    return {
        "system":    collect_system_info(),
        "cpu":       collect_cpu(),
        "memory":    collect_memory(),
        "disk":      collect_disk(),
        "network":   collect_network(),
        "timestamp": time.time(),
    }


@app.get("/health")
def health():
    return {"status": "ok"}


@app.websocket("/ws/metrics")
async def metrics_ws(websocket: WebSocket):
    await websocket.accept()
    psutil.cpu_percent()
    psutil.cpu_percent(percpu=True)
    await asyncio.sleep(0.5)
    try:
        while True:
            await websocket.send_text(json.dumps(get_all_metrics()))
            await asyncio.sleep(2)
    except (WebSocketDisconnect, Exception):
        pass
