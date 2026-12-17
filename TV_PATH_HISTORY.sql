-- Run once in Supabase SQL editor. Lets renamed TV episodes keep working at their old URLs (301 to the new ones).
alter table public.subnexa_library_items
  add column if not exists tv_path_history text[] not null default '{}';
create index if not exists subnexa_library_items_tv_history_idx
  on public.subnexa_library_items using gin (tv_path_history);
