import { useEffect, useState, useRef } from "react"
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts"

const WS_URL = `ws://${window.location.host}/ws/metrics`

const fmt = (bytes) => {
  if (!bytes) return "0 B"
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1) + " GB"
  if (bytes >= 1048576)    return (bytes / 1048576).toFixed(1)    + " MB"
  return (bytes / 1024).toFixed(1) + " KB"
}

const fmtUptime = (s) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  return `${d}d ${h}h ${m}m`
}

const COLORS = ["#38bdf8","#818cf8","#34d399","#fb923c","#f472b6","#a78bfa","#4ade80","#fbbf24"]

function Card({ title, children, alert }) {
  return (
    <div style={{ background: alert ? "#2d1515" : "#1e293b", border: alert ? "1px solid #ef4444" : "1px solid #334155", borderRadius: 12, padding: 20, marginBottom: 16 }}>
      <h2 style={{ fontSize: 12, color: alert ? "#f87171" : "#94a3b8", marginBottom: 14, textTransform: "uppercase", letterSpacing: 1, display:"flex", alignItems:"center", gap:6 }}>
        {alert && <span>⚠</span>}{title}
      </h2>
      {children}
    </div>
  )
}

function Bar({ value, color = "#38bdf8", height = 8 }) {
  const c = value > 85 ? "#ef4444" : value > 65 ? "#f59e0b" : color
  return (
    <div style={{ background: "#0f172a", borderRadius: 999, height, width: "100%", marginTop: 6 }}>
      <div style={{ width: `${Math.min(value,100)}%`, background: c, height, borderRadius: 999, transition: "width 0.5s" }} />
    </div>
  )
}

function Stat({ label, value, sub }) {
  return (
    <div style={{ background: "#0f172a", borderRadius: 8, padding: "10px 14px" }}>
      <div style={{ fontSize: 11, color: "#64748b", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: "#e2e8f0" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{sub}</div>}
    </div>
  )
}

export default function App() {
  const [metrics, setMetrics]     = useState(null)
  const [cpuHistory, setCpuHist]  = useState([])
  const [netHistory, setNetHist]  = useState([])
  const [diskHistory, setDiskHist]= useState([])
  const [status, setStatus]       = useState("Connecting...")
  const [alerts, setAlerts]       = useState([])
  const wsRef = useRef(null)

  useEffect(() => {
    function connect() {
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws
      ws.onopen = () => setStatus("Live")
      ws.onmessage = (e) => {
        const d = JSON.parse(e.data)
        setMetrics(d)
        const t = new Date().toLocaleTimeString()
        setCpuHist(h => [...h.slice(-25), { t, cpu: d.cpu.overall }])
        setNetHist(h => [...h.slice(-25), { t, sent: d.network.sent_kbps, recv: d.network.recv_kbps }])
        setDiskHist(h => [...h.slice(-25), { t, read: d.disk.io.read_kbps, write: d.disk.io.write_kbps }])

        // Alerts
        const a = []
        if (d.cpu.overall > 80)        a.push(`CPU at ${d.cpu.overall.toFixed(1)}%`)
        if (d.memory.percent > 85)     a.push(`Memory at ${d.memory.percent}%`)
        if (d.disk.partitions[0]?.percent > 85) a.push(`Disk at ${d.disk.partitions[0].percent}%`)
        if (d.memory.swap.percent > 50) a.push(`Swap at ${d.memory.swap.percent}%`)
        setAlerts(a)
      }
      ws.onclose = () => { setStatus("Reconnecting..."); setTimeout(connect, 3000) }
    }
    connect()
    return () => wsRef.current?.close()
  }, [])

  if (!metrics) return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"center", height:"100vh", color:"#64748b", fontSize:16 }}>
      {status}
    </div>
  )

  const { system, cpu, memory, disk, network } = metrics
  const loadColor = (v) => v > system.cpu_count ? "#ef4444" : v > system.cpu_count * 0.7 ? "#f59e0b" : "#34d399"

  return (
    <div style={{ maxWidth: 1140, margin: "0 auto", padding: "20px 16px" }}>

      {/* Header */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700 }}>⚡ SysMon Dashboard</h1>
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{system.hostname} · {system.os} · Up {fmtUptime(system.uptime_s)}</div>
        </div>
        <span style={{ background: status === "Live" ? "#022c22" : "#2d1515", color: status === "Live" ? "#34d399" : "#f87171", padding: "4px 14px", borderRadius: 999, fontSize: 13 }}>
          ● {status}
        </span>
      </div>

      {/* Alert Banner */}
      {alerts.length > 0 && (
        <div style={{ background: "#2d1515", border: "1px solid #ef4444", borderRadius: 10, padding: "12px 16px", marginBottom: 16, fontSize: 13, color: "#fca5a5" }}>
          ⚠ &nbsp;<b>Alerts:</b> {alerts.join("  ·  ")}
        </div>
      )}

      {/* System Stats Row */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(160px,1fr))", gap:10, marginBottom:16 }}>
        <Stat label="CPU Cores" value={system.cpu_count} sub="logical" />
        <Stat label="Load (1m)" value={system.load_avg["1m"]} sub={<span style={{color: loadColor(system.load_avg["1m"])}}>threshold: {system.cpu_count}</span>} />
        <Stat label="Load (5m)"  value={system.load_avg["5m"]} />
        <Stat label="Load (15m)" value={system.load_avg["15m"]} />
        <Stat label="TCP Established" value={network.connections.established} />
        <Stat label="TCP Listening"   value={network.connections.listening} />
      </div>

      {/* CPU Chart */}
      <Card title={`CPU Usage — ${cpu.overall.toFixed(1)}%`} alert={cpu.overall > 80}>
        <ResponsiveContainer width="100%" height={140}>
          <LineChart data={cpuHistory}>
            <XAxis dataKey="t" hide />
            <YAxis domain={[0,100]} tick={{fill:"#64748b", fontSize:10}} />
            <Tooltip contentStyle={{background:"#0f172a", border:"none", color:"#e2e8f0", fontSize:12}} />
            <Line type="monotone" dataKey="cpu" stroke="#38bdf8" dot={false} strokeWidth={2} name="CPU %" />
          </LineChart>
        </ResponsiveContainer>
        <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(72px,1fr))", gap:10, marginTop:14}}>
          {cpu.per_core.map((c,i) => (
            <div key={i} style={{textAlign:"center"}}>
              <div style={{fontSize:11, color:"#64748b"}}>Core {i}</div>
              <div style={{fontSize:15, fontWeight:600}}>{c.toFixed(0)}%</div>
              <Bar value={c} color={COLORS[i % COLORS.length]} />
            </div>
          ))}
        </div>
      </Card>

      {/* Top Processes */}
      <Card title="Top Processes (by CPU)">
        <table style={{width:"100%", borderCollapse:"collapse", fontSize:13}}>
          <thead>
            <tr style={{color:"#64748b"}}>
              <th style={{textAlign:"left", paddingBottom:8, fontWeight:500}}>PID</th>
              <th style={{textAlign:"left", fontWeight:500}}>Name</th>
              <th style={{textAlign:"left", fontWeight:500}}>Status</th>
              <th style={{textAlign:"right", fontWeight:500}}>CPU %</th>
              <th style={{textAlign:"right", fontWeight:500}}>Mem %</th>
            </tr>
          </thead>
          <tbody>
            {cpu.top_processes.map((p,i) => (
              <tr key={i} style={{borderTop:"1px solid #1e3a5f"}}>
                <td style={{padding:"7px 0", color:"#475569"}}>{p.pid}</td>
                <td style={{color:"#e2e8f0"}}>{p.name}</td>
                <td><span style={{fontSize:11, background:"#0f172a", padding:"2px 8px", borderRadius:999, color: p.status==="running"?"#34d399":"#94a3b8"}}>{p.status}</span></td>
                <td style={{textAlign:"right", color: (p.cpu_percent||0) > 50 ? "#f87171" : "#38bdf8", fontWeight:600}}>{(p.cpu_percent||0).toFixed(1)}%</td>
                <td style={{textAlign:"right", color:"#818cf8"}}>{(p.memory_percent||0).toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Memory + Swap */}
      <Card title={`Memory — ${memory.percent}% used`} alert={memory.percent > 85}>
        <div style={{display:"flex", justifyContent:"space-between", fontSize:13, color:"#94a3b8", marginBottom:6}}>
          <span>Used: <b style={{color:"#e2e8f0"}}>{fmt(memory.used)}</b></span>
          <span>Cached: <b style={{color:"#e2e8f0"}}>{fmt(memory.cached)}</b></span>
          <span>Free: <b style={{color:"#e2e8f0"}}>{fmt(memory.free)}</b></span>
          <span>Total: <b style={{color:"#e2e8f0"}}>{fmt(memory.total)}</b></span>
        </div>
        <Bar value={memory.percent} color="#818cf8" height={10} />

        {memory.swap.total > 0 && (
          <div style={{marginTop:14}}>
            <div style={{fontSize:12, color:"#64748b", marginBottom:6}}>SWAP — {memory.swap.percent}% used &nbsp;·&nbsp; {fmt(memory.swap.used)} / {fmt(memory.swap.total)}</div>
            <Bar value={memory.swap.percent} color="#a78bfa" height={6} />
          </div>
        )}
      </Card>

      {/* Disk Usage */}
      <Card title="Disk Usage">
        {disk.partitions.map((d,i) => (
          <div key={i} style={{marginBottom:14}}>
            <div style={{display:"flex", justifyContent:"space-between", fontSize:13}}>
              <span style={{color:"#94a3b8"}}>{d.mountpoint}</span>
              <span>{fmt(d.used)} / {fmt(d.total)} &nbsp;—&nbsp; <b style={{color: d.percent>85?"#ef4444":"#e2e8f0"}}>{d.percent}%</b></span>
            </div>
            <Bar value={d.percent} color="#34d399" />
          </div>
        ))}
        <div style={{marginTop:16, paddingTop:14, borderTop:"1px solid #1e3a5f"}}>
          <div style={{fontSize:12, color:"#64748b", marginBottom:8}}>DISK I/O</div>
          <ResponsiveContainer width="100%" height={120}>
            <LineChart data={diskHistory}>
              <XAxis dataKey="t" hide />
              <YAxis tick={{fill:"#64748b", fontSize:10}} />
              <Tooltip contentStyle={{background:"#0f172a", border:"none", color:"#e2e8f0", fontSize:12}} />
              <Line type="monotone" dataKey="read"  stroke="#34d399" dot={false} strokeWidth={2} name="Read KB/s" />
              <Line type="monotone" dataKey="write" stroke="#f472b6" dot={false} strokeWidth={2} name="Write KB/s" />
            </LineChart>
          </ResponsiveContainer>
          <div style={{display:"flex", gap:20, fontSize:12, color:"#64748b", marginTop:6}}>
            <span>▲ Read: <b style={{color:"#34d399"}}>{disk.io.read_kbps} KB/s</b></span>
            <span>▼ Write: <b style={{color:"#f472b6"}}>{disk.io.write_kbps} KB/s</b></span>
          </div>
        </div>
      </Card>

      {/* Network */}
      <Card title={`Network I/O — ↑ ${network.sent_kbps} KB/s  ↓ ${network.recv_kbps} KB/s`}>
        <ResponsiveContainer width="100%" height={140}>
          <LineChart data={netHistory}>
            <XAxis dataKey="t" hide />
            <YAxis tick={{fill:"#64748b", fontSize:10}} />
            <Tooltip contentStyle={{background:"#0f172a", border:"none", color:"#e2e8f0", fontSize:12}} />
            <Line type="monotone" dataKey="sent" stroke="#fb923c" dot={false} strokeWidth={2} name="Sent KB/s" />
            <Line type="monotone" dataKey="recv" stroke="#38bdf8" dot={false} strokeWidth={2} name="Recv KB/s" />
          </LineChart>
        </ResponsiveContainer>
        <div style={{display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:10, marginTop:14}}>
          <Stat label="Established" value={network.connections.established} sub="TCP connections" />
          <Stat label="Listening"   value={network.connections.listening}   sub="open ports" />
          <Stat label="Total"       value={network.connections.total}       sub="all connections" />
        </div>
      </Card>

    </div>
  )
}
