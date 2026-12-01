CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT '',
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_verifications (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  otp_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  last_sent_at timestamptz NOT NULL DEFAULT now(),
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS email_verifications_pending_email_idx ON email_verifications (email) WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS email_verifications_expires_idx ON email_verifications (expires_at);

CREATE TABLE IF NOT EXISTS password_resets (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  otp_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  last_sent_at timestamptz NOT NULL DEFAULT now(),
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS password_resets_pending_user_idx ON password_resets (user_id) WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS password_resets_expires_idx ON password_resets (expires_at);

CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('bot', 'website')),
  name text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  icon text NOT NULL DEFAULT 'bot',
  hue text NOT NULL DEFAULT 'cyan',
  features jsonb NOT NULL DEFAULT '[]',
  plans jsonb NOT NULL DEFAULT '[]',
  delivery text NOT NULL DEFAULT '',
  popular boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  brand_name text NOT NULL,
  announcement text NOT NULL DEFAULT '',
  hero_title text NOT NULL DEFAULT '',
  hero_highlight text NOT NULL DEFAULT '',
  hero_subtitle text NOT NULL DEFAULT '',
  support_telegram text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  product_name text NOT NULL DEFAULT '',
  plan_name text NOT NULL,
  price integer NOT NULL DEFAULT 0,
  project_name text NOT NULL,
  telegram text NOT NULL,
  customer_name text NOT NULL DEFAULT '',
  customer_email text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Setting up', 'Live', 'Cancelled')),
  bot_token_hint text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_ref text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_utr text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS expires_at timestamptz;
CREATE INDEX IF NOT EXISTS orders_expires_idx ON orders (expires_at);
CREATE INDEX IF NOT EXISTS orders_payment_ref_idx ON orders (payment_ref);
CREATE INDEX IF NOT EXISTS orders_user_id_created_idx ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);

CREATE TABLE IF NOT EXISTS bot_tokens (
  order_id uuid PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  token text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS custom_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  details text NOT NULL,
  budget text NOT NULL DEFAULT '',
  telegram text NOT NULL,
  customer_name text NOT NULL DEFAULT '',
  customer_email text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Reviewing', 'Quoted', 'Closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS custom_requests_user_created_idx ON custom_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS custom_requests_created_idx ON custom_requests (created_at DESC);


INSERT INTO site_settings (id,brand_name,announcement,hero_title,hero_highlight,hero_subtitle,support_telegram)
VALUES (1,'ApnaTech','','Telegram bots & websites,','ready to launch.','Pick a ready-made bot or website, choose a low-price plan and relax. We deploy it, host it and keep it running for you.','')
ON CONFLICT (id) DO NOTHING;
-- Additive columns (safe to re-run)
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url text NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS theme_mode text NOT NULL DEFAULT 'auto';
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS theme_fixed text NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS cloudinary_cloud_name text NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS cloudinary_upload_preset text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_note text NOT NULL DEFAULT '';

-- User bans (safe to re-run)
ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS ban_reason text NOT NULL DEFAULT '';

-- Warnings and messages from the admin to one customer (safe to re-run)
CREATE TABLE IF NOT EXISTS user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'notice' CHECK (kind IN ('warning', 'notice')),
  message text NOT NULL,
  seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_notifications_user_created_idx ON user_notifications (user_id, created_at DESC);
