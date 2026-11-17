-- vasdream.com website form submissions. Runs as the owner role.
-- The app role name arrives through the setting app.app_role (set by src/migrate.js).

create table form_submissions (
  id          bigint      generated always as identity primary key,
  form_type   text        not null,
  data        jsonb       not null,
  received_at timestamptz not null default now(),
  user_agent  text,
  email_sent  boolean     not null default false,
  email_error text
);

create index form_submissions_received_at_idx on form_submissions (received_at desc);

-- The service may add rows, read them, and record the email outcome. Nothing else:
-- no delete, and update only on the two email columns. (Identity columns need no sequence grant.)
do $$
declare
  app_role text := current_setting('app.app_role');
begin
  execute format('grant select, insert on form_submissions to %I', app_role);
  execute format('grant update (email_sent, email_error) on form_submissions to %I', app_role);
end
$$;
