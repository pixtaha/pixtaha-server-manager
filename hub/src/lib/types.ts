export type Status = "critical" | "warning" | "offline" | "healthy";
export type Env = "production" | "demo" | "dev";

export const STATUS_ORDER: Record<Status, number> = { critical: 0, warning: 1, offline: 2, healthy: 3 };
export const STATUS_LABEL: Record<Status, string> = {
  critical: "Critical",
  warning: "Warning",
  offline: "Offline",
  healthy: "Healthy",
};

/** One row of the Fleet overview. Built from the latest payload v1 of each server. */
export interface ServerSummary {
  hostname: string;
  client: string;
  env: Env;
  status: Status;
  /** Short reason shown under the status pill, e.g. "Firewall inactive". */
  note: string;
  cpuPct: number | null;
  ramPct: number | null;
  diskPct: number | null;
  /** Workload chips, e.g. "5 n8n", "Supabase", "Python ×2". */
  workloads: string[];
  alertsCritical: number;
  alertsWarning: number;
  containersUp: number;
  containersTotal: number;
  /** ISO timestamp of the last report or heartbeat. */
  lastSeenAt: string;
  /** Newest stored report (daily or refresh); the live poll refreshes the page when it changes. */
  lastReportAt?: string | null;
  /** True when the numbers come from the live channel (collector 1.2.0+), not the last report. */
  live?: boolean;
}

/** Live snapshot pushed every 5 seconds by collector 1.2.0+ (public.sm_live). */
export interface LiveSnapshot {
  collector?: string;
  cpu?: number | null;
  ram?: number | null;
  ram_mb?: number | null;
  ram_total_mb?: number | null;
  swap_mb?: number | null;
  disk?: number | null;
  disk_gb?: number | null;
  disk_total_gb?: number | null;
  load1?: number | null;
  cores?: number | null;
  boot_at?: string | null;
  running?: number | null;
  total?: number | null;
  containers?: { n: string; s: string }[];
}

/** 5-minute bucket of the live channel, last 24 hours. */
export interface LivePoint {
  at: string;
  cpu: number | null;
  ram: number | null;
  disk: number | null;
}

export interface LiveState {
  hostname: string;
  live: LiveSnapshot | null;
  live_at: string | null;
  last_heartbeat_at: string | null;
  last_report_at: string | null;
  recheck_requested_at: string | null;
  points?: LivePoint[];
}

export interface FleetSnapshot {
  generatedAt: string;
  sample: boolean;
  servers: ServerSummary[];
}

/* ------------------------------------------------------------------ */
/* Server detail. Mirrors docs/report/payload-v1.md (snake_case keys,   */
/* so a stored payload maps 1:1). Every block is optional: a section    */
/* renders only when the server has that workload.                      */
/* ------------------------------------------------------------------ */

/** Severity / status values used across payload v1. */
export type Severity = "healthy" | "info" | "warning" | "critical" | "offline" | "unknown";

export interface ReportMeta {
  id: string;
  type: "daily" | "heartbeat";
  generated_at: string;
  period_start: string;
  period_end: string;
  collector_version: string;
}

export interface ServerInfo {
  hostname: string;
  client: string;
  env: Env;
  cores: number;
  ram_total_mb: number;
  disk_total_gb: number;
  os: string;
  kernel?: string;
  public_ip?: string | null;
  uptime_seconds: number;
  /** Hub addition: newest sign of life (live push every 5 s, heartbeat every 5 min). */
  last_heartbeat_at: string;
}

export interface StatusCounts {
  overall: Severity;
  critical: number;
  warning: number;
  info: number;
}

export interface Kpis {
  cpu_avg_pct: number | null;
  cpu_peak_pct: number | null;
  cpu_peak_at: string | null;
  /** 24 hourly values, oldest first. `null` = no data for that hour. */
  cpu_hourly_pct: (number | null)[];
  /** Optional, hub charts: 24 hourly RAM used %, oldest first. */
  ram_hourly_pct?: (number | null)[];
  /** Optional, hub charts: 24 hourly disk used %, oldest first. */
  disk_hourly_pct?: (number | null)[];
  ram_used_mb: number | null;
  ram_peak_pct?: number | null;
  disk_used_pct: number | null;
  disk_used_gb: number | null;
  /** `null` = no growth trend yet. */
  disk_days_until_full: number | null;
}

export interface AttentionItem {
  /** Check id from payload v1, e.g. `security.firewall`. */
  id: string;
  severity: Severity;
  title: string;
  impact: string;
  action: string;
  /** Hub addition: issue key (stable attention `key`, or id|title for older payloads). */
  key?: string;
  /** Hub addition: Taha accepted this risk; it no longer sets the server status. */
  accepted?: { at: string; note: string | null; by: string | null } | null;
}

export type ChangeType = "container_added" | "container_removed" | "image_changed" | "port_opened" | "port_closed" | "config_changed" | "reboot";

export interface ChangeItem {
  type: ChangeType;
  entity: string;
  from: string | null;
  to: string | null;
  at: string;
}

export interface ContainerPort {
  port: number;
  /** `0.0.0.0` = published on every interface, `127.0.0.1` = local only. */
  bind: string;
  public: boolean;
}

export interface ContainerItem {
  name: string;
  image: string;
  /** `null` = no tag (treated like "latest"). */
  tag: string | null;
  pinned: boolean;
  status: Severity;
  /** Docker state: running, restarting, exited, paused. */
  state: string;
  restarts_24h: number;
  oom_kills_24h: number;
  cpu_pct: number | null;
  mem_mb: number | null;
  /** `null` = no memory limit. */
  mem_limit_mb: number | null;
  ports: ContainerPort[];
  issue?: string;
}

export interface ContainersBlock {
  running: number;
  total: number;
  restarts_24h: number;
  oom_kills_24h: number;
  unpinned_images: number;
  missing_memory_limit: number;
  /** Full list when total <= 20, otherwise only containers with issues. */
  items: ContainerItem[];
}

export interface N8nInstance {
  name: string;
  container: string;
  /** `null` = not detected. */
  version: string | null;
  pinned: boolean;
  status: Severity;
  /** Counts are `null` when the collector cannot read them (n8n on Postgres). */
  workflows_active: number | null;
  workflows_total: number | null;
  executions_ok_24h: number | null;
  executions_failed_24h: number | null;
  db_type: "sqlite" | "postgresdb";
  db_size_mb: number | null;
  db_growth_mb_24h: number | null;
  mem_limit_mb: number | null;
  telegram_webhooks: { bot: string; ok: boolean }[];
  schedules_missed_24h: number | null;
  dead_host_nodes: number | null;
  /** Collector note, e.g. "Postgres: counts need DB access". */
  note?: string | null;
}

export interface ScriptItem {
  name: string;
  kind: "cron" | "python" | "shell";
  schedule: string | null;
  last_run_at: string | null;
  last_result: "ok" | "failed" | null;
  duration_s: number | null;
  status: Severity;
}

export interface ServiceItem {
  name: string;
  kind: "systemd" | "api" | "model" | "container";
  status: Severity;
  state: string;
  user: string | null;
  port: number | null;
  public: boolean;
  latency_ms: number | null;
}

export interface DatabaseItem {
  name: string;
  engine: "Postgres" | "Supabase" | "Redis" | "SQLite" | "MySQL";
  version: string | null;
  status: Severity;
  size_mb: number | null;
  growth_mb_24h: number | null;
  connections: number | null;
  max_connections: number | null;
  last_backup_at: string | null;
}

export interface DomainItem {
  domain: string;
  server: "nginx" | "caddy" | "traefik";
  resolves_to: string | null;
  resolves_ok: boolean;
  https_ok: boolean;
  cert_days_left: number | null;
  renewal_ok: boolean | null;
}

export interface PublicPort {
  port: number;
  proto: "tcp" | "udp";
  bind: string;
  owner: string;
  is_database: boolean;
}

export interface SecurityBlock {
  ssh_password_auth: boolean;
  ssh_root_login: "no" | "prohibit-password" | "without-password" | "yes";
  failed_logins_24h: number | null;
  firewall_active: boolean;
  unknown_login_ips: string[];
  tmp_executables: number;
  pending_security_updates: number | null;
  reboot_required: boolean;
  public_ports: PublicPort[];
}

export interface BackupItem {
  name: string;
  kind: "folder" | "job";
  last_at: string | null;
  size_mb: number | null;
  status: Severity;
}

/** One Supabase project watched by the keep-alive script (collector 1.3.0+, payload `blocks.supabase_projects`). */
export interface SupabaseProject {
  name: string;
  kind: "cloud" | "self-hosted";
  /** What the keep-alive saw on its last run. */
  state: "ok" | "paused" | "error";
  /** `unknown` when the keep-alive has not run for over 13 hours. */
  status: Severity;
  /** Keep-alive rows written in the last 7 days (null when unreachable). */
  pings_7d: number | null;
  /** Public API reachable with the project's publishable key; `off` = no key saved. */
  api: "ok" | "fail" | "off";
  last_backup_at: string | null;
  last_backup_mb: number | null;
  backup_status: Severity;
  backups: number | null;
}

export interface SupabaseBlock {
  checked_at: string | null;
  stale: boolean;
  projects: SupabaseProject[];
}

/** Supabase page: every server that runs the keep-alive, with its projects. */
export interface SupabaseSnapshot {
  generatedAt: string;
  sample: boolean;
  servers: { hostname: string; client: string; reportAt: string | null; block: SupabaseBlock }[];
}

export interface DetailBlocks {
  containers?: ContainersBlock;
  n8n?: { instances: N8nInstance[] };
  scripts?: ScriptItem[];
  services?: ServiceItem[];
  systemd_units?: { running: number; failed: number };
  databases?: DatabaseItem[];
  domains?: DomainItem[];
  security?: SecurityBlock;
  backups?: BackupItem[];
  supabase_projects?: SupabaseBlock;
}

/** The latest payload v1 for one server, as the hub stores it. */
export interface ServerDetail {
  schema_version: "1.0";
  report: ReportMeta;
  server: ServerInfo;
  status: StatusCounts;
  kpis: Kpis;
  attention: AttentionItem[];
  changes: ChangeItem[];
  blocks: DetailBlocks;
  /** Hub addition: fleet status (adds `offline` when heartbeats stop). */
  hub_status: Status;
  /** Hub addition: live channel state at render time (collector 1.2.0+), polled again in the browser. */
  live?: LiveState | null;
  sample?: boolean;
}

/* ------------------------------------------------------------------ */
/* Alerts center                                                       */
/* ------------------------------------------------------------------ */

export type AlertState = "open" | "acknowledged" | "resolved";

/** A check from payload v1 "Checks that produce attention[]", with the copy used when its alerts are grouped. */
export interface AlertCheck {
  id: string;
  name: string;
  /** Detail line shown on a grouped row, e.g. "Image can change on restart". */
  summary: string;
}

/** One alert on one server. The hub groups open duplicates of the same check across servers. */
export interface AlertItem {
  id: string;
  check_id: string;
  severity: Status;
  hostname: string;
  /** Server-specific detail, e.g. "supabase-pooler 5432, 6543 on 0.0.0.0". */
  detail: string;
  first_seen_at: string;
  last_seen_at: string;
  occurrences: number;
  state: AlertState;
  acknowledged_at?: string;
  resolved_at?: string;
}

export interface AlertsSnapshot {
  generatedAt: string;
  sample: boolean;
  checks: Record<string, AlertCheck>;
  alerts: AlertItem[];
}

/* ------------------------------------------------------------------ */
/* Daily reports history                                               */
/* ------------------------------------------------------------------ */

export interface ReportListItem {
  /** payload report.id, e.g. "core-01-2026-11-05". */
  id: string;
  hostname: string;
  client: string;
  env: Env;
  type: string;
  generated_at: string;
  received_at: string;
  status: Status;
  critical: number;
  warning: number;
}
