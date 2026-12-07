export type ViewId =
  | "overview"
  | "simulation"
  | "physics"
  | "laboratory"
  | "training"
  | "analytics"
  | "manual"
  | "checkpoints"
  | "settings";

export interface PhysicsConfig {
  preset: string;
  gravity_magnitude: number;
  gravity_direction_deg: number;
  wind_speed: number;
  wind_turbulence: number;
  time_scale: number;
  fps: number;
  rocket_mass: number | null;
  rocket_density: number;
  rocket_width: number;
  rocket_height: number;
  initial_vx: number;
  initial_vy: number;
  initial_angle: number;
  initial_angular_vel: number;
  main_thrust: number;
  side_thrust: number;
  thrust_multiplier: number;
  engine_efficiency: number;
  landing_preset: string;
  pad_x: number;
  pad_width: number;
  max_landing_vx: number;
  max_landing_vy: number;
  max_landing_angle: number;
  max_landing_angular_vel: number;
  terrain_roughness: number;
  terrain_height: number;
  terrain_slope: number;
  randomize: boolean;
  gravity_range: number[];
  mass_range: number[];
  thrust_range: number[];
  wind_range: number[];
  turbulence_range: number[];
  randomization_seed: number;
}

export interface WorkerState {
  algorithm: string;
  run_id: string | null;
  status: "idle" | "running" | "paused" | "completed" | "stopped" | "error";
  episode: number;
  target_episodes: number;
  step: number;
  total_steps: number;
  target_steps: number;
  progress_pct: number;
  episode_reward: number;
  custom_score: number;
  moving_avg_reward: number;
  best_reward: number | null;
  epsilon: number | null;
  action: number;
  obs: number[];
  landing_status: string;
  speed: number;
  seed: number;
  device: string;
  elapsed_sec: number;
  eta_sec: number | null;
  error: string | null;
  success_count: number;
  crash_count: number;
  perfect_count: number;
}

export interface AlgorithmInfo {
  id: string;
  name: string;
  short_name: string;
  family: string;
  description: string;
  default_params: Record<string, unknown>;
  worker: WorkerState;
}

export interface OverviewData {
  system: {
    cpu_percent: number;
    memory_percent: number;
    memory_used_gb: number;
    memory_total_gb: number;
    cuda_available: boolean;
    device_name: string;
    active_algorithms: string[];
    active_count: number;
  };
  stats: {
    total_episodes: number;
    total_steps: number;
    total_landings: number;
    total_crashes: number;
    total_perfect: number;
    success_rate: number;
    avg_reward: number;
    best_reward: number;
    avg_duration: number;
    checkpoint_count: number;
  };
  recent_activity: Array<{
    id: number;
    event_type: string;
    algorithm: string | null;
    message: string;
    created_at: string;
  }>;
  workers: Record<string, WorkerState>;
}

export interface ManualState {
  obs: number[];
  step: number;
  action: number;
  done: boolean;
  elapsed_sec: number;
  env_score: number;
  custom_score: number;
  hit_count: number;
  landed: boolean;
  crashed: boolean;
  perfect_landing: boolean;
  outcome: string;
}

export interface CheckpointRecord {
  id: string;
  name: string;
  algorithm: string;
  run_id: string | null;
  path: string;
  format: string;
  seed: number;
  episodes: number;
  steps: number;
  best_reward: number | null;
  eval_score: number | null;
  success_rate: number | null;
  created_at: string;
}
