-- Схема «Вечера». Время — целые миллисекунды UTC, деньги не хранятся.

create table if not exists users (
  id            text primary key,
  email         text unique,
  phone         text unique,
  name          text,
  created_at    integer not null
);

create table if not exists auth_codes (
  id            text primary key,
  target        text not null,
  channel       text not null check (channel in ('email', 'sms')),
  code_hash     text not null,
  attempts      integer not null default 0,
  expires_at    integer not null,
  consumed_at   integer,
  created_at    integer not null,
  ip            text
);
create index if not exists auth_codes_target on auth_codes (target, created_at desc);

create table if not exists sessions (
  id            text primary key,
  user_id       text not null references users (id) on delete cascade,
  created_at    integer not null,
  expires_at    integer not null,
  last_seen_at  integer not null,
  ip            text,
  ua            text
);
create index if not exists sessions_user on sessions (user_id);

create table if not exists events (
  id            text primary key,
  slug          text not null unique,
  owner_id      text not null references users (id) on delete cascade,
  title         text not null,
  place         text,
  lat           real not null,
  lon           real not null,
  starts_at     integer not null,
  ends_at       integer,
  storage_days  integer not null default 90,
  visibility    text not null default 'public' check (visibility in ('public', 'link')),
  disk_provider text,
  -- папка вечера на диске: у Яндекса путь, у Google — id папки
  disk_folder   text,
  created_at    integer not null
);
create index if not exists events_starts on events (starts_at);
create index if not exists events_owner on events (owner_id);

create table if not exists passes (
  id            text primary key,
  event_id      text not null references events (id) on delete cascade,
  name          text,
  created_at    integer not null,
  last_seen_at  integer not null,
  uploads       integer not null default 0,
  bytes         integer not null default 0
);
create index if not exists passes_event on passes (event_id);

create table if not exists photos (
  id               text primary key,
  event_id         text not null references events (id) on delete cascade,
  pass_id          text references passes (id) on delete set null,
  user_id          text references users (id) on delete set null,
  uploader_name    text,
  file_name        text not null,
  bytes            integer not null,
  width            integer,
  height           integer,
  format           text not null,
  original_path    text not null,
  preview_path     text not null,
  -- где лежит оригинал: на диске участника или в старом локальном хранилище
  storage          text not null default 'local' check (storage in ('local', 'disk')),
  disk_provider    text,
  disk_path        text,
  -- пропал с диска: карточка гаснет, превью убираем
  disk_state       text not null default 'ok' check (disk_state in ('ok', 'missing')),
  -- скрыт организатором: из галереи и портфолио уходит, файл остаётся
  hidden_at        integer,
  hidden_by        text references users (id) on delete set null,
  -- подпись автора: имя из аккаунта, у анонимного кадра пусто
  author_name      text,
  author_user_id   text references users (id) on delete set null,
  taken_at         integer,
  created_at       integer not null,
  expires_at       integer
);
create index if not exists photos_event on photos (event_id, created_at);

create table if not exists disks (
  user_id       text not null references users (id) on delete cascade,
  provider      text not null,
  account       text,
  limit_gb      integer not null default 100,
  refresh_token text,
  -- папка «event.photos / вечера»: у Google — id, у Яндекса не нужна
  folder_id     text,
  connected_at  integer,
  primary key (user_id, provider)
);

-- Адрес мероприятия: из названия кириллицей и короткий хвост. Прежние адреса живут как алиасы.
create table if not exists event_slugs (
  slug       text primary key,
  event_id   text not null references events (id) on delete cascade,
  is_current integer not null default 0,
  created_at integer not null
);
create index if not exists event_slugs_event on event_slugs (event_id);

-- Именное приглашение: читаемое имя гостя и секрет в шесть знаков.
create table if not exists invites (
  id           text primary key,
  event_id     text not null references events (id) on delete cascade,
  name         text not null,
  guest_slug   text not null,
  secret       text not null unique,
  created_at   integer not null,
  last_seen_at integer,
  uploads      integer not null default 0
);
create index if not exists invites_event on invites (event_id);
