-- Run once in Supabase SQL editor. Lets a renamed film keep working at its old URL (301 to the new one).
alter table public.subnexa_library_items
  add column if not exists movie_slug_history text[] not null default '{}';
create index if not exists subnexa_library_items_slug_history_idx
  on public.subnexa_library_items using gin (movie_slug_history);
