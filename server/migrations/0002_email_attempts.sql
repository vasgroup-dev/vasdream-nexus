-- Counts email send attempts so failed notifications can be retried a limited number of times.
alter table form_submissions add column attempts integer not null default 0;

-- Rows whose email did not go out are found by the retry loop.
create index form_submissions_unsent_idx on form_submissions (id) where email_sent = false;

do $$
declare
  app_role text := current_setting('app.app_role');
begin
  execute format('grant update (attempts) on form_submissions to %I', app_role);
end
$$;
