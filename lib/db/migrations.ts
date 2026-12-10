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
];
