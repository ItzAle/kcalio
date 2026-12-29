-- FATFIT schema. Run in the Supabase SQL editor.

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
  enlace text,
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
  enlace text,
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
with check (
  auth.uid() = user_id
  and (
    receta_global_id is null
    or exists (
      select 1
      from public.recetas_globales
      where recetas_globales.id = receta_global_id
        and recetas_globales.user_id = auth.uid()
    )
  )
);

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
  objetivo text not null check (objetivo in ('perder', 'mantener', 'ganar', 'ganar_peso', 'comer_mejor')),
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
  if raw_goal in ('perder', 'mantener', 'ganar', 'ganar_peso', 'comer_mejor')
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
drop policy if exists cache_productos_super_update on public.cache_productos_super;
drop policy if exists cache_productos_super_delete on public.cache_productos_super;

revoke all on table public.cache_productos_super from anon;
revoke insert, update, delete on table public.cache_productos_super from authenticated;
grant select on table public.cache_productos_super to authenticated;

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
drop policy if exists alias_busqueda_super_update on public.alias_busqueda_super;

revoke all on table public.alias_busqueda_super from anon;
revoke insert, update, delete on table public.alias_busqueda_super from authenticated;
grant select on table public.alias_busqueda_super to authenticated;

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

-- Gimnasio: rutinas personales e historial de entrenamientos.
-- Vuelve a ejecutar este bloque si la base ya existía.

create table if not exists public.rutinas_gym (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  nombre text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (length(btrim(nombre)) > 0)
);

create table if not exists public.rutina_ejercicios (
  id uuid primary key default gen_random_uuid(),
  rutina_id uuid not null references public.rutinas_gym (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_id text not null,
  orden integer not null check (orden >= 0),
  series_objetivo integer not null default 3 check (series_objetivo > 0),
  reps_objetivo integer not null default 10 check (reps_objetivo > 0),
  peso_objetivo_kg numeric(8, 2) not null default 0 check (peso_objetivo_kg >= 0),
  descanso_seg integer not null default 90 check (descanso_seg >= 0),
  created_at timestamptz not null default now(),
  check (length(btrim(exercise_id)) > 0)
);

create table if not exists public.entrenamientos_gym (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  rutina_id uuid references public.rutinas_gym (id) on delete set null,
  nombre text not null,
  iniciado_at timestamptz not null default now(),
  finalizado_at timestamptz,
  duracion_seg integer not null default 0 check (duracion_seg >= 0),
  volumen_total numeric(12, 2) not null default 0 check (volumen_total >= 0),
  created_at timestamptz not null default now(),
  check (length(btrim(nombre)) > 0)
);

create table if not exists public.entrenamiento_series (
  id uuid primary key default gen_random_uuid(),
  entrenamiento_id uuid not null references public.entrenamientos_gym (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_id text not null,
  orden_ejercicio integer not null check (orden_ejercicio >= 0),
  serie_num integer not null check (serie_num > 0),
  peso_kg numeric(8, 2) not null default 0 check (peso_kg >= 0),
  reps integer not null default 0 check (reps >= 0),
  completada boolean not null default false,
  created_at timestamptz not null default now(),
  check (length(btrim(exercise_id)) > 0)
);

create index if not exists rutinas_gym_user_id_idx on public.rutinas_gym (user_id);
create index if not exists rutinas_gym_user_updated_idx on public.rutinas_gym (user_id, updated_at desc);
create index if not exists rutina_ejercicios_user_id_idx on public.rutina_ejercicios (user_id);
create index if not exists rutina_ejercicios_rutina_id_idx on public.rutina_ejercicios (rutina_id, orden);
create index if not exists entrenamientos_gym_user_id_idx on public.entrenamientos_gym (user_id);
create index if not exists entrenamientos_gym_user_fin_idx on public.entrenamientos_gym (user_id, finalizado_at desc);
create index if not exists entrenamientos_gym_rutina_id_idx on public.entrenamientos_gym (rutina_id);
create index if not exists entrenamiento_series_user_id_idx on public.entrenamiento_series (user_id);
create index if not exists entrenamiento_series_entrenamiento_id_idx
  on public.entrenamiento_series (entrenamiento_id, orden_ejercicio, serie_num);

alter table public.rutinas_gym enable row level security;
alter table public.rutina_ejercicios enable row level security;
alter table public.entrenamientos_gym enable row level security;
alter table public.entrenamiento_series enable row level security;

drop policy if exists rutinas_gym_all_own on public.rutinas_gym;
create policy rutinas_gym_all_own
on public.rutinas_gym
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists rutina_ejercicios_all_own on public.rutina_ejercicios;
create policy rutina_ejercicios_all_own
on public.rutina_ejercicios
for all
to authenticated
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.rutinas_gym r
    where r.id = rutina_id
      and r.user_id = (select auth.uid())
  )
);

drop policy if exists entrenamientos_gym_all_own on public.entrenamientos_gym;
create policy entrenamientos_gym_all_own
on public.entrenamientos_gym
for all
to authenticated
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and (
    rutina_id is null
    or exists (
      select 1
      from public.rutinas_gym r
      where r.id = rutina_id
        and r.user_id = (select auth.uid())
    )
  )
);

drop policy if exists entrenamiento_series_all_own on public.entrenamiento_series;
create policy entrenamiento_series_all_own
on public.entrenamiento_series
for all
to authenticated
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.entrenamientos_gym e
    where e.id = entrenamiento_id
      and e.user_id = (select auth.uid())
  )
);

revoke all on table public.rutinas_gym from anon;
revoke all on table public.rutina_ejercicios from anon;
revoke all on table public.entrenamientos_gym from anon;
revoke all on table public.entrenamiento_series from anon;

grant select, insert, update, delete on table public.rutinas_gym to authenticated;
grant select, insert, update, delete on table public.rutina_ejercicios to authenticated;
grant select, insert, update, delete on table public.entrenamientos_gym to authenticated;
grant select, insert, update, delete on table public.entrenamiento_series to authenticated;

-- Programa combinado: datos de entreno, objetivo ganar_peso y programa semanal.
-- Vuelve a ejecutar este bloque si la base ya existía.

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'perfil_nutricion'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%objetivo%'
  loop
    execute format('alter table public.perfil_nutricion drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.perfil_nutricion
  drop constraint if exists perfil_nutricion_objetivo_check;

alter table public.perfil_nutricion
  add constraint perfil_nutricion_objetivo_check
  check (objetivo in ('perder', 'mantener', 'ganar', 'ganar_peso', 'comer_mejor'));

create table if not exists public.perfil_entreno (
  user_id uuid primary key references auth.users (id) on delete cascade,
  peso_kg numeric(6, 2) not null check (peso_kg >= 30 and peso_kg <= 300),
  altura_cm numeric(5, 1) not null check (altura_cm >= 120 and altura_cm <= 230),
  edad smallint not null check (edad >= 14 and edad <= 90),
  sexo text not null check (sexo in ('hombre', 'mujer', 'otro')),
  dias_entreno smallint not null check (dias_entreno >= 2 and dias_entreno <= 6),
  lugar text not null check (lugar in ('gimnasio', 'casa', 'ambos')),
  equipo_casa text[] not null default '{}',
  musculos text[] not null default '{}',
  estilo text not null default 'mixto' check (estilo in ('fuerza', 'hipertrofia', 'resistencia', 'mixto')),
  tomas smallint not null default 4 check (tomas in (3, 4, 5)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint perfil_entreno_equipo_allowed check (
    equipo_casa <@ array[
      'bodyweight', 'dumbbell', 'kettlebell', 'resistance band', 'barbell', 'EZ bar',
      'medicine ball', 'stability ball', 'ab wheel', 'rope', 'weighted',
      'suspension trainer', 'bosu ball', 'roller', 'towel'
    ]::text[]
  ),
  constraint perfil_entreno_musculos_allowed check (
    musculos <@ array[
      'chest', 'back', 'upper legs', 'shoulders', 'upper arms', 'waist', 'cardio', 'full body'
    ]::text[]
  )
);

create table if not exists public.programas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  nombre text not null,
  objetivo text not null check (objetivo in ('perder', 'mantener', 'ganar', 'ganar_peso', 'comer_mejor')),
  lugar text not null check (lugar in ('gimnasio', 'casa', 'ambos')),
  kcal_entreno numeric(8, 2) not null check (kcal_entreno > 0),
  kcal_descanso numeric(8, 2) not null check (kcal_descanso > 0),
  proteinas_g numeric(8, 2) not null check (proteinas_g >= 0),
  hidratos_g numeric(8, 2) not null check (hidratos_g >= 0),
  grasas_g numeric(8, 2) not null check (grasas_g >= 0),
  split jsonb not null default '[]'::jsonb,
  plan_entreno_id uuid references public.planes_diarios (id) on delete set null,
  plan_descanso_id uuid references public.planes_diarios (id) on delete set null,
  estilo text not null default 'mixto' check (estilo in ('fuerza', 'hipertrofia', 'resistencia', 'mixto')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (length(btrim(nombre)) > 0)
);

create index if not exists programas_user_id_idx on public.programas (user_id);
create index if not exists programas_plan_entreno_idx on public.programas (plan_entreno_id);
create index if not exists programas_plan_descanso_idx on public.programas (plan_descanso_id);

alter table public.perfil_entreno enable row level security;
alter table public.programas enable row level security;

drop policy if exists perfil_entreno_all_own on public.perfil_entreno;
create policy perfil_entreno_all_own
on public.perfil_entreno
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists programas_all_own on public.programas;
create policy programas_all_own
on public.programas
for all
to authenticated
using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and (
    plan_entreno_id is null
    or exists (
      select 1
      from public.planes_diarios p
      where p.id = plan_entreno_id
        and p.user_id = (select auth.uid())
    )
  )
  and (
    plan_descanso_id is null
    or exists (
      select 1
      from public.planes_diarios p
      where p.id = plan_descanso_id
        and p.user_id = (select auth.uid())
    )
  )
);

revoke all on table public.perfil_entreno from anon;
revoke all on table public.programas from anon;
grant select, insert, update, delete on table public.perfil_entreno to authenticated;
grant select, insert, update, delete on table public.programas to authenticated;

alter table public.perfil_entreno add column if not exists estilo text not null default 'mixto';
alter table public.perfil_entreno drop constraint if exists perfil_entreno_estilo_check;
alter table public.perfil_entreno
  add constraint perfil_entreno_estilo_check
  check (estilo in ('fuerza', 'hipertrofia', 'resistencia', 'mixto'));

alter table public.programas add column if not exists estilo text not null default 'mixto';
alter table public.programas drop constraint if exists programas_estilo_check;
alter table public.programas
  add constraint programas_estilo_check
  check (estilo in ('fuerza', 'hipertrofia', 'resistencia', 'mixto'));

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
  if raw_goal in ('perder', 'mantener', 'ganar', 'ganar_peso', 'comer_mejor')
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

-- Enlace del vídeo o de la página desde la que se importó la receta.
-- Vuelve a ejecutar este bloque si la base ya existía.

alter table public.recetas add column if not exists enlace text;
alter table public.recetas_globales add column if not exists enlace text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'recetas_enlace_http'
  ) then
    alter table public.recetas
      add constraint recetas_enlace_http
      check (enlace is null or (char_length(enlace) <= 2000 and enlace ~ '^https?://'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'recetas_globales_enlace_http'
  ) then
    alter table public.recetas_globales
      add constraint recetas_globales_enlace_http
      check (enlace is null or (char_length(enlace) <= 2000 and enlace ~ '^https?://'));
  end if;
end $$;

-- Auditoría: caché compartida, cupos de API, límites de texto e índices.
-- Vuelve a ejecutar este bloque si la base ya existía.

create table if not exists public.uso_api (
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null,
  window_start timestamptz not null,
  hits integer not null default 0 check (hits >= 0),
  primary key (user_id, endpoint, window_start)
);

alter table public.uso_api enable row level security;
revoke all on table public.uso_api from anon, authenticated;

create table if not exists public.uso_auth (
  clave text primary key,
  window_start timestamptz not null,
  hits integer not null default 0 check (hits >= 0)
);

alter table public.uso_auth enable row level security;
revoke all on table public.uso_auth from anon, authenticated;

create or replace function public.consumir_cupo_api(
  p_endpoint text,
  p_max integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  bucket timestamptz;
  current_hits integer;
begin
  if uid is null then
    return false;
  end if;
  if p_endpoint is null or char_length(btrim(p_endpoint)) = 0 or char_length(p_endpoint) > 40 then
    return false;
  end if;
  if p_max is null or p_max < 1 or p_max > 500 then
    return false;
  end if;
  if p_window_seconds is null or p_window_seconds < 60 or p_window_seconds > 86400 then
    return false;
  end if;
  bucket := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.uso_api (user_id, endpoint, window_start, hits)
  values (uid, p_endpoint, bucket, 1)
  on conflict (user_id, endpoint, window_start)
  do update set hits = public.uso_api.hits + 1
  returning hits into current_hits;
  return current_hits <= p_max;
end;
$$;

revoke all on function public.consumir_cupo_api(text, integer, integer) from public;
grant execute on function public.consumir_cupo_api(text, integer, integer) to authenticated;

create or replace function public.consumir_cupo_auth(
  p_clave text,
  p_max integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  bucket timestamptz;
  current_hits integer;
begin
  if p_clave is null or p_clave !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  if p_max is null or p_max < 1 or p_max > 50 then
    return false;
  end if;
  if p_window_seconds is null or p_window_seconds < 60 or p_window_seconds > 86400 then
    return false;
  end if;
  bucket := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.uso_auth (clave, window_start, hits)
  values (p_clave, bucket, 1)
  on conflict (clave)
  do update set
    hits = case
      when public.uso_auth.window_start = excluded.window_start then public.uso_auth.hits + 1
      else 1
    end,
    window_start = excluded.window_start
  returning hits into current_hits;
  return current_hits <= p_max;
end;
$$;

revoke all on function public.consumir_cupo_auth(text, integer, integer) from public;
grant execute on function public.consumir_cupo_auth(text, integer, integer) to anon, authenticated;

create or replace function public.reemplazar_cache_productos_super(
  p_consulta text,
  p_productos jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  fuente text;
  precio numeric;
begin
  if auth.uid() is null then
    raise exception 'unauthorized';
  end if;
  if p_consulta is null or char_length(btrim(p_consulta)) = 0 or char_length(p_consulta) > 120 then
    raise exception 'invalid';
  end if;
  if p_productos is null or jsonb_typeof(p_productos) <> 'array' or jsonb_array_length(p_productos) > 200 then
    raise exception 'invalid';
  end if;
  delete from public.cache_productos_super where consulta = p_consulta;
  for item in select value from jsonb_array_elements(p_productos)
  loop
    fuente := item->>'fuente';
    precio := coalesce((item->>'precio')::numeric, -1);
    if fuente not in ('mercadona_direct', 'tracce', 'superfudis', 'open_prices') then
      raise exception 'invalid';
    end if;
    if precio < 0 then
      raise exception 'invalid';
    end if;
    insert into public.cache_productos_super (
      consulta, supermercado, nombre_producto, precio, precio_unidad, unidad, imagen_url, producto_url, fuente, updated_at
    ) values (
      p_consulta,
      left(btrim(item->>'supermercado'), 80),
      left(btrim(item->>'nombre_producto'), 160),
      precio,
      nullif(item->>'precio_unidad', '')::numeric,
      nullif(left(btrim(coalesce(item->>'unidad', '')), 20), ''),
      nullif(left(btrim(coalesce(item->>'imagen_url', '')), 2000), ''),
      nullif(left(btrim(coalesce(item->>'producto_url', '')), 2000), ''),
      fuente,
      now()
    );
  end loop;
end;
$$;

revoke all on function public.reemplazar_cache_productos_super(text, jsonb) from public;
grant execute on function public.reemplazar_cache_productos_super(text, jsonb) to authenticated;

create or replace function public.guardar_alias_busqueda_super(
  p_consulta text,
  p_aliases text[],
  p_origen text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  alias_item text;
begin
  if auth.uid() is null then
    raise exception 'unauthorized';
  end if;
  if p_consulta is null or char_length(btrim(p_consulta)) = 0 or char_length(p_consulta) > 80 then
    raise exception 'invalid';
  end if;
  if p_origen not in ('semilla', 'gemini') then
    raise exception 'invalid';
  end if;
  if p_aliases is null or coalesce(array_length(p_aliases, 1), 0) > 8 then
    raise exception 'invalid';
  end if;
  foreach alias_item in array p_aliases
  loop
    if alias_item is null or char_length(btrim(alias_item)) = 0 or char_length(alias_item) > 80 then
      continue;
    end if;
    if btrim(alias_item) = btrim(p_consulta) then
      continue;
    end if;
    insert into public.alias_busqueda_super (consulta, alias, origen)
    values (btrim(p_consulta), btrim(alias_item), p_origen)
    on conflict (consulta, alias) do nothing;
  end loop;
end;
$$;

revoke all on function public.guardar_alias_busqueda_super(text, text[], text) from public;
grant execute on function public.guardar_alias_busqueda_super(text, text[], text) to authenticated;

create index if not exists recetas_globales_user_created_idx
  on public.recetas_globales (user_id, created_at desc);
create index if not exists ingredientes_globales_user_id_idx
  on public.ingredientes_globales (user_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'recetas_nombre_len') then
    alter table public.recetas
      add constraint recetas_nombre_len check (char_length(btrim(nombre)) between 1 and 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lista_compra_nombre_custom_len') then
    alter table public.lista_compra
      add constraint lista_compra_nombre_custom_len
      check (nombre_custom is null or char_length(btrim(nombre_custom)) between 1 and 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'productos_nombre_len') then
    alter table public.productos
      add constraint productos_nombre_len check (char_length(btrim(nombre)) between 1 and 120);
  end if;
end $$;

create or replace function public.incrementar_cantidad_lista(
  p_id uuid,
  p_delta numeric
) returns numeric
language plpgsql
security invoker
set search_path = public
as $$
declare
  nueva numeric;
begin
  if auth.uid() is null then
    raise exception 'unauthorized';
  end if;
  if p_delta is null or p_delta <= 0 or p_delta > 10000 then
    raise exception 'invalid';
  end if;
  update public.lista_compra
    set cantidad = cantidad + p_delta,
        comprado = false
    where id = p_id
      and user_id = auth.uid()
    returning cantidad into nueva;
  if nueva is null then
    raise exception 'missing';
  end if;
  return nueva;
end;
$$;

revoke all on function public.incrementar_cantidad_lista(uuid, numeric) from public;
grant execute on function public.incrementar_cantidad_lista(uuid, numeric) to authenticated;

create table if not exists public.trabajos_ia (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tipo text not null,
  estado text not null check (estado in ('pendiente', 'listo', 'error')),
  resultado jsonb,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists trabajos_ia_user_created_idx
  on public.trabajos_ia (user_id, created_at desc);

alter table public.trabajos_ia enable row level security;

drop policy if exists trabajos_ia_own on public.trabajos_ia;
create policy trabajos_ia_own
on public.trabajos_ia
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

revoke all on table public.trabajos_ia from anon;
grant select, insert, update on table public.trabajos_ia to authenticated;

create table if not exists public.uso_tracce (
  id integer primary key default 1 check (id = 1),
  last_call_at timestamptz not null default now()
);

insert into public.uso_tracce (id, last_call_at)
values (1, now() - interval '2 seconds')
on conflict (id) do nothing;

alter table public.uso_tracce enable row level security;
revoke all on table public.uso_tracce from anon, authenticated;

create or replace function public.esperar_cupo_tracce(p_min_interval_ms integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  last_at timestamptz;
  wait_ms integer;
begin
  if auth.uid() is null then
    raise exception 'unauthorized';
  end if;
  if p_min_interval_ms is null or p_min_interval_ms < 200 or p_min_interval_ms > 10000 then
    p_min_interval_ms := 1100;
  end if;
  select last_call_at into last_at from public.uso_tracce where id = 1 for update;
  wait_ms := greatest(
    0,
    p_min_interval_ms - floor(extract(epoch from (now() - last_at)) * 1000)::integer
  );
  update public.uso_tracce
    set last_call_at = now() + make_interval(secs => wait_ms / 1000.0)
    where id = 1;
  return wait_ms;
end;
$$;

revoke all on function public.esperar_cupo_tracce(integer) from public;
grant execute on function public.esperar_cupo_tracce(integer) to authenticated;

create or replace function public.listar_recetas_comunidad(
  p_limit integer default 24,
  p_offset integer default 0,
  p_sort text default 'recent',
  p_tipo text default null,
  p_metodo text default null,
  p_query text default null,
  p_user_ids uuid[] default null
)
returns table (
  id uuid,
  user_id uuid,
  nombre text,
  tipo_comida text,
  metodos_coccion text[],
  tiempo_min integer,
  preparacion text[],
  ingredientes jsonb,
  imagen_url text,
  enlace text,
  created_at timestamptz,
  votos_total bigint,
  votos_mes bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  safe_limit integer;
  safe_offset integer;
  needle text;
  month_start timestamptz;
  month_end timestamptz;
begin
  safe_limit := greatest(1, least(coalesce(p_limit, 24), 48));
  safe_offset := greatest(0, coalesce(p_offset, 0));
  needle := nullif(replace(replace(trim(coalesce(p_query, '')), '%', ''), '_', ''), '');
  month_start := date_trunc('month', now());
  month_end := month_start + interval '1 month';

  return query
  select
    r.id,
    r.user_id,
    r.nombre,
    r.tipo_comida,
    r.metodos_coccion,
    r.tiempo_min,
    r.preparacion,
    r.ingredientes,
    r.imagen_url,
    r.enlace,
    r.created_at,
    coalesce(v.total, 0) as votos_total,
    coalesce(v.mes, 0) as votos_mes
  from public.recetas_globales r
  left join lateral (
    select
      count(*)::bigint as total,
      count(*) filter (where vr.created_at >= month_start and vr.created_at < month_end)::bigint as mes
    from public.votos_recetas vr
    where vr.receta_global_id = r.id
  ) v on true
  where (p_tipo is null or p_tipo = '' or r.tipo_comida = p_tipo)
    and (p_metodo is null or p_metodo = '' or p_metodo = any (r.metodos_coccion))
    and (p_user_ids is null or r.user_id = any (p_user_ids))
    and (
      needle is null
      or r.nombre ilike '%' || needle || '%'
      or r.ingredientes::text ilike '%' || needle || '%'
    )
  order by
    case when p_sort = 'month' then coalesce(v.mes, 0) else 0 end desc,
    r.created_at desc
  limit safe_limit
  offset safe_offset;
end;
$$;

revoke all on function public.listar_recetas_comunidad(integer, integer, text, text, text, text, uuid[]) from public;
grant execute on function public.listar_recetas_comunidad(integer, integer, text, text, text, text, uuid[]) to authenticated, service_role;

create or replace function public.banco_ingredientes_comunidad(p_query text default null)
returns table (
  clave text,
  nombre text,
  categoria text,
  kcal_100g numeric
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  needle text;
begin
  needle := nullif(replace(replace(trim(coalesce(p_query, '')), '%', ''), '_', ''), '');

  return query
  select
    lower(regexp_replace(trim(i.nombre), '\s+', ' ', 'g')) as clave,
    (array_agg(trim(i.nombre) order by length(trim(i.nombre)) desc, trim(i.nombre)))[1] as nombre,
    coalesce(mode() within group (order by i.categoria), 'otros') as categoria,
    percentile_cont(0.5) within group (order by i.kcal_100g) as kcal_100g
  from public.ingredientes_globales i
  where needle is null or i.nombre ilike '%' || needle || '%'
  group by lower(regexp_replace(trim(i.nombre), '\s+', ' ', 'g'))
  order by 2;
end;
$$;

revoke all on function public.banco_ingredientes_comunidad(text) from public;
grant execute on function public.banco_ingredientes_comunidad(text) to authenticated, service_role;

-- Verificación de correo diferida: el usuario entra al registrarse y confirma después.
-- Vuelve a ejecutar este bloque si la base ya existía.
-- En Authentication → Providers → Email hay que desactivar Confirm email.

alter table public.perfiles add column if not exists email_verified boolean;

update public.perfiles
set email_verified = true
where email_verified is null;

alter table public.perfiles alter column email_verified set default false;
alter table public.perfiles alter column email_verified set not null;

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
    insert into public.perfiles (user_id, username, display_name, bio, ciudad, intereses, email_verified)
    values (new.id, raw_name, raw_display, raw_bio, raw_city, raw_interests, false);
  exception
    when unique_violation then
      raise exception 'username_taken';
  end;

  raw_goal := coalesce(new.raw_user_meta_data ->> 'objetivo', '');
  raw_diet := coalesce(new.raw_user_meta_data ->> 'dieta', '');
  if raw_goal in ('perder', 'mantener', 'ganar', 'ganar_peso', 'comer_mejor')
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

revoke insert, update on table public.perfiles from authenticated;
grant insert (user_id, username, display_name, bio, ciudad, intereses) on table public.perfiles to authenticated;
grant update (username, display_name, bio, ciudad, intereses) on table public.perfiles to authenticated;
grant select, insert, update on table public.perfiles to service_role;
