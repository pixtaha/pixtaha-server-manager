#!/usr/bin/env python3
"""Supabase keep-alive status tests: parsing, allowlisting, staleness, attention items and real-time alerts.

Fictional project names only.
"""
import datetime as dt
import importlib.util
import json
import os
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("collector", os.path.join(HERE, "..", "pixtaha_collector.py"))
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)

now = c.now_utc()
fresh = c.iso(now - dt.timedelta(hours=1))
old = c.iso(now - dt.timedelta(hours=20))
recent_backup = c.iso(now - dt.timedelta(hours=5))
week_old_backup = c.iso(now - dt.timedelta(days=9))

tmp = tempfile.mkdtemp()
path = os.path.join(tmp, "status.json")
cfg = {"PIXTAHA_SUPABASE_STATUS": path}


def write(doc):
    with open(path, "w") as f:
        f.write(doc if isinstance(doc, str) else json.dumps(doc))


def attention(sb):
    kpis = {"disk_days_until_full": None, "ram_peak_pct": 0}
    mem = {"swap_used_mb": 0}
    disk = {"used_pct": 10}
    backups = [{"name": "/opt/demo-backups", "status": "healthy"}]
    sec = {"public_ports": [], "ssh_password_auth": False, "ssh_root_login": "no", "failed_logins_24h": 0,
           "tmp_executables": 0, "unknown_login_ips": [], "pending_updates": 0, "pending_security_updates": 0,
           "reboot_required": False, "firewall_active": True}
    att = c.build_attention(kpis, mem, disk, [], None, [], [], [], sec, backups, [], [], True, sb)
    return {a["key"]: a for a in att}


# no file -> no block
assert c.load_supabase_status({"PIXTAHA_SUPABASE_STATUS": os.path.join(tmp, "missing.json")}) is None
# garbage -> no block
write("{not json")
assert c.load_supabase_status(cfg) is None
write({"schema": 2, "projects": []})
assert c.load_supabase_status(cfg) is None

write({"schema": 1, "checked_at": fresh, "projects": [
    {"name": "demo-shop", "kind": "cloud", "status": "ok", "pings": 8, "api": "ok",
     "last_backup_at": recent_backup, "last_backup_mb": 1.5, "backups": 3},
    {"name": "demo-gym", "kind": "cloud", "status": "paused", "pings": None, "api": "off",
     "last_backup_at": week_old_backup, "last_backup_mb": 0.2, "backups": 1},
    {"name": "demo-api", "kind": "self-hosted", "status": "error", "pings": None, "api": "off",
     "last_backup_at": None, "last_backup_mb": None, "backups": 0},
    {"name": "Bad Name; rm -rf", "status": "ok"},
    {"name": "demo-weird", "kind": "mainframe", "status": "exploded", "api": "yes", "pings": "lots",
     "last_backup_at": recent_backup, "secret": "do-not-leak"},
]})
sb = c.load_supabase_status(cfg)
assert sb and not sb["stale"]
by = {p["name"]: p for p in sb["projects"]}
assert set(by) == {"demo-shop", "demo-gym", "demo-api", "demo-weird"}, by.keys()
assert by["demo-shop"]["status"] == "healthy" and by["demo-shop"]["backup_status"] == "healthy"
assert by["demo-gym"]["status"] == "critical" and by["demo-gym"]["backup_status"] == "critical"
assert by["demo-api"]["status"] == "warning" and by["demo-api"]["backup_status"] == "warning"
w = by["demo-weird"]
assert w["kind"] == "cloud" and w["state"] == "error" and w["api"] == "off" and w["pings_7d"] is None
assert "do-not-leak" not in json.dumps(sb)

att = attention(sb)
assert att["supabase.paused"]["severity"] == "critical" and "demo-gym" in att["supabase.paused"]["title"]
assert att["supabase.error"]["severity"] == "warning"
assert "demo-api" in att["supabase.error"]["title"] and "demo-weird" in att["supabase.error"]["title"]
assert att["supabase.backup_stale"]["severity"] == "critical"
assert "supabase.keepalive_stale" not in att

# real-time alert for the paused project only
st = {"units_baseline": []}
orig_units, orig_domains = c.failed_units, c.domain_conditions
c.failed_units = lambda: []
c.domain_conditions = lambda *a: {}
try:
    cur = c.alert_conditions(cfg, {}, [], st, 0)
finally:
    c.failed_units, c.domain_conditions = orig_units, orig_domains
assert set(k for k in cur if k.startswith("supabase.")) == {"supabase.paused:demo-gym"}, cur.keys()

# stale status file: one warning, no per-project alerts
write({"schema": 1, "checked_at": old, "projects": [{"name": "demo-gym", "status": "paused"}]})
sb = c.load_supabase_status(cfg)
assert sb["stale"] and sb["projects"][0]["status"] == "unknown"
att = attention(sb)
assert "supabase.keepalive_stale" in att and "supabase.paused" not in att
c.failed_units = lambda: []
c.domain_conditions = lambda *a: {}
cur = c.alert_conditions(cfg, {}, [], {"units_baseline": []}, 0)
assert not any(k.startswith("supabase.") for k in cur)

print("supabase tests ok")
