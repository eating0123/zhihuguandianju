-- ============================================================
-- 摊牌 · Supabase 建表与权限（RLS）参考脚本
-- 说明：当前仓库的多设备同步默认使用浏览器本地方案
-- （BroadcastChannel + localStorage）。如需真实跨手机同步，
-- 可用下表结构替换 src/sync/transport.ts 的传输实现。
-- 关键点：秘密选择（sacrifices）在“揭晓前”对其他玩家不可见，
-- 通过 RLS + 仅房主/揭晓后可读的视图实现数据隔离。
-- ============================================================

create extension if not exists "pgcrypto";

-- 房间
create table if not exists game_rooms (
  code        text primary key default encode(gen_random_bytes(4), 'base64') filter (code is null),
  relation    text not null,
  custom_note text,
  mode        text not null default 'multi',
  demo        boolean not null default false,
  state       jsonb not null,            -- 仅存放“可公开”的部分（阶段、公开事件、匿名分布等）
  created_at  timestamptz not null default now()
);

-- 玩家
create table if not exists players (
  id          text not null,
  room_code   text not null references game_rooms(code) on delete cascade,
  name        text not null,
  is_host     boolean not null default false,
  primary key (room_code, id)
);

-- 轮次（公开信息）
create table if not exists game_rounds (
  room_code   text not null references game_rooms(code) on delete cascade,
  round_number int not null,
  event       jsonb not null,
  focus_player text,
  anonymous   jsonb not null default '[]',
  primary key (room_code, round_number)
);

-- 秘密选择（揭晓前仅房主与本人可见）
create table if not exists sacrifices (
  room_code   text not null references game_rooms(code) on delete cascade,
  round_number int not null,
  player_id   text not null,
  card_id     text not null,
  meaning     text,
  revealed    boolean not null default false,
  primary key (room_code, round_number, player_id)
);

-- 预测（仅涉及预测者本人与焦点玩家公开结果）
create table if not exists predictions (
  room_code   text not null references game_rooms(code) on delete cascade,
  round_number int not null,
  predictor_id text not null,
  target_id    text not null,
  predicted_card_id text not null,
  primary key (room_code, round_number, predictor_id)
);

-- 身份猜测（揭晓前仅本人可见）
create table if not exists identity_guesses (
  room_code   text not null references game_rooms(code) on delete cascade,
  round_number int not null,
  guesser_id  text not null,
  guessed_player_id text not null,
  primary key (room_code, round_number, guesser_id)
);

-- ===== 行级安全（RLS） =====
alter table game_rooms      enable row level security;
alter table players         enable row level security;
alter table game_rounds     enable row level security;
alter table sacrifices      enable row level security;
alter table predictions     enable row level security;
alter table identity_guesses enable row level security;

-- 玩家可读自己参与的房间
create policy "participants read room"
  on game_rooms for select
  using ( code in (select room_code from players where name = current_setting('request.jwt.claims', true)::json->>'name') );

-- 秘密选择：仅本人或已揭晓后可读
create policy "sacrifice visible to self or after reveal"
  on sacrifices for select
  using ( revealed = true or player_id = auth.uid()::text );

-- 身份猜测：仅本人可读
create policy "identity guess visible to self"
  on identity_guesses for select
  using ( guesser_id = auth.uid()::text );

-- 其余表：房间参与者可读、房主可写（此处省略详细策略，按项目需要补充）
