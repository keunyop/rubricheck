begin;

-- Avoid waiting behind a long-running billing transaction during rollout.
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Existing installations may still have default grants from the original
-- manual setup. The billing tables are accessed through the service role.
revoke all on public.billing_processed_events,
  public.credit_payments,
  public.credit_lots,
  public.credit_usage_events,
  public.credit_usage_allocations,
  public.credit_refunds,
  public.billing_webhook_failures,
  public.account_entitlements,
  public.free_usage_counters from public, anon, authenticated;

alter table public.credit_usage_events add column if not exists request_key text;

-- A failed evaluation releases its key along with the credit.
create unique index if not exists credit_usage_events_active_request_idx
  on public.credit_usage_events (owner_type, owner_id, request_key)
  where request_key is not null and refunded_at is null;

-- Keep the original two-argument RPC available to existing clients.
create or replace function public.rubricheck_reserve_one_credit(
  p_owner_type text,
  p_owner_id text,
  p_request_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type text := trim(p_owner_type);
  v_owner text := trim(p_owner_id);
  v_result jsonb;
begin
  if p_request_key is null or length(p_request_key) not between 1 and 256 then
    raise exception 'Invalid evaluation request key';
  end if;

  -- Serialize retries before selecting a lot, even when multiple lots exist.
  perform pg_advisory_xact_lock(hashtextextended(
    jsonb_build_array(v_type, v_owner, p_request_key)::text, 0
  ));
  if exists (
    select 1 from public.credit_usage_events
    where owner_type = v_type and owner_id = v_owner
      and request_key = p_request_key and refunded_at is null
  ) then
    return jsonb_build_object(
      'reserved', false, 'duplicate', true,
      'balance_after', public.rubricheck_credit_balance(v_type, v_owner)
    );
  end if;

  v_result := public.rubricheck_reserve_one_credit(v_type, v_owner);
  if (v_result->>'reserved')::boolean then
    update public.credit_usage_events set request_key = p_request_key
      where id = (v_result->>'usage_event_id')::uuid;
  end if;
  return v_result;
end;
$$;

revoke all on function public.rubricheck_reserve_one_credit(text, text, text) from public, anon, authenticated;
grant execute on function public.rubricheck_reserve_one_credit(text, text, text) to service_role;

notify pgrst, 'reload schema';

commit;
