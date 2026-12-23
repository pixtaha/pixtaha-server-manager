-- 0009: "Acknowledge" in the hub Alerts page is saved (until now it lived only in the browser tab),
-- and the Alerts page reads every server's issues in one call instead of one call per server.
-- Additive: one column on issues, two functions; sm_fleet also returns the acknowledged keys.
-- No data change. Safe to run twice.
--
-- Acknowledge is not Accept (0008): an acknowledged issue still sets the server status. It only moves
-- from "Open" to "Acknowledged" in the Alerts page and leaves the open count. Only unresolved issues
-- can be acknowledged. ingest_report is not changed: if an acknowledged issue resolves and later comes
-- back under the same key, it comes back acknowledged (decision for Taha in docs/upgrade/REPORT).
--
-- Rollback:
--   drop function if exists public.sm_issue_ack(jsonb, boolean, text);
--   drop function if exists public.sm_alerts();
--   alter table server_manager.issues drop column if exists acknowledged_by;
--   then re-run the sm_fleet part of 0008_accept_issues.sql.

begin;

alter table server_manager.issues add column if not exists acknowledged_by text;

-- hub: acknowledge (p_ack true) or undo (false) a list of issues: [{"hostname": "...", "key": "..."}]
create or replace function public.sm_issue_ack(p_items jsonb, p_ack boolean, p_by text default null)
returns jsonb
language sql
security definer
set search_path = server_manager, pg_temp
as $$
  with want as (
    select x ->> 'hostname' as hostname, x ->> 'key' as fingerprint
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) x
    limit 500
  ), done as (
    update issues i set
      acknowledged_at = case when p_ack then coalesce(i.acknowledged_at, now()) else null end,
      acknowledged_by = case when p_ack then left(p_by, 200) else null end
    from want w
    where i.hostname = w.hostname and i.fingerprint = w.fingerprint and i.resolved_at is null
    returning 1
  )
  select jsonb_build_object('updated', (select count(*) from done));
$$;

-- hub Alerts page: the issues of every server in one call (same rows and order as sm_server.issues)
create or replace function public.sm_alerts()
returns jsonb
language sql
stable
security definer
set search_path = server_manager, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'hostname', s.hostname,
           'issues', coalesce((select jsonb_agg(jsonb_build_object(
                        'key', i.fingerprint, 'check_id', i.check_id, 'severity', i.severity, 'title', i.title,
                        'first_seen_at', i.first_seen_at, 'last_seen_at', i.last_seen_at,
                        'resolved_at', i.resolved_at, 'acknowledged_at', i.acknowledged_at,
                        'accepted_at', i.accepted_at, 'accepted_note', i.accepted_note, 'accepted_by', i.accepted_by)
                        order by i.resolved_at nulls first, i.first_seen_at desc)
                      from issues i where i.hostname = s.hostname
                        and (i.resolved_at is null or i.resolved_at > now() - interval '7 days'
                             or i.accepted_at is not null)), '[]'::jsonb)
         ) order by s.hostname), '[]'::jsonb)
  from servers s
  where not s.archived;
$$;

-- as 0008 plus 'acknowledged' (keys of acknowledged, unresolved issues) for the navigation badge
create or replace function public.sm_fleet()
returns jsonb
language sql
stable
security definer
set search_path = server_manager, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'hostname', s.hostname, 'client', s.client, 'env', s.env,
           'last_report_at', s.last_report_at, 'last_status', s.last_status,
           'last_heartbeat_at', s.last_heartbeat_at,
           'live', s.live - 'containers', 'live_at', s.live_at,
           'open_issues', (select count(*) from issues i where i.hostname = s.hostname and i.resolved_at is null),
           'accepted', coalesce((select jsonb_agg(i.fingerprint) from issues i
                                 where i.hostname = s.hostname and i.accepted_at is not null), '[]'::jsonb),
           'acknowledged', coalesce((select jsonb_agg(i.fingerprint) from issues i
                                 where i.hostname = s.hostname and i.acknowledged_at is not null
                                   and i.resolved_at is null), '[]'::jsonb),
           'payload', r.payload
         ) order by s.hostname), '[]'::jsonb)
  from servers s
  left join reports r on r.id = s.last_report_id
  where not s.archived;
$$;

revoke all on function public.sm_issue_ack(jsonb, boolean, text), public.sm_alerts(), public.sm_fleet() from public, anon, authenticated;
grant execute on function public.sm_issue_ack(jsonb, boolean, text), public.sm_alerts(), public.sm_fleet() to service_role;

commit;
