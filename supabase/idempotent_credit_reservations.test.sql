-- Run on a disposable Supabase database with all migrations applied.
begin;
do $$
declare
  v_owner text := gen_random_uuid()::text;
  v_payment bigint;
  v_first jsonb;
  v_retry jsonb;
begin
  if has_function_privilege('anon', 'public.rubricheck_reserve_one_credit(text,text,text)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.rubricheck_reserve_one_credit(text,text,text)', 'EXECUTE')
    or not has_function_privilege('service_role', 'public.rubricheck_reserve_one_credit(text,text,text)', 'EXECUTE')
  then raise exception 'incorrect reservation privileges'; end if;

  insert into public.credit_payments (owner_type, owner_id, total_credits)
    values ('customer', v_owner, 2) returning id into v_payment;
  insert into public.credit_lots (payment_id, owner_type, owner_id, total_credits, remaining_credits)
    values (v_payment, 'customer', v_owner, 2, 2);

  v_first := public.rubricheck_reserve_one_credit('customer', v_owner, 'request-a');
  v_retry := public.rubricheck_reserve_one_credit('customer', v_owner, 'request-a');
  if v_first->>'reserved' is distinct from 'true' or v_retry->>'duplicate' is distinct from 'true'
    or v_retry->>'reserved' is distinct from 'false' or public.rubricheck_credit_balance('customer', v_owner) <> 1
  then raise exception 'duplicate reservation'; end if;

  perform public.rubricheck_refund_credit_reservation((v_first->>'usage_event_id')::uuid, 'customer', v_owner);
  perform public.rubricheck_refund_credit_reservation((v_first->>'usage_event_id')::uuid, 'customer', v_owner);
  if public.rubricheck_credit_balance('customer', v_owner) <> 2 then raise exception 'incorrect refund'; end if;
  v_retry := public.rubricheck_reserve_one_credit('customer', v_owner, 'request-a');
  if v_retry->>'reserved' is distinct from 'true' then raise exception 'retry after failure denied'; end if;
  perform public.rubricheck_reserve_one_credit('customer', v_owner, 'request-b');
  v_retry := public.rubricheck_reserve_one_credit('customer', v_owner, 'request-b');
  if v_retry->>'duplicate' is distinct from 'true' or public.rubricheck_credit_balance('customer', v_owner) <> 0
  then raise exception 'last credit replay failed'; end if;
end;
$$;
rollback;
