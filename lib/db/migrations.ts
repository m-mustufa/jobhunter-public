// Ordered, append-only migrations. Never edit an applied migration: add a new one.
export const MIGRATIONS: ReadonlyArray<{ id: string; sql: string }> = [
  {
    id: "001_users_settings_employers",
    sql: `
      CREATE TABLE users (
        id text PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE user_settings (
        user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        profile jsonb NOT NULL DEFAULT '{}'::jsonb,
        search_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
        preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
        linkedin_enabled boolean NOT NULL DEFAULT false,
        claude_model text,
        claude_key_enc text,
        claude_key_last4 text,
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE user_employers (
        id bigserial PRIMARY KEY,
        user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name text NOT NULL,
        platform text NOT NULL,
        config jsonb NOT NULL DEFAULT '{}'::jsonb,
        enabled boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (user_id, platform, name)
      );
      CREATE INDEX user_employers_user_idx ON user_employers (user_id);
    `,
  },
  {
    id: "002_shared_crawl",
    sql: `
      CREATE TABLE crawl_targets (
        key text PRIMARY KEY,
        adapter text NOT NULL,
        config jsonb NOT NULL,
        last_started_at timestamptz,
        last_finished_at timestamptz,
        last_ok boolean,
        last_error text,
        last_count integer,
        incomplete boolean NOT NULL DEFAULT false
      );

      CREATE TABLE postings (
        target_key text NOT NULL REFERENCES crawl_targets(key) ON DELETE CASCADE,
        external_id text NOT NULL,
        title text NOT NULL,
        location text NOT NULL DEFAULT '',
        location_unknown boolean NOT NULL DEFAULT false,
        apply_link text,
        posted_at timestamptz,
        first_seen_at timestamptz NOT NULL DEFAULT now(),
        last_seen_at timestamptz NOT NULL DEFAULT now(),
        missed integer NOT NULL DEFAULT 0,
        description text,
        PRIMARY KEY (target_key, external_id)
      );
      CREATE INDEX postings_posted_idx ON postings (target_key, posted_at);
    `,
  },
  {
    id: "003_rate_limits",
    sql: `
      CREATE TABLE rate_limits (
        key text NOT NULL,
        window_start timestamptz NOT NULL,
        count integer NOT NULL DEFAULT 0,
        PRIMARY KEY (key, window_start)
      )
    `,
  },
  {
    id: "004_posting_company",
    // Job boards list many employers, so each posting carries its own company name.
    sql: `ALTER TABLE postings ADD COLUMN company text`,
  },
];
