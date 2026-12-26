-- KCalio schema. Run in the Supabase SQL editor.

create table if not exists public.productos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nombre text not null,
  categoria text not null check (
    categoria in (
      'verduras',
      'frutas',
      'carnes',
      'pescados',
      'lacteos',
      'cereales',
      'legumbres',
      'huevos',
      'frutos_secos',
      'aceites',
      'bebidas',
      'otros'
    )
  ),
  kcal_100g numeric(8, 2) not null check (kcal_100g >= 0),
  proteinas_100g numeric(8, 2) not null check (proteinas_100g >= 0),
  hidratos_100g numeric(8, 2) not null check (hidratos_100g >= 0),
  grasas_100g numeric(8, 2) not null check (grasas_100g >= 0),
  notas text,
  created_at timestamptz not null default now()
);

create table if not exists public.lista_compra (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  producto_id uuid references public.productos (id) on delete set null,
  nombre_custom text,
  categoria text not null check (
    categoria in (
      'verduras',
      'frutas',
      'carnes',
      'pescados',
      'lacteos',
      'cereales',
      'legumbres',
      'huevos',
      'frutos_secos',
      'aceites',
      'bebidas',
      'otros'
    )
  ),
  cantidad numeric(10, 2) not null check (cantidad > 0),
  unidad text not null default 'ud' check (unidad in ('g', 'kg', 'ml', 'l', 'ud')),
  comprado boolean not null default false,
  notas text,
  created_at timestamptz not null default now(),
  check (
    producto_id is not null
    or (nombre_custom is not null and length(btrim(nombre_custom)) > 0)
  )
);

create table if not exists public.recetas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nombre text not null,
  tipo_comida text not null check (
    tipo_comida in ('desayuno', 'almuerzo', 'comida', 'merienda', 'cena')
  ),
  metodos_coccion text[] not null default '{}',
  tiempo_min integer not null default 0 check (tiempo_min >= 0),
  ingredientes jsonb not null default '[]'::jsonb,
  preparacion text[] not null default '{}',
  imagen_url text,
  created_at timestamptz not null default now(),
  check (
    metodos_coccion <@ array[
      'horno', 'sarten', 'air_fryer', 'olla', 'microondas', 'plancha', 'vapor', 'sin_coccion'
    ]::text[]
  )
);

create table if not exists public.planes_diarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nombre text not null,
  fecha date,
  objetivo_kcal numeric(8, 2) not null check (objetivo_kcal > 0),
  distribucion_kcal jsonb not null,
  comidas_seleccionadas jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists productos_user_id_idx on public.productos (user_id);
create index if not exists lista_compra_user_id_idx on public.lista_compra (user_id);
create index if not exists recetas_user_id_idx on public.recetas (user_id);
create index if not exists recetas_user_tipo_idx on public.recetas (user_id, tipo_comida);
create index if not exists planes_diarios_user_id_idx on public.planes_diarios (user_id);

alter table public.productos enable row level security;
alter table public.lista_compra enable row level security;
alter table public.recetas enable row level security;
alter table public.planes_diarios enable row level security;

drop policy if exists productos_all_own on public.productos;
create policy productos_all_own
on public.productos
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists lista_compra_all_own on public.lista_compra;
create policy lista_compra_all_own
on public.lista_compra
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists recetas_all_own on public.recetas;
create policy recetas_all_own
on public.recetas
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists planes_diarios_all_own on public.planes_diarios;
create policy planes_diarios_all_own
on public.planes_diarios
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

revoke all on table public.productos from anon;
revoke all on table public.lista_compra from anon;
revoke all on table public.recetas from anon;
revoke all on table public.planes_diarios from anon;

grant select, insert, update, delete on table public.productos to authenticated;
grant select, insert, update, delete on table public.lista_compra to authenticated;
grant select, insert, update, delete on table public.recetas to authenticated;
grant select, insert, update, delete on table public.planes_diarios to authenticated;

-- Recetario comunitario: cada usuario publica una receta cuando decide compartirla.

create table if not exists public.recetas_globales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nombre text not null,
  tipo_comida text not null check (
    tipo_comida in ('desayuno', 'almuerzo', 'comida', 'merienda', 'cena')
  ),
  metodos_coccion text[] not null default '{}',
  tiempo_min integer not null default 0 check (tiempo_min >= 0),
  ingredientes jsonb not null default '[]'::jsonb,
  preparacion text[] not null default '{}',
  locale text not null check (locale in ('es', 'en')),
  imagen_url text,
  origen_receta_id uuid,
  created_at timestamptz not null default now(),
  check (
    metodos_coccion <@ array[
      'horno', 'sarten', 'air_fryer', 'olla', 'microondas', 'plancha', 'vapor', 'sin_coccion'
    ]::text[]
  )
);

create table if not exists public.ingredientes_globales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  receta_global_id uuid references public.recetas_globales (id) on delete cascade,
  nombre text not null,
  origen text not null check (origen in ('receta', 'compra')),
  gramos numeric(10, 2) check (gramos is null or gramos >= 0),
  cantidad numeric(10, 2) check (cantidad is null or cantidad > 0),
  unidad text check (unidad is null or unidad in ('g', 'kg', 'ml', 'l', 'ud')),
  categoria text check (
    categoria is null or categoria in (
      'verduras', 'frutas', 'carnes', 'pescados', 'lacteos', 'cereales',
      'legumbres', 'huevos', 'frutos_secos', 'aceites', 'bebidas', 'otros'
    )
  ),
  kcal_100g numeric(8, 2) not null default 0 check (kcal_100g >= 0),
  proteinas_100g numeric(8, 2) not null default 0 check (proteinas_100g >= 0),
  hidratos_100g numeric(8, 2) not null default 0 check (hidratos_100g >= 0),
  grasas_100g numeric(8, 2) not null default 0 check (grasas_100g >= 0),
  created_at timestamptz not null default now()
);

create index if not exists recetas_globales_created_idx on public.recetas_globales (created_at desc);
create index if not exists ingredientes_globales_receta_idx on public.ingredientes_globales (receta_global_id);
create index if not exists ingredientes_globales_nombre_idx on public.ingredientes_globales (nombre);

alter table public.recetas_globales enable row level security;
alter table public.ingredientes_globales enable row level security;

drop policy if exists recetas_globales_read on public.recetas_globales;
create policy recetas_globales_read
on public.recetas_globales
for select
to authenticated
using (true);

drop policy if exists recetas_globales_insert on public.recetas_globales;
create policy recetas_globales_insert
on public.recetas_globales
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists ingredientes_globales_read on public.ingredientes_globales;
create policy ingredientes_globales_read
on public.ingredientes_globales
for select
to authenticated
using (true);

drop policy if exists ingredientes_globales_insert on public.ingredientes_globales;
create policy ingredientes_globales_insert
on public.ingredientes_globales
for insert
to authenticated
with check (auth.uid() = user_id);

revoke all on table public.recetas_globales from anon;
revoke all on table public.ingredientes_globales from anon;

grant select, insert, update on table public.recetas_globales to authenticated;
grant select, insert, delete on table public.ingredientes_globales to authenticated;

-- Fotos de receta y publicación voluntaria en el recetario comunitario.
-- Vuelve a ejecutar este bloque si la base ya existía.

alter table public.recetas add column if not exists imagen_url text;
alter table public.recetas_globales add column if not exists imagen_url text;
alter table public.recetas_globales add column if not exists origen_receta_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'recetas_globales_origen_fkey'
  ) then
    alter table public.recetas_globales
      add constraint recetas_globales_origen_fkey
      foreign key (origen_receta_id) references public.recetas (id) on delete set null;
  end if;
end $$;

create unique index if not exists recetas_globales_origen_idx
  on public.recetas_globales (origen_receta_id)
  where origen_receta_id is not null;

drop policy if exists recetas_globales_update on public.recetas_globales;
create policy recetas_globales_update
on public.recetas_globales
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists ingredientes_globales_delete on public.ingredientes_globales;
create policy ingredientes_globales_delete
on public.ingredientes_globales
for delete
to authenticated
using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recetas',
  'recetas',
  true,
  4194304,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists recetas_imagen_insert on storage.objects;
create policy recetas_imagen_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'recetas'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists recetas_imagen_update on storage.objects;
create policy recetas_imagen_update
on storage.objects
for update
to authenticated
using (
  bucket_id = 'recetas'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists recetas_imagen_delete on storage.objects;
create policy recetas_imagen_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'recetas'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Perfiles, votos con fecha y seguimientos.
-- Vuelve a ejecutar este bloque si la base ya existía.

create table if not exists public.perfiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  constraint perfiles_username_format check (username ~ '^[a-z0-9_]{3,20}$')
);

create unique index if not exists perfiles_username_idx on public.perfiles (username);

create table if not exists public.votos_recetas (
  user_id uuid not null references auth.users (id) on delete cascade,
  receta_global_id uuid not null references public.recetas_globales (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, receta_global_id)
);

create index if not exists votos_recetas_receta_idx
  on public.votos_recetas (receta_global_id, created_at desc);

create table if not exists public.seguimientos (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followed_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  constraint seguimientos_no_self check (follower_id <> followed_id)
);

create index if not exists seguimientos_followed_idx on public.seguimientos (followed_id);

alter table public.perfiles enable row level security;
alter table public.votos_recetas enable row level security;
alter table public.seguimientos enable row level security;

drop policy if exists perfiles_read on public.perfiles;
create policy perfiles_read
on public.perfiles
for select
to authenticated
using (true);

drop policy if exists perfiles_insert on public.perfiles;
create policy perfiles_insert
on public.perfiles
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists perfiles_update on public.perfiles;
create policy perfiles_update
on public.perfiles
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists votos_recetas_read on public.votos_recetas;
create policy votos_recetas_read
on public.votos_recetas
for select
to authenticated
using (true);

drop policy if exists votos_recetas_insert on public.votos_recetas;
create policy votos_recetas_insert
on public.votos_recetas
for insert
to authenticated
with check (
  auth.uid() = user_id
  and exists (select 1 from public.perfiles where perfiles.user_id = auth.uid())
);

drop policy if exists votos_recetas_delete on public.votos_recetas;
create policy votos_recetas_delete
on public.votos_recetas
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists seguimientos_read on public.seguimientos;
create policy seguimientos_read
on public.seguimientos
for select
to authenticated
using (true);

drop policy if exists seguimientos_insert on public.seguimientos;
create policy seguimientos_insert
on public.seguimientos
for insert
to authenticated
with check (
  auth.uid() = follower_id
  and exists (select 1 from public.perfiles where perfiles.user_id = auth.uid())
);

drop policy if exists seguimientos_delete on public.seguimientos;
create policy seguimientos_delete
on public.seguimientos
for delete
to authenticated
using (auth.uid() = follower_id);

revoke all on table public.perfiles from anon;
revoke all on table public.votos_recetas from anon;
revoke all on table public.seguimientos from anon;

grant select, insert, update on table public.perfiles to authenticated;
grant select, insert, delete on table public.votos_recetas to authenticated;
grant select, insert, delete on table public.seguimientos to authenticated;

create or replace function public.username_disponible(candidate text, except_user uuid default null)
returns boolean
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if candidate is null or candidate !~ '^[a-z0-9_]{3,20}$' then
    return false;
  end if;
  return not exists (
    select 1
    from public.perfiles
    where username = candidate
      and (except_user is null or user_id <> except_user)
  );
end;
$$;

revoke all on function public.username_disponible(text, uuid) from public;
grant execute on function public.username_disponible(text, uuid) to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_name text;
begin
  raw_name := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  if raw_name !~ '^[a-z0-9_]{3,20}$' then
    return new;
  end if;
  begin
    insert into public.perfiles (user_id, username)
    values (new.id, raw_name);
  exception
    when unique_violation then
      raise exception 'username_taken';
  end;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Navidad: platos, ingredientes y lista de compra propia.
-- Vuelve a ejecutar este bloque si la base ya existía.

create table if not exists public.navidad_platos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nombre text not null,
  tipo text not null check (tipo in ('canape', 'plato', 'postre', 'bebida', 'otro')),
  enlace text,
  raciones integer not null default 1 check (raciones >= 1),
  notas text,
  created_at timestamptz not null default now(),
  check (length(btrim(nombre)) > 0),
  check (
    enlace is null
    or enlace like 'http://%'
    or enlace like 'https://%'
  )
);

create table if not exists public.navidad_ingredientes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plato_id uuid not null references public.navidad_platos (id) on delete cascade,
  nombre text not null,
  cantidad numeric(10, 2) not null check (cantidad > 0),
  unidad text not null default 'ud' check (unidad in ('g', 'kg', 'ml', 'l', 'ud')),
  categoria text not null check (
    categoria in (
      'verduras',
      'frutas',
      'carnes',
      'pescados',
      'lacteos',
      'cereales',
      'legumbres',
      'huevos',
      'frutos_secos',
      'aceites',
      'bebidas',
      'otros'
    )
  ),
  notas text,
  created_at timestamptz not null default now(),
  check (length(btrim(nombre)) > 0)
);

create table if not exists public.navidad_compra (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nombre text not null,
  cantidad numeric(10, 2) not null check (cantidad > 0),
  unidad text not null default 'ud' check (unidad in ('g', 'kg', 'ml', 'l', 'ud')),
  categoria text not null check (
    categoria in (
      'verduras',
      'frutas',
      'carnes',
      'pescados',
      'lacteos',
      'cereales',
      'legumbres',
      'huevos',
      'frutos_secos',
      'aceites',
      'bebidas',
      'otros'
    )
  ),
  origen text not null check (origen in ('plato', 'extra')),
  comprado boolean not null default false,
  notas text,
  created_at timestamptz not null default now(),
  check (length(btrim(nombre)) > 0)
);

create index if not exists navidad_platos_user_id_idx on public.navidad_platos (user_id);
create index if not exists navidad_ingredientes_user_id_idx on public.navidad_ingredientes (user_id);
create index if not exists navidad_ingredientes_plato_id_idx on public.navidad_ingredientes (plato_id);
create index if not exists navidad_compra_user_id_idx on public.navidad_compra (user_id);

alter table public.navidad_platos enable row level security;
alter table public.navidad_ingredientes enable row level security;
alter table public.navidad_compra enable row level security;

drop policy if exists navidad_platos_all_own on public.navidad_platos;
create policy navidad_platos_all_own
on public.navidad_platos
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists navidad_ingredientes_all_own on public.navidad_ingredientes;
create policy navidad_ingredientes_all_own
on public.navidad_ingredientes
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists navidad_compra_all_own on public.navidad_compra;
create policy navidad_compra_all_own
on public.navidad_compra
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

revoke all on table public.navidad_platos from anon;
revoke all on table public.navidad_ingredientes from anon;
revoke all on table public.navidad_compra from anon;

grant select, insert, update, delete on table public.navidad_platos to authenticated;
grant select, insert, update, delete on table public.navidad_ingredientes to authenticated;
grant select, insert, update, delete on table public.navidad_compra to authenticated;

-- Perfil social público y nutrición privada.
-- Vuelve a ejecutar este bloque si la base ya existía.

alter table public.perfiles add column if not exists display_name text;
alter table public.perfiles add column if not exists bio text;
alter table public.perfiles add column if not exists ciudad text;
alter table public.perfiles add column if not exists intereses text[] not null default '{}';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'perfiles_display_name_len'
  ) then
    alter table public.perfiles
      add constraint perfiles_display_name_len
      check (
        display_name is null
        or char_length(btrim(display_name)) between 2 and 40
      );
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'perfiles_bio_len'
  ) then
    alter table public.perfiles
      add constraint perfiles_bio_len
      check (bio is null or char_length(bio) <= 160);
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'perfiles_ciudad_len'
  ) then
    alter table public.perfiles
      add constraint perfiles_ciudad_len
      check (ciudad is null or char_length(ciudad) <= 60);
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'perfiles_intereses_allowed'
  ) then
    alter table public.perfiles
      add constraint perfiles_intereses_allowed
      check (
        intereses <@ array['casera', 'rapida', 'batch', 'reposteria', 'internacional', 'saludable']::text[]
      );
  end if;
end $$;

create table if not exists public.perfil_nutricion (
  user_id uuid primary key references auth.users (id) on delete cascade,
  objetivo text not null check (objetivo in ('perder', 'mantener', 'ganar', 'comer_mejor')),
  dieta text not null check (dieta in ('omnivora', 'vegetariana', 'vegana', 'pescetariana')),
  alergias text[] not null default '{}',
  preferencias text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint perfil_nutricion_alergias_allowed check (
    alergias <@ array['gluten', 'lactosa', 'frutos_secos', 'huevo', 'marisco', 'soja']::text[]
  ),
  constraint perfil_nutricion_preferencias_allowed check (
    preferencias <@ array['picante', 'sin_picante', 'pocos_ingredientes', 'alto_proteina']::text[]
  )
);

alter table public.perfil_nutricion enable row level security;

drop policy if exists perfil_nutricion_own on public.perfil_nutricion;
create policy perfil_nutricion_own
on public.perfil_nutricion
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

revoke all on table public.perfil_nutricion from anon;
grant select, insert, update, delete on table public.perfil_nutricion to authenticated;

create or replace function public.meta_text_array(meta jsonb, key text, allowed text[])
returns text[]
language sql
immutable
as $$
  select coalesce(
    array(
      select distinct value
      from jsonb_array_elements_text(
        case
          when jsonb_typeof(meta -> key) = 'array' then meta -> key
          else '[]'::jsonb
        end
      ) as value
      where value = any (allowed)
    ),
    '{}'::text[]
  );
$$;

revoke all on function public.meta_text_array(jsonb, text, text[]) from public;
revoke all on function public.meta_text_array(jsonb, text, text[]) from anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_name text;
  raw_display text;
  raw_bio text;
  raw_city text;
  raw_interests text[];
  raw_goal text;
  raw_diet text;
  raw_allergies text[];
  raw_prefs text[];
begin
  raw_name := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  if raw_name !~ '^[a-z0-9_]{3,20}$' then
    return new;
  end if;

  raw_display := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
  if raw_display is not null and char_length(raw_display) not between 2 and 40 then
    raw_display := null;
  end if;
  raw_bio := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'bio', '')), 160), '');
  raw_city := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'ciudad', '')), 60), '');
  raw_interests := public.meta_text_array(
    new.raw_user_meta_data,
    'intereses',
    array['casera', 'rapida', 'batch', 'reposteria', 'internacional', 'saludable']
  );

  begin
    insert into public.perfiles (user_id, username, display_name, bio, ciudad, intereses)
    values (new.id, raw_name, raw_display, raw_bio, raw_city, raw_interests);
  exception
    when unique_violation then
      raise exception 'username_taken';
  end;

  raw_goal := coalesce(new.raw_user_meta_data ->> 'objetivo', '');
  raw_diet := coalesce(new.raw_user_meta_data ->> 'dieta', '');
  if raw_goal in ('perder', 'mantener', 'ganar', 'comer_mejor')
     and raw_diet in ('omnivora', 'vegetariana', 'vegana', 'pescetariana') then
    raw_allergies := public.meta_text_array(
      new.raw_user_meta_data,
      'alergias',
      array['gluten', 'lactosa', 'frutos_secos', 'huevo', 'marisco', 'soja']
    );
    raw_prefs := public.meta_text_array(
      new.raw_user_meta_data,
      'preferencias',
      array['picante', 'sin_picante', 'pocos_ingredientes', 'alto_proteina']
    );
    insert into public.perfil_nutricion (user_id, objetivo, dieta, alergias, preferencias)
    values (new.id, raw_goal, raw_diet, raw_allergies, raw_prefs)
    on conflict (user_id) do update
    set
      objetivo = excluded.objetivo,
      dieta = excluded.dieta,
      alergias = excluded.alergias,
      preferencias = excluded.preferencias,
      updated_at = now();
  end if;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon, authenticated;

-- Merienda y planes con nombre. Vuelve a ejecutar este bloque si la base ya existía.

do $$
declare
  rec record;
begin
  for rec in
    select n.nspname as schema_name, c.relname as table_name, con.conname as constraint_name
    from pg_constraint con
    join pg_class c on c.oid = con.conrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('recetas', 'recetas_globales')
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%tipo_comida%'
  loop
    execute format(
      'alter table %I.%I drop constraint if exists %I',
      rec.schema_name,
      rec.table_name,
      rec.constraint_name
    );
  end loop;
end $$;

alter table public.recetas
  drop constraint if exists recetas_tipo_comida_check;
alter table public.recetas
  add constraint recetas_tipo_comida_check
  check (tipo_comida in ('desayuno', 'almuerzo', 'comida', 'merienda', 'cena'));

alter table public.recetas_globales
  drop constraint if exists recetas_globales_tipo_comida_check;
alter table public.recetas_globales
  add constraint recetas_globales_tipo_comida_check
  check (tipo_comida in ('desayuno', 'almuerzo', 'comida', 'merienda', 'cena'));

alter table public.planes_diarios add column if not exists nombre text;

update public.planes_diarios
set nombre = case
  when fecha is not null then 'Plan ' || fecha::text
  else 'Plan'
end
where nombre is null or length(btrim(nombre)) = 0;

alter table public.planes_diarios
  alter column nombre set default 'Plan';

alter table public.planes_diarios
  alter column nombre set not null;

alter table public.planes_diarios
  alter column fecha drop not null;

alter table public.planes_diarios
  drop constraint if exists planes_diarios_user_id_fecha_key;

create index if not exists planes_diarios_user_id_idx on public.planes_diarios (user_id);

-- Comparador de precios: caché compartida y producto elegido en la lista.
-- Vuelve a ejecutar este bloque si la base ya existía.

create table if not exists public.cache_productos_super (
  id uuid primary key default gen_random_uuid(),
  consulta text not null,
  supermercado text not null,
  nombre_producto text not null,
  precio numeric(10, 2) not null check (precio >= 0),
  precio_unidad numeric(10, 4) check (precio_unidad is null or precio_unidad >= 0),
  unidad text,
  imagen_url text,
  producto_url text,
  fuente text not null check (
    fuente in ('mercadona_direct', 'tracce', 'superfudis', 'open_prices')
  ),
  updated_at timestamptz not null default now(),
  check (length(btrim(consulta)) > 0),
  check (length(btrim(supermercado)) > 0),
  check (length(btrim(nombre_producto)) > 0)
);

create index if not exists cache_productos_super_consulta_idx
  on public.cache_productos_super (consulta, updated_at desc);

create unique index if not exists cache_productos_super_unique_idx
  on public.cache_productos_super (consulta, supermercado, nombre_producto, fuente);

alter table public.cache_productos_super enable row level security;

drop policy if exists cache_productos_super_read on public.cache_productos_super;
create policy cache_productos_super_read
on public.cache_productos_super
for select
to authenticated
using (true);

drop policy if exists cache_productos_super_insert on public.cache_productos_super;
create policy cache_productos_super_insert
on public.cache_productos_super
for insert
to authenticated
with check (true);

drop policy if exists cache_productos_super_update on public.cache_productos_super;
create policy cache_productos_super_update
on public.cache_productos_super
for update
to authenticated
using (true)
with check (true);

drop policy if exists cache_productos_super_delete on public.cache_productos_super;
create policy cache_productos_super_delete
on public.cache_productos_super
for delete
to authenticated
using (true);

revoke all on table public.cache_productos_super from anon;
grant select, insert, update, delete on table public.cache_productos_super to authenticated;

alter table public.lista_compra add column if not exists supermercado_elegido text;
alter table public.lista_compra add column if not exists producto_elegido text;
alter table public.lista_compra add column if not exists precio_estimado numeric(10, 2);
alter table public.lista_compra add column if not exists imagen_producto text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'lista_compra_precio_estimado_check'
  ) then
    alter table public.lista_compra
      add constraint lista_compra_precio_estimado_check
      check (precio_estimado is null or precio_estimado >= 0);
  end if;
end $$;

-- Alias de búsqueda del comparador: el diccionario crece cuando Gemini traduce un término.
-- Vuelve a ejecutar este bloque si la base ya existía.

create table if not exists public.alias_busqueda_super (
  id uuid primary key default gen_random_uuid(),
  consulta text not null,
  alias text not null,
  origen text not null check (origen in ('semilla', 'gemini')),
  created_at timestamptz not null default now(),
  check (length(btrim(consulta)) > 0),
  check (length(btrim(alias)) > 0),
  check (consulta <> alias)
);

create unique index if not exists alias_busqueda_super_unique_idx
  on public.alias_busqueda_super (consulta, alias);

create index if not exists alias_busqueda_super_consulta_idx
  on public.alias_busqueda_super (consulta);

alter table public.alias_busqueda_super enable row level security;

drop policy if exists alias_busqueda_super_read on public.alias_busqueda_super;
create policy alias_busqueda_super_read
on public.alias_busqueda_super
for select
to authenticated
using (true);

drop policy if exists alias_busqueda_super_insert on public.alias_busqueda_super;
create policy alias_busqueda_super_insert
on public.alias_busqueda_super
for insert
to authenticated
with check (true);

drop policy if exists alias_busqueda_super_update on public.alias_busqueda_super;
create policy alias_busqueda_super_update
on public.alias_busqueda_super
for update
to authenticated
using (true)
with check (true);

revoke all on table public.alias_busqueda_super from anon;
grant select, insert, update on table public.alias_busqueda_super to authenticated;

-- Métodos de cocción de cada receta. Vuelve a ejecutar este bloque si la base ya existía.

alter table public.recetas add column if not exists metodos_coccion text[] not null default '{}';
alter table public.recetas_globales add column if not exists metodos_coccion text[] not null default '{}';

alter table public.recetas drop constraint if exists recetas_metodos_coccion_check;
alter table public.recetas
  add constraint recetas_metodos_coccion_check
  check (
    metodos_coccion <@ array[
      'horno', 'sarten', 'air_fryer', 'olla', 'microondas', 'plancha', 'vapor', 'sin_coccion'
    ]::text[]
  );

alter table public.recetas_globales drop constraint if exists recetas_globales_metodos_coccion_check;
alter table public.recetas_globales
  add constraint recetas_globales_metodos_coccion_check
  check (
    metodos_coccion <@ array[
      'horno', 'sarten', 'air_fryer', 'olla', 'microondas', 'plancha', 'vapor', 'sin_coccion'
    ]::text[]
  );

-- Calendario semanal: un plan por día. Vuelve a ejecutar este bloque si la base ya existía.

create table if not exists public.planes_semana (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  fecha date not null,
  plan_id uuid not null references public.planes_diarios (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, fecha)
);

create index if not exists planes_semana_user_id_idx on public.planes_semana (user_id);
create index if not exists planes_semana_user_fecha_idx on public.planes_semana (user_id, fecha);
create index if not exists planes_semana_plan_id_idx on public.planes_semana (plan_id);

alter table public.planes_semana enable row level security;

drop policy if exists planes_semana_all_own on public.planes_semana;
create policy planes_semana_all_own
on public.planes_semana
for all
to authenticated
using (auth.uid() = user_id)
with check (
  auth.uid() = user_id
  and exists (
    select 1
    from public.planes_diarios p
    where p.id = plan_id
      and p.user_id = auth.uid()
  )
);

revoke all on table public.planes_semana from anon;
grant select, insert, update, delete on table public.planes_semana to authenticated;
