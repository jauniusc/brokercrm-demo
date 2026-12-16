-- Client birthdays, used to surface upcoming-date reminders on the
-- dashboard (birthdays + yearly deal anniversaries) so brokers can keep in
-- touch without tracking dates by hand.
alter table public.clients add column birthday date;
