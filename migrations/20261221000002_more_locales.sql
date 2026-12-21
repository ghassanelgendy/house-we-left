-- A house can be kept in any language the app speaks, not only English and Arabic.
-- Same column, a wider check; existing rows are unchanged and stay valid.
alter table public.houses drop constraint if exists houses_locale_check;
alter table public.houses
  add constraint houses_locale_check
  check (locale in ('en', 'ar', 'es', 'fr', 'tr', 'fa', 'ur', 'hi'));
