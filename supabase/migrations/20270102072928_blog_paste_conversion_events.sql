-- Allow the two blog paste actions while preserving all existing events.
set local lock_timeout = '2s';
set local statement_timeout = '8s';
alter table public.growth_events
  drop constraint growth_events_event_name_check,
  add constraint growth_events_event_name_check check (event_name in (
    'page_view','pricing_viewed','evaluation_started','guest_preview_completed',
    'signup_completed','account_verified','evaluation_completed','evaluation_result_viewed',
    'checkout_started','evaluation_failed','evaluation_network_failed',
    'practice_lab_clicked','practice_paragraph_clicked',
    'blog_paste_clicked','blog_paste_ready'
  ));
