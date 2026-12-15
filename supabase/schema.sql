-- ============================================================
-- AI Image MVP 数据库初始化脚本（Supabase SQL Editor 一次性执行）
-- 包含：profiles / generations / orders 表、RLS 策略、自动送 3 积分触发器、原子积分 RPC
-- ============================================================

-- 1. 用户资料与积分余额表
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  credits integer not null default 3 check (credits >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. 生图历史记录表
create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  prompt text not null,
  aspect_ratio text not null default '1:1',
  provider text not null,
  model text,
  image_url text,
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  cost_credits integer not null default 1,
  error_message text,
  elapsed_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists idx_generations_user_created
  on public.generations (user_id, created_at desc);

-- 3. 支付订单表（阶段 4 双支付通道 Creem + Dodo 幂等落库）
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('creem', 'dodo')),
  external_order_id text not null unique,
  amount_cents integer not null default 0,
  currency text not null default 'USD',
  credits_added integer not null default 0,
  status text not null default 'paid',
  raw_payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_user_created
  on public.orders (user_id, created_at desc);

-- 4. 开启 RLS（行级安全策略）
alter table public.profiles enable row level security;
alter table public.generations enable row level security;
alter table public.orders enable row level security;

-- 用户仅可查看自己的 profile（禁止前端直接改 credits）
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

-- 用户仅可查看自己的生图记录
drop policy if exists "Users can view own generations" on public.generations;
create policy "Users can view own generations"
  on public.generations for select
  using (auth.uid() = user_id);

-- 用户仅可查看自己的订单记录
drop policy if exists "Users can view own orders" on public.orders;
create policy "Users can view own orders"
  on public.orders for select
  using (auth.uid() = user_id);

-- 5. 新用户注册触发器：自动创建 profile 并赠送 3 免费积分
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, credits)
  values (new.id, new.email, 3)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 6. 原子扣减积分函数（仅服务端 service_role 调用，防并发扣成负数）
create or replace function public.deduct_credits(p_user_id uuid, p_amount integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining integer;
begin
  if p_amount <= 0 then
    raise exception 'p_amount must be positive';
  end if;

  update public.profiles
     set credits = credits - p_amount,
         updated_at = now()
   where id = p_user_id
     and credits >= p_amount
  returning credits into v_remaining;

  if not found then
    return -1;
  end if;

  return v_remaining;
end;
$$;

-- 7. 失败自动退回积分函数（仅服务端 service_role 调用）
create or replace function public.refund_credits(p_user_id uuid, p_amount integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_remaining integer;
begin
  if p_amount <= 0 then
    raise exception 'p_amount must be positive';
  end if;

  update public.profiles
     set credits = credits + p_amount,
         updated_at = now()
   where id = p_user_id
  returning credits into v_remaining;

  return coalesce(v_remaining, 0);
end;
$$;

-- 8. 支付订单幂等入库 + 自动加积分函数（供阶段 4 Webhook 调用）
create or replace function public.grant_order_credits(
  p_user_id uuid,
  p_provider text,
  p_external_order_id text,
  p_amount_cents integer,
  p_currency text,
  p_credits_added integer,
  p_raw_payload jsonb
)
returns table(applied boolean, new_credits integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted uuid;
  v_credits integer;
begin
  insert into public.orders (
    user_id, provider, external_order_id, amount_cents, currency, credits_added, status, raw_payload
  )
  values (
    p_user_id, p_provider, p_external_order_id, p_amount_cents, p_currency, p_credits_added, 'paid', p_raw_payload
  )
  on conflict (external_order_id) do nothing
  returning id into v_inserted;

  if v_inserted is null then
    select credits into v_credits from public.profiles where id = p_user_id;
    return query select false, coalesce(v_credits, 0);
    return;
  end if;

  update public.profiles
     set credits = credits + p_credits_added,
         updated_at = now()
   where id = p_user_id
  returning credits into v_credits;

  return query select true, coalesce(v_credits, 0);
end;
$$;

-- 显式授予表与 Schema 权限（兼容新版 Supabase 关闭默认自动暴露 API 权限的安全策略）
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on table public.profiles, public.generations, public.orders to service_role;
grant select on table public.profiles, public.generations, public.orders to authenticated;

-- 收紧 RPC 权限，禁止匿名/普通客户端直接调扣分/加分函数
revoke all on function public.deduct_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public.refund_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public.grant_order_credits(uuid, text, text, integer, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.deduct_credits(uuid, integer) to service_role;
grant execute on function public.refund_credits(uuid, integer) to service_role;
grant execute on function public.grant_order_credits(uuid, text, text, integer, text, integer, jsonb) to service_role;
