-- Ejecuta este script en el SQL Editor de tu proyecto gratuito en Supabase
-- para habilitar persistencia en la nube con acceso privado por usuario.

create table if not exists public.students (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  hourly_rate numeric(10, 2) not null default 12,
  default_hours numeric(10, 2) not null default 2,
  notes text default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.entries (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  student_id text not null references public.students(id) on delete cascade,
  date date not null,
  type text not null check (type in ('Clase', 'Pago')),
  payment numeric(10, 2),
  hours numeric(10, 2),
  seq integer not null default 0,
  note text default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_students_user on public.students(user_id);
create index if not exists idx_entries_student_date on public.entries(student_id, date, seq);

alter table public.students enable row level security;
alter table public.entries enable row level security;

create policy "Users manage own students"
  on public.students
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own entries"
  on public.entries
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
