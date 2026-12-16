-- FocusFlow AI 資料庫
-- 用法：Supabase → SQL Editor → New query → 貼上整份 → Run
-- 可以重複執行（已存在的東西會略過或覆蓋）

create extension if not exists vector;

-- ---------- 資料表 ----------

-- 使用者基本資料（帳號密碼由 Supabase Auth 管理）
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  name text not null default '',
  role text not null default 'student' check (role in ('student', 'teacher')),
  created_at timestamptz not null default now()
);

create table if not exists courses (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now()
);

create table if not exists enrollments (
  course_id uuid not null references courses(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (course_id, student_id)
);

create table if not exists videos (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses(id) on delete cascade,
  youtube_id text not null,
  title text not null default '',
  duration_sec real,
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed')),
  error_message text,
  created_at timestamptz not null default now(),
  unique (course_id, youtube_id)
);

-- 影片切出的片段與向量
create table if not exists segments (
  id bigserial primary key,
  video_id uuid not null references videos(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  start_sec real not null,
  end_sec real not null,
  text text not null,
  embedding vector(768) not null
);
create index if not exists segments_course_idx on segments(course_id);
create index if not exists segments_embedding_idx on segments using hnsw (embedding vector_cosine_ops);

-- 問答紀錄。sources 存回答當下引用片段的快照；practice 記錄學生對模擬題的選擇
create table if not exists questions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  question text not null,
  answer text not null default '',
  status text not null check (status in ('answered', 'no_evidence')),
  sources jsonb not null default '[]',
  practice text,
  created_at timestamptz not null default now()
);
create index if not exists questions_student_day_idx on questions(student_id, created_at);
create index if not exists questions_course_idx on questions(course_id, created_at);

-- ---------- 新帳號自動建立 profile（預設是學生） ----------

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function handle_new_user();

-- ---------- 向量搜尋：在某門課裡找最接近的片段 ----------

create or replace function match_segments(query_embedding vector(768), p_course uuid, match_count int default 5)
returns table (id bigint, video_id uuid, start_sec real, end_sec real, text text, similarity float)
language sql stable as $$
  select s.id, s.video_id, s.start_sec, s.end_sec, s.text,
         1 - (s.embedding <=> query_embedding) as similarity
  from segments s
  where s.course_id = p_course
  order by s.embedding <=> query_embedding
  limit match_count;
$$;

-- ---------- 權限（RLS） ----------
-- 前端只能「讀」，而且只能讀自己有權限的資料。
-- 所有新增、修改、刪除都走後端 API（用 service role 金鑰並在程式裡檢查權限）。

create or replace function owns_course(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from courses where id = c and teacher_id = auth.uid());
$$;

create or replace function can_view_course(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from courses where id = c and teacher_id = auth.uid())
      or exists (select 1 from courses co join enrollments e on e.course_id = co.id
                 where co.id = c and co.status = 'published' and e.student_id = auth.uid());
$$;

alter table profiles enable row level security;
alter table courses enable row level security;
alter table enrollments enable row level security;
alter table videos enable row level security;
alter table segments enable row level security;
alter table questions enable row level security;

drop policy if exists "read own or my students" on profiles;
create policy "read own or my students" on profiles for select using (
  id = auth.uid()
  or exists (select 1 from enrollments e join courses c on c.id = e.course_id
             where e.student_id = profiles.id and c.teacher_id = auth.uid())
);

drop policy if exists "read visible courses" on courses;
create policy "read visible courses" on courses for select using (can_view_course(id));

drop policy if exists "read own enrollments" on enrollments;
create policy "read own enrollments" on enrollments for select using (
  student_id = auth.uid() or owns_course(course_id)
);

drop policy if exists "read videos of visible courses" on videos;
create policy "read videos of visible courses" on videos for select using (can_view_course(course_id));

drop policy if exists "read segments of visible courses" on segments;
create policy "read segments of visible courses" on segments for select using (can_view_course(course_id));

drop policy if exists "read own or my course questions" on questions;
create policy "read own or my course questions" on questions for select using (
  student_id = auth.uid() or owns_course(course_id)
);

-- ---------- 讓網站能透過 API 存取資料表 ----------
-- 新版 Supabase 預設不開放 API 存取新資料表，要自己授權。
-- 前端（authenticated）只能讀，而且能讀哪些列仍由上面的 RLS 決定；寫入一律走後端（service_role）。
grant usage on schema public to authenticated, service_role;
grant select on all tables in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to authenticated, service_role;

-- 模擬題：存下 AI 出的題目，讓學生之後可以在「模擬題紀錄」重新打開
alter table public.questions add column if not exists quiz jsonb;

-- 作業：老師出題，學生繳交
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  description text not null default '',
  due_at timestamptz,
  items jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists assignments_course_idx on public.assignments(course_id);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  answers jsonb not null,
  score int not null,
  total int not null,
  submitted_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);

-- 作業的讀寫都經過後端 API（service role）；前端不能直接讀，避免學生看到正確答案
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
grant select, insert, update, delete on public.assignments, public.submissions to service_role;
