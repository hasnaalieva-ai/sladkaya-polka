-- ==========================================
-- Сладкая полка — настройка Supabase
-- ==========================================
-- Выполните этот скрипт в Supabase Dashboard:
-- SQL Editor -> New query -> вставьте код -> Run
--
-- Важно: скрипт настраивает таблицу recipes и bucket для фото
-- с правилами:
-- - читать могут все
-- - добавлять можно только через форму (INSERT для anon с валидными данными)
-- - обновлять/удалять нельзя (нет политик на UPDATE/DELETE)
-- - фото только изображения до 5 МБ

-- 1) Таблица рецептов
create table if not exists public.recipes (
  id bigint generated always as identity primary key,
  title text not null,
  category text not null,
  ingredients text not null,
  steps text not null,
  image_url text not null,
  created_at timestamptz not null default now(),
  constraint recipes_title_not_blank check (length(trim(title)) > 0),
  constraint recipes_ingredients_not_blank check (length(trim(ingredients)) > 0),
  constraint recipes_steps_not_blank check (length(trim(steps)) > 0),
  constraint recipes_image_url_not_blank check (length(trim(image_url)) > 0),
  constraint recipes_category_valid check (category in ('Торты', 'Кексы', 'Печенье'))
);

-- Индекс для сортировки по дате
create index if not exists recipes_created_at_idx on public.recipes (created_at desc);

-- 2) Включаем RLS (Row Level Security)
alter table public.recipes enable row level security;

-- На всякий случай удалим одноимённые политики, чтобы скрипт можно было запустить повторно
drop policy if exists "recipes_select_public" on public.recipes;
drop policy if exists "recipes_insert_public_valid" on public.recipes;

-- Читать могут все (anon + authenticated)
create policy "recipes_select_public"
  on public.recipes
  for select
  to anon, authenticated
  using (true);

-- Добавлять могут все (через форму на сайте), но только валидные строки.
-- UPDATE/DELETE политики НЕ создаются => обновлять и удалять нельзя.
create policy "recipes_insert_public_valid"
  on public.recipes
  for insert
  to anon, authenticated
  with check (
    length(trim(title)) between 2 and 120
    and category in ('Торты', 'Кексы', 'Печенье')
    and length(trim(ingredients)) >= 5
    and length(trim(steps)) >= 5
    and length(trim(image_url)) > 10
    and image_url like 'http%'
  );

-- 3) Bucket для фото рецептов (публичное чтение)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recipe-images',
  'recipe-images',
  true,
  5242880, -- 5 МБ
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 4) Политики для Storage (storage.objects)
drop policy if exists "recipe_images_select_public" on storage.objects;
drop policy if exists "recipe_images_insert_public" on storage.objects;

-- Читать фото могут все
create policy "recipe_images_select_public"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'recipe-images');

-- Загружать фото могут все (через форму), но только изображения до 5 МБ в bucket recipe-images.
-- Политик на UPDATE/DELETE нет => удалять/заменять нельзя.
create policy "recipe_images_insert_public"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'recipe-images'
    and (storage.extension(name) in ('jpg', 'jpeg', 'png', 'webp', 'gif'))
    and (lower((metadata->>'mimetype')) in ('image/jpeg', 'image/png', 'image/webp', 'image/gif'))
    and ((metadata->>'size') is null or (metadata->>'size')::bigint <= 5242880)
  );

-- Готово. После выполнения:
-- - таблица recipes создана
-- - bucket recipe-images создан (public, лимит 5 МБ)
-- - чтение всем, добавление разрешено, обновление/удаление запрещены
