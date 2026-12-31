-- Preserve historical values and existing RPC, grants, retention and opt-outs.
-- Fail fast instead of queueing behind live traffic.
set local lock_timeout = '2s';
set local statement_timeout = '8s';
alter table public.growth_events
  drop constraint growth_events_event_name_check,
  add constraint growth_events_event_name_check check (event_name in (
    'page_view','pricing_viewed','evaluation_started','guest_preview_completed',
    'signup_completed','account_verified','evaluation_completed','evaluation_result_viewed',
    'checkout_started','evaluation_failed','evaluation_network_failed',
    'practice_lab_clicked','practice_paragraph_clicked'
  )),
  drop constraint growth_events_failure_check,
  add constraint growth_events_failure_check check (failure in (
    'server','access','validation','network','validation_input','validation_file',
    'validation_rubric','validation_pending','validation_other',
    'server_rubric_total','validation_first_row_only'
  ));
