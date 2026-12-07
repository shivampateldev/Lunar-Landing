import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Atom,
  BarChart3,
  Cpu,
  Database,
  FlaskConical,
  Gamepad2,
  LayoutDashboard,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Settings as SettingsIcon,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import { LanderCanvas } from "./components/LanderCanvas";
import type {
  AlgorithmInfo,
  CheckpointRecord,
  ManualState,
  OverviewData,
  PhysicsConfig,
  ViewId,
  WorkerState,
} from "./types";

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: React.ReactNode }> = [
  { id: "overview", label: "Overview", icon: <LayoutDashboard size={16} /> },
  { id: "simulation", label: "Live Simulation", icon: <Activity size={16} /> },
  { id: "physics", label: "Physics Lab", icon: <Atom size={16} /> },
  { id: "laboratory", label: "Model Laboratory", icon: <FlaskConical size={16} /> },
  { id: "training", label: "Training Center", icon: <Terminal size={16} /> },
  { id: "analytics", label: "Performance Analytics", icon: <BarChart3 size={16} /> },
  { id: "manual", label: "Manual Landing", icon: <Gamepad2 size={16} /> },
  { id: "checkpoints", label: "Model Checkpoints", icon: <Database size={16} /> },
  { id: "settings", label: "Settings", icon: <SettingsIcon size={16} /> },
];

const SIM_ORDER = ["sb3_ppo", "dqn", "sb3_dqn", "q_learning", "reinforce"];

async function api<T>(url: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function App() {
  const [view, setView] = useState<ViewId>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [algorithms, setAlgorithms] = useState<AlgorithmInfo[]>([]);
  const [workers, setWorkers] = useState<Record<string, WorkerState>>({});
  const [cpuPct, setCpuPct] = useState(0);
  const [memPct, setMemPct] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [fullscreenSim, setFullscreenSim] = useState<string | null>(null);
  const [globalFullscreen, setGlobalFullscreen] = useState(false);

  // Laboratory state
  const [selectedAlgo, setSelectedAlgo] = useState("dqn");
  const [customParams, setCustomParams] = useState<Record<string, unknown>>({});
  const [trainSeed, setTrainSeed] = useState(42);
  const [targetSteps, setTargetSteps] = useState(50000);

  // Analytics state
  const [comparison, setComparison] = useState<Array<Record<string, unknown>>>([]);
  const [evalBusy, setEvalBusy] = useState(false);

  // Checkpoints state
  const [checkpoints, setCheckpoints] = useState<CheckpointRecord[]>([]);

  // Manual Landing state
  const [manual, setManual] = useState<ManualState | null>(null);
  const manualContainerRef = useRef<HTMLDivElement | null>(null);

  // Settings state
  const [settings, setSettings] = useState<Record<string, unknown>>({});

  // Physics Lab state
  const [physics, setPhysics] = useState<PhysicsConfig | null>(null);
  const [showOverlay, setShowOverlay] = useState(true);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [ov, algos, ckpts, comp, sett, phys] = await Promise.all([
        api<OverviewData>("/api/overview"),
        api<AlgorithmInfo[]>("/api/algorithms"),
        api<CheckpointRecord[]>("/api/checkpoints"),
        api<Array<Record<string, unknown>>>("/api/analytics/comparison"),
        api<Record<string, unknown>>("/api/settings"),
        api<PhysicsConfig>("/api/physics/config"),
      ]);
      setOverview(ov);
      setAlgorithms(algos);
      setWorkers(ov.workers);
      setCheckpoints(ckpts);
      setComparison(comp);
      setSettings(sett);
      setPhysics((prev) => prev ?? phys);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    refreshAll();
    const timer = setInterval(refreshAll, 5000);
    return () => clearInterval(timer);
  }, [refreshAll]);

  // WebSocket live telemetry
  useEffect(() => {
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${window.location.host}/ws/telemetry`);
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.workers) setWorkers(data.workers);
        if (typeof data.cpu_percent === "number") setCpuPct(data.cpu_percent);
        if (typeof data.memory_percent === "number") setMemPct(data.memory_percent);
      } catch {
        // ignore malformed frame
      }
    };
    return () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      } else if (ws.readyState === WebSocket.CONNECTING) {
        ws.onopen = () => ws.close();
      }
    };
  }, []);

  // Sync lab params when algorithm changes
  useEffect(() => {
    const found = algorithms.find((a) => a.id === selectedAlgo);
    if (found) setCustomParams(found.default_params);
  }, [selectedAlgo, algorithms]);

  // Manual Landing keyboard controls
  useEffect(() => {
    if (view !== "manual") return;
    api<ManualState>("/api/manual/state").then(setManual).catch(() => {});

    const onKeyDown = async (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === "r" || e.key === "R") {
        const st = await api<ManualState>("/api/manual/reset", {
          method: "POST",
          body: JSON.stringify({}),
        });
        setManual(st);
        return;
      }
      if (e.key === "Escape" && document.fullscreenElement) {
        document.exitFullscreen();
        return;
      }
      let action = 0;
      if (e.key === "ArrowLeft") action = 1;
      else if (e.key === "ArrowUp") action = 2;
      else if (e.key === "ArrowRight") action = 3;
      else if (e.key === " ") action = 0;
      else return;

      const st = await api<ManualState>("/api/manual/step", {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      setManual(st);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view]);

  const startAlgo = async (algo: string, params?: Record<string, unknown>) => {
    try {
      await api("/api/training/start", {
        method: "POST",
        body: JSON.stringify({
          algorithm: algo,
          params: params || undefined,
          seed: trainSeed,
          target_steps: targetSteps,
        }),
      });
      notify(`Started ${algo}`);
      refreshAll();
    } catch (err) {
      notify(`Error: ${(err as Error).message}`);
    }
  };

  const controlAlgo = async (algo: string, action: "pause" | "resume" | "stop") => {
    await api(`/api/training/${action}`, {
      method: "POST",
      body: JSON.stringify({ algorithm: algo }),
    });
    refreshAll();
  };

  const controlAll = async (action: "start-all" | "pause-all" | "resume-all" | "stop-all") => {
    await api(`/api/training/${action}`, { method: "POST" });
    notify(`Executed ${action}`);
    refreshAll();
  };

  const saveCheckpoint = async (algo: string) => {
    try {
      await api("/api/checkpoints/save", {
        method: "POST",
        body: JSON.stringify({ algorithm: algo }),
      });
      notify(`Checkpoint saved for ${algo}`);
      refreshAll();
    } catch (err) {
      notify(`Error: ${(err as Error).message}`);
    }
  };

  const runEval = async (algo: string) => {
    setEvalBusy(true);
    try {
      await api("/api/evaluate", {
        method: "POST",
        body: JSON.stringify({ algorithm: algo, seeds: [1000, 1001, 1002, 1003, 1004] }),
      });
      notify(`Evaluation completed for ${algo}`);
      refreshAll();
    } catch (err) {
      notify(`Eval error: ${(err as Error).message}`);
    } finally {
      setEvalBusy(false);
    }
  };

  const exportCsv = () => {
    const headers = ["algorithm", "avg_reward", "success_rate", "crash_rate", "avg_steps", "total_runs"];
    const lines = [headers.join(",")];
    for (const row of comparison) {
      lines.push(headers.map((h) => String(row[h] ?? "")).join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lunarlander_comparison.csv";
    a.click();
  };

  return (
    <div className="app-shell">
      {!globalFullscreen && (
        <aside className={`sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
          <div className="sidebar-header">
            {!sidebarCollapsed && <span className="brand">LUNAR LANDER RL</span>}
            <button
              className="btn"
              style={{ padding: "4px 6px" }}
              onClick={() => setSidebarCollapsed((c) => !c)}
              title="Toggle sidebar"
            >
              {sidebarCollapsed ? "»" : "«"}
            </button>
          </div>
          <nav className="nav-list">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                className={`nav-item ${view === item.id ? "active" : ""}`}
                onClick={() => setView(item.id)}
              >
                {item.icon}
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            ))}
          </nav>
        </aside>
      )}

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            {NAV_ITEMS.find((n) => n.id === view)?.label}
          </div>
          <div className="topbar-telemetry">
            <span>
              <Cpu size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />
              CPU {cpuPct.toFixed(0)}%
            </span>
            <span>MEM {memPct.toFixed(0)}%</span>
            <span>
              {overview?.system.cuda_available
                ? `GPU: ${overview.system.device_name}`
                : "Device: CPU"}
            </span>
            <span>Active: {overview?.system.active_count ?? 0}</span>
          </div>
        </header>

        {toast && (
          <div
            style={{
              position: "fixed",
              bottom: 20,
              right: 20,
              background: "#131c2e",
              border: "1px solid #22d3ee",
              color: "#f8fafc",
              padding: "10px 16px",
              borderRadius: 6,
              zIndex: 9999,
            }}
          >
            {toast}
          </div>
        )}

        <main className="content">
          {view === "overview" && (
            <>
              <div className="grid-4">
                <div className="stat-box">
                  <div className="stat-label">Total Episodes</div>
                  <div className="stat-value">{overview?.stats.total_episodes ?? 0}</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Total Env Steps</div>
                  <div className="stat-value">{overview?.stats.total_steps.toLocaleString() ?? 0}</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Success Rate</div>
                  <div className="stat-value" style={{ color: "var(--status-green)" }}>
                    {((overview?.stats.success_rate ?? 0) * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Saved Checkpoints</div>
                  <div className="stat-value">{overview?.stats.checkpoint_count ?? 0}</div>
                </div>
              </div>

              <div className="grid-4">
                <div className="stat-box">
                  <div className="stat-label">Successful Landings</div>
                  <div className="stat-value" style={{ color: "var(--status-green)" }}>
                    {overview?.stats.total_landings ?? 0}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Crashes</div>
                  <div className="stat-value" style={{ color: "var(--status-red)" }}>
                    {overview?.stats.total_crashes ?? 0}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Avg Episode Reward</div>
                  <div className="stat-value">{(overview?.stats.avg_reward ?? 0).toFixed(1)}</div>
                </div>
                <div className="stat-box">
                  <div className="stat-label">Best Episode Reward</div>
                  <div className="stat-value" style={{ color: "var(--accent-cyan)" }}>
                    {(overview?.stats.best_reward ?? 0).toFixed(1)}
                  </div>
                </div>
              </div>

              <div className="panel">
                <div className="panel-header">
                  <span className="panel-title">Recent Control Room Activity</span>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Algorithm</th>
                      <th>Message</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(overview?.recent_activity ?? []).slice(0, 12).map((act) => (
                      <tr key={act.id}>
                        <td>{act.event_type}</td>
                        <td>{act.algorithm ?? "system"}</td>
                        <td>{act.message}</td>
                        <td style={{ color: "var(--text-muted)" }}>
                          {new Date(act.created_at).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                    {(overview?.recent_activity ?? []).length === 0 && (
                      <tr>
                        <td colSpan={4} style={{ color: "var(--text-muted)" }}>
                          No recorded activity yet. Start training an agent to see live events.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {view === "simulation" && (
            <>
              <div className="panel" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <button className="btn btn-primary" onClick={() => controlAll("start-all")}>
                  <Play size={14} /> Run All Models
                </button>
                <button className="btn" onClick={() => controlAll("pause-all")}>
                  <Pause size={14} /> Pause All
                </button>
                <button className="btn btn-success" onClick={() => controlAll("resume-all")}>
                  <Play size={14} /> Resume All
                </button>
                <button className="btn btn-danger" onClick={() => controlAll("stop-all")}>
                  <Square size={14} /> Stop All
                </button>
                <button
                  className="btn"
                  onClick={() => setShowOverlay((o) => !o)}
                >
                  {showOverlay ? "Hide Physics Overlay" : "Show Physics Overlay"}
                </button>
                <button
                  className="btn"
                  style={{ marginLeft: "auto" }}
                  onClick={() => setGlobalFullscreen((f) => !f)}
                >
                  {globalFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  {globalFullscreen ? "Exit Fullscreen" : "Global Fullscreen"}
                </button>
              </div>

              <div className={fullscreenSim ? "grid-1" : "grid-3"}>
                {SIM_ORDER.filter((id) => !fullscreenSim || fullscreenSim === id).map((algoId) => {
                  const w = workers[algoId];
                  const meta = algorithms.find((a) => a.id === algoId);
                  return (
                    <div key={algoId} className="panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong>{meta?.short_name ?? algoId}</strong>
                        <span className={`badge badge-${w?.status ?? "idle"}`}>{w?.status ?? "idle"}</span>
                      </div>

                      <LanderCanvas
                        obs={w?.obs ?? [0, 0.8, 0, 0, 0, 0, 0, 0]}
                        action={w?.action ?? 0}
                        status={w?.landing_status ?? "airborne"}
                        width={fullscreenSim ? 900 : 380}
                        height={fullscreenSim ? 480 : 220}
                        label={`EP ${w?.episode ?? 0} | ${w?.landing_status ?? "idle"}`}
                        showOverlay={showOverlay}
                      />

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-secondary)" }}>
                        <span>Reward: {(w?.episode_reward ?? 0).toFixed(1)}</span>
                        <span>Steps: {w?.step ?? 0}</span>
                        <span>Avg50: {(w?.moving_avg_reward ?? 0).toFixed(1)}</span>
                      </div>

                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {w?.status !== "running" ? (
                          <button className="btn btn-primary" onClick={() => startAlgo(algoId)}>
                            <Play size={12} /> Run
                          </button>
                        ) : (
                          <button className="btn" onClick={() => controlAlgo(algoId, "pause")}>
                            <Pause size={12} /> Pause
                          </button>
                        )}
                        {w?.status === "paused" && (
                          <button className="btn btn-success" onClick={() => controlAlgo(algoId, "resume")}>
                            Resume
                          </button>
                        )}
                        <button className="btn btn-danger" onClick={() => controlAlgo(algoId, "stop")}>
                          <Square size={12} /> Stop
                        </button>
                        <button
                          className="btn"
                          style={{ marginLeft: "auto" }}
                          onClick={() => setFullscreenSim((cur) => (cur === algoId ? null : algoId))}
                        >
                          {fullscreenSim === algoId ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {view === "physics" && physics && (
            <div className="grid-2">
              <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="panel-header">
                  <span className="panel-title">Lunar & Planetary Environment</span>
                </div>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Gravity Preset
                  <select
                    value={physics.preset}
                    onChange={(e) => {
                      const p = e.target.value;
                      const gMap: Record<string, number> = {
                        moon: 1.62,
                        mars: 3.71,
                        earth: 9.81,
                        low_gravity: 0.5,
                        zero_gravity: 0.0,
                        extreme_gravity: 15.0,
                        standard: 10.0,
                      };
                      setPhysics((prev) =>
                        prev ? { ...prev, preset: p, gravity_magnitude: gMap[p] ?? prev.gravity_magnitude } : prev
                      );
                    }}
                  >
                    <option value="standard">Standard Gymnasium (10.0 m/s²)</option>
                    <option value="moon">Moon (1.62 m/s²)</option>
                    <option value="mars">Mars (3.71 m/s²)</option>
                    <option value="earth">Earth (9.81 m/s²)</option>
                    <option value="low_gravity">Low Gravity (0.5 m/s²)</option>
                    <option value="zero_gravity">Zero Gravity (0.0 m/s²)</option>
                    <option value="extreme_gravity">Extreme Gravity (15.0 m/s²)</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Gravity (m/s²): {physics.gravity_magnitude.toFixed(2)}
                  <input
                    type="range"
                    min={0}
                    max={25}
                    step={0.01}
                    value={physics.gravity_magnitude}
                    onChange={(e) =>
                      setPhysics((prev) =>
                        prev ? { ...prev, preset: "custom", gravity_magnitude: Number(e.target.value) } : prev
                      )
                    }
                  />
                </label>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Wind Speed
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={physics.wind_speed}
                    onChange={(e) =>
                      setPhysics((prev) => (prev ? { ...prev, wind_speed: Number(e.target.value) } : prev))
                    }
                  />
                </label>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Wind Turbulence
                  <input
                    type="number"
                    min={0}
                    max={5}
                    step={0.1}
                    value={physics.wind_turbulence}
                    onChange={(e) =>
                      setPhysics((prev) => (prev ? { ...prev, wind_turbulence: Number(e.target.value) } : prev))
                    }
                  />
                </label>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Domain Randomization
                  <input
                    type="checkbox"
                    checked={physics.randomize}
                    onChange={(e) =>
                      setPhysics((prev) => (prev ? { ...prev, randomize: e.target.checked } : prev))
                    }
                  />
                </label>
              </div>

              <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="panel-title">Rocket, Engine & Landing Zone</div>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Rocket Mass (kg, blank=default)
                  <input
                    type="number"
                    min={0.5}
                    max={50}
                    step={0.5}
                    value={physics.rocket_mass ?? ""}
                    placeholder="4.82"
                    onChange={(e) =>
                      setPhysics((prev) =>
                        prev
                          ? { ...prev, rocket_mass: e.target.value === "" ? null : Number(e.target.value) }
                          : prev
                      )
                    }
                  />
                </label>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Main Engine Thrust
                  <input
                    type="number"
                    min={1}
                    max={60}
                    step={0.5}
                    value={physics.main_thrust}
                    onChange={(e) =>
                      setPhysics((prev) => (prev ? { ...prev, main_thrust: Number(e.target.value) } : prev))
                    }
                  />
                </label>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Side Engine Thrust
                  <input
                    type="number"
                    min={0.1}
                    max={10}
                    step={0.1}
                    value={physics.side_thrust}
                    onChange={(e) =>
                      setPhysics((prev) => (prev ? { ...prev, side_thrust: Number(e.target.value) } : prev))
                    }
                  />
                </label>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  Landing Pad Width
                  <input
                    type="number"
                    min={0.1}
                    max={1.2}
                    step={0.05}
                    value={physics.pad_width}
                    onChange={(e) =>
                      setPhysics((prev) => (prev ? { ...prev, pad_width: Number(e.target.value) } : prev))
                    }
                  />
                </label>
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button
                    className="btn btn-primary"
                    onClick={async () => {
                      const saved = await api<PhysicsConfig>("/api/physics/config", {
                        method: "PUT",
                        body: JSON.stringify(physics),
                      });
                      setPhysics(saved);
                      notify("Physics configuration saved & applied");
                    }}
                  >
                    <Save size={14} /> Apply Physics Config
                  </button>
                </div>
              </div>
            </div>
          )}

          {view === "laboratory" && (
            <div className="grid-2">
              <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="panel-title">Available RL Algorithms</div>
                {algorithms.map((algo) => (
                  <div
                    key={algo.id}
                    onClick={() => setSelectedAlgo(algo.id)}
                    style={{
                      padding: 12,
                      borderRadius: 6,
                      border: `1px solid ${selectedAlgo === algo.id ? "var(--accent-cyan)" : "var(--border)"}`,
                      background: "var(--bg-elevated)",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong>{algo.name}</strong>
                      <span className={`badge badge-${algo.worker.status}`}>{algo.worker.status}</span>
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4 }}>
                      {algo.description}
                    </div>
                  </div>
                ))}
              </div>

              <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="panel-header">
                  <span className="panel-title">Configuration: {selectedAlgo}</span>
                  <button
                    className="btn"
                    onClick={() => {
                      const found = algorithms.find((a) => a.id === selectedAlgo);
                      if (found) setCustomParams(found.default_params);
                    }}
                  >
                    <RotateCcw size={12} /> Reset Defaults
                  </button>
                </div>
                <div className="grid-2">
                  <label>
                    Seed
                    <input
                      type="number"
                      value={trainSeed}
                      onChange={(e) => setTrainSeed(Number(e.target.value))}
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                  <label>
                    Target Steps
                    <input
                      type="number"
                      value={targetSteps}
                      onChange={(e) => setTargetSteps(Number(e.target.value))}
                      style={{ width: "100%", marginTop: 4 }}
                    />
                  </label>
                </div>
                <div style={{ maxHeight: 280, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
                  {Object.entries(customParams).map(([k, v]) => (
                    <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "var(--text-secondary)" }}>{k}</span>
                      <input
                        value={typeof v === "object" ? JSON.stringify(v) : String(v)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const num = Number(raw);
                          setCustomParams((prev) => ({
                            ...prev,
                            [k]: !Number.isNaN(num) && raw.trim() !== "" ? num : raw,
                          }));
                        }}
                        style={{ width: 180 }}
                      />
                    </div>
                  ))}
                </div>
                <button className="btn btn-primary" onClick={() => startAlgo(selectedAlgo, customParams)}>
                  <Play size={14} /> Launch Training with Configuration
                </button>
              </div>
            </div>
          )}

          {view === "training" && (
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Training Orchestration</span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn btn-primary" onClick={() => controlAll("start-all")}>Start All</button>
                  <button className="btn" onClick={() => controlAll("pause-all")}>Pause All</button>
                  <button className="btn btn-danger" onClick={() => controlAll("stop-all")}>Stop All</button>
                </div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Algorithm</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Episodes</th>
                    <th>Steps</th>
                    <th>Avg50 Reward</th>
                    <th>Best</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {SIM_ORDER.map((algoId) => {
                    const w = workers[algoId];
                    return (
                      <tr key={algoId}>
                        <td><strong>{algoId}</strong></td>
                        <td><span className={`badge badge-${w?.status ?? "idle"}`}>{w?.status ?? "idle"}</span></td>
                        <td>{(w?.progress_pct ?? 0).toFixed(1)}%</td>
                        <td>{w?.episode ?? 0}</td>
                        <td>{(w?.total_steps ?? 0).toLocaleString()}</td>
                        <td>{(w?.moving_avg_reward ?? 0).toFixed(1)}</td>
                        <td>{w?.best_reward !== null && w?.best_reward !== undefined ? w.best_reward.toFixed(1) : "—"}</td>
                        <td style={{ display: "flex", gap: 6 }}>
                          <button className="btn btn-primary" onClick={() => startAlgo(algoId)}>Start</button>
                          <button className="btn" onClick={() => controlAlgo(algoId, "pause")}>Pause</button>
                          <button className="btn btn-danger" onClick={() => controlAlgo(algoId, "stop")}>Stop</button>
                          <button className="btn" onClick={() => saveCheckpoint(algoId)}><Save size={12} /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {view === "analytics" && (
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Model Comparison (Real Experiment & Evaluation Data)</span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn" onClick={exportCsv}>Export CSV</button>
                  {SIM_ORDER.map((a) => (
                    <button key={a} className="btn btn-primary" disabled={evalBusy} onClick={() => runEval(a)}>
                      Eval {a}
                    </button>
                  ))}
                </div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Algorithm</th>
                    <th>Avg Reward</th>
                    <th>Success Rate</th>
                    <th>Crash Rate</th>
                    <th>Avg Steps</th>
                    <th>Total Runs</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map((row) => (
                    <tr key={String(row.algorithm)}>
                      <td><strong>{String(row.name)}</strong></td>
                      <td>{row.avg_reward !== null && row.avg_reward !== undefined ? Number(row.avg_reward).toFixed(2) : "—"}</td>
                      <td>{row.success_rate !== null && row.success_rate !== undefined ? `${(Number(row.success_rate) * 100).toFixed(1)}%` : "—"}</td>
                      <td>{row.crash_rate !== null && row.crash_rate !== undefined ? `${(Number(row.crash_rate) * 100).toFixed(1)}%` : "—"}</td>
                      <td>{row.avg_steps !== null && row.avg_steps !== undefined ? Number(row.avg_steps).toFixed(1) : "—"}</td>
                      <td>{String(row.total_runs ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view === "manual" && (
            <div ref={manualContainerRef} className="grid-2">
              <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="panel-header">
                  <span className="panel-title">Manual Rocket Control (LunarLander-v3)</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      className="btn btn-primary"
                      onClick={async () => {
                        const st = await api<ManualState>("/api/manual/reset", {
                          method: "POST",
                          body: JSON.stringify({}),
                        });
                        setManual(st);
                      }}
                    >
                      <RotateCcw size={12} /> Restart (R)
                    </button>
                    <button
                      className="btn"
                      onClick={() => manualContainerRef.current?.requestFullscreen()}
                    >
                      <Maximize2 size={12} /> Fullscreen
                    </button>
                  </div>
                </div>
                <LanderCanvas
                  obs={manual?.obs ?? [0, 0.8, 0, 0, 0, 0, 0, 0]}
                  action={manual?.action ?? 0}
                  status={manual?.outcome ?? "airborne"}
                  width={560}
                  height={360}
                  label={`SCORE: ${(manual?.custom_score ?? 0).toFixed(1)}`}
                />
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  Controls: <strong>↑</strong> Main Engine | <strong>←</strong> Left Engine | <strong>→</strong> Right Engine | <strong>Space</strong> Coast | <strong>R</strong> Restart
                </div>
              </div>

              <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="panel-title">Flight Telemetry & Event Scoring</div>
                <div className="grid-2">
                  <div className="stat-box">
                    <div className="stat-label">Custom Event Score</div>
                    <div className="stat-value" style={{ color: "var(--accent-cyan)" }}>
                      {(manual?.custom_score ?? 0).toFixed(1)}
                    </div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Env Reward</div>
                    <div className="stat-value">{(manual?.env_score ?? 0).toFixed(1)}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Horizontal Vel (vx)</div>
                    <div className="stat-value">{(manual?.obs[2] ?? 0).toFixed(3)}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Vertical Vel (vy)</div>
                    <div className="stat-value">{(manual?.obs[3] ?? 0).toFixed(3)}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Tilt Angle</div>
                    <div className="stat-value">{(manual?.obs[4] ?? 0).toFixed(3)} rad</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-label">Status</div>
                    <div className="stat-value" style={{ fontSize: 15, textTransform: "uppercase" }}>
                      {manual?.perfect_landing
                        ? "PERFECT LANDING (+3)"
                        : manual?.landed
                        ? "LANDED (+1)"
                        : manual?.crashed
                        ? "CRASHED (-2)"
                        : "AIRBORNE"}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {view === "checkpoints" && (
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Saved Model Checkpoints</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Algorithm</th>
                    <th>Format</th>
                    <th>Episodes</th>
                    <th>Steps</th>
                    <th>Best Reward</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {checkpoints.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.name}</strong></td>
                      <td>{c.algorithm}</td>
                      <td>.{c.format}</td>
                      <td>{c.episodes}</td>
                      <td>{c.steps.toLocaleString()}</td>
                      <td>{c.best_reward !== null ? c.best_reward.toFixed(1) : "—"}</td>
                      <td>
                        <button
                          className="btn btn-danger"
                          onClick={async () => {
                            await api(`/api/checkpoints/${c.id}`, { method: "DELETE" });
                            notify(`Deleted ${c.name}`);
                            refreshAll();
                          }}
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                  {checkpoints.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ color: "var(--text-muted)" }}>
                        No checkpoints saved yet. Save a checkpoint from Training Center.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {view === "settings" && (
            <div className="panel" style={{ maxWidth: 640, display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="panel-title">Control Center Settings</div>
              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                Max Concurrent Workers
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={Number(settings.max_concurrent_workers ?? 5)}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, max_concurrent_workers: Number(e.target.value) }))
                  }
                />
              </label>
              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                Default Random Seed
                <input
                  type="number"
                  value={Number(settings.default_seed ?? 42)}
                  onChange={(e) => setSettings((s) => ({ ...s, default_seed: Number(e.target.value) }))}
                />
              </label>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  await api("/api/settings", {
                    method: "PUT",
                    body: JSON.stringify(settings),
                  });
                  notify("Settings saved");
                }}
              >
                Save Settings
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
