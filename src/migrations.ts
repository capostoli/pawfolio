export interface Migration {
  version: number;
  sql: string;
}

export const migrations: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE accounts (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        created_at TEXT NOT NULL
      );

      CREATE TABLE profiles (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('human', 'pet')),
        handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name TEXT NOT NULL,
        bio TEXT NOT NULL DEFAULT '',
        account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
        species TEXT,
        breed TEXT,
        created_at TEXT NOT NULL,
        CHECK (
          (kind = 'human' AND account_id IS NOT NULL AND species IS NULL) OR
          (kind = 'pet' AND account_id IS NULL AND species IS NOT NULL)
        )
      );
      CREATE UNIQUE INDEX profiles_one_human_per_account ON profiles(account_id) WHERE kind = 'human';

      CREATE TABLE guardianships (
        pet_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        human_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('owner', 'co_guardian')),
        created_at TEXT NOT NULL,
        PRIMARY KEY (pet_id, human_id)
      );
      CREATE INDEX guardianships_by_human ON guardianships(human_id);

      CREATE TABLE friendships (
        requester_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        addressee_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
        created_at TEXT NOT NULL,
        responded_at TEXT,
        PRIMARY KEY (requester_id, addressee_id),
        CHECK (requester_id <> addressee_id)
      );
      CREATE UNIQUE INDEX friendships_one_per_pair
        ON friendships(min(requester_id, addressee_id), max(requester_id, addressee_id));
      CREATE INDEX friendships_by_addressee ON friendships(addressee_id);
    `,
  },
  {
    version: 2,
    sql: `
      CREATE TABLE blocks (
        blocker_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        blocked_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (blocker_id, blocked_id),
        CHECK (blocker_id <> blocked_id)
      );
      CREATE INDEX blocks_by_blocked ON blocks(blocked_id);
    `,
  },
  {
    version: 3,
    sql: `
      CREATE TABLE playdates (
        from_pet_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        to_pet_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        requested_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
        created_at TEXT NOT NULL,
        PRIMARY KEY (from_pet_id, to_pet_id),
        CHECK (from_pet_id <> to_pet_id)
      );
      CREATE UNIQUE INDEX playdates_one_per_pair
        ON playdates(min(from_pet_id, to_pet_id), max(from_pet_id, to_pet_id));
      CREATE INDEX playdates_by_to ON playdates(to_pet_id);
    `,
  },
  {
    version: 4,
    sql: `
      ALTER TABLE profiles ADD COLUMN birthday TEXT CHECK (birthday IS NULL OR birthday GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]');
      ALTER TABLE profiles ADD COLUMN remembered_at TEXT;
    `,
  },
  {
    version: 5,
    sql: `
      CREATE TABLE follows (
        follower_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        followee_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (follower_id, followee_id),
        CHECK (follower_id <> followee_id)
      );
      CREATE INDEX follows_by_followee ON follows(followee_id);
    `,
  },
  {
    version: 6,
    sql: `
      CREATE TABLE posts (
        id TEXT PRIMARY KEY,
        author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        caption TEXT NOT NULL DEFAULT '',
        visibility TEXT NOT NULL CHECK (visibility IN ('public', 'friends', 'private')),
        created_at TEXT NOT NULL,
        edited_at TEXT
      );
      CREATE INDEX posts_by_author ON posts(author_id, created_at DESC);
      CREATE INDEX posts_by_time ON posts(created_at DESC, id DESC);

      CREATE TABLE post_pets (
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        pet_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        PRIMARY KEY (post_id, pet_id)
      );
      CREATE INDEX post_pets_by_pet ON post_pets(pet_id);

      CREATE TABLE post_media (
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('image', 'video')),
        url TEXT NOT NULL,
        alt TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (post_id, position)
      );
    `,
  },
  {
    version: 7,
    sql: `
      CREATE TABLE likes (
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        acted_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (post_id, profile_id)
      );
      CREATE INDEX likes_by_profile ON likes(profile_id);
    `,
  },
  {
    version: 8,
    sql: `
      CREATE TABLE comments (
        id TEXT PRIMARY KEY,
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        acted_by TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX comments_by_post ON comments(post_id, created_at);
    `,
  },
  {
    version: 9,
    sql: `
      CREATE TABLE post_hashtags (
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        tag TEXT NOT NULL,
        PRIMARY KEY (tag, post_id)
      );
    `,
  },
  {
    version: 10,
    sql: `
      CREATE TABLE notifications (
        id TEXT PRIMARY KEY,
        recipient_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        actor_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
        subject_id TEXT,
        created_at TEXT NOT NULL,
        read_at TEXT
      );
      CREATE INDEX notifications_inbox ON notifications(recipient_id, created_at DESC);
    `,
  },
  {
    version: 11,
    sql: `
      CREATE TABLE handle_history (
        old_handle TEXT PRIMARY KEY COLLATE NOCASE,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        changed_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 12,
    sql: `
      ALTER TABLE accounts ADD COLUMN password_hash TEXT;
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        user_agent TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX sessions_by_account ON sessions(account_id);
    `,
  },
  {
    version: 13,
    sql: `
      CREATE TABLE login_failures (
        email TEXT NOT NULL COLLATE NOCASE,
        at TEXT NOT NULL
      );
      CREATE INDEX login_failures_by_email ON login_failures(email, at);
    `,
  },
  {
    version: 14,
    sql: `
      CREATE TABLE external_accounts (
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        provider TEXT NOT NULL CHECK (provider IN ('instagram')),
        external_user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        token_sealed TEXT NOT NULL,
        token_expires_at TEXT NOT NULL,
        connected_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        last_synced_at TEXT,
        import_cursor TEXT,
        PRIMARY KEY (profile_id, provider),
        UNIQUE (provider, external_user_id)
      );
      CREATE TABLE oauth_states (
        state TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        human_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL
      );
      CREATE TABLE imported_media (
        provider TEXT NOT NULL,
        external_media_id TEXT NOT NULL,
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        PRIMARY KEY (provider, external_media_id)
      );
      CREATE TABLE cross_posts (
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'published', 'failed')),
        external_media_id TEXT,
        error TEXT,
        created_at TEXT NOT NULL,
        PRIMARY KEY (post_id, provider)
      );
    `,
  },
  {
    version: 15,
    sql: `
      CREATE TABLE webhook_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider TEXT NOT NULL,
        received_at TEXT NOT NULL,
        payload TEXT NOT NULL,
        processed_at TEXT
      );
    `,
  },
  {
    version: 16,
    sql: `
      ALTER TABLE cross_posts ADD COLUMN pet_id TEXT REFERENCES profiles(id) ON DELETE CASCADE;
      CREATE INDEX cross_posts_by_pet ON cross_posts(pet_id, created_at);
    `,
  },
  {
    version: 17,
    sql: `
      CREATE TABLE reports (
        id TEXT PRIMARY KEY,
        reporter_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        post_id TEXT REFERENCES posts(id) ON DELETE CASCADE,
        reason TEXT NOT NULL CHECK (reason IN ('spam', 'harassment', 'animal_harm', 'not_a_pet', 'other')),
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        resolved_at TEXT,
        UNIQUE (reporter_id, post_id)
      );
    `,
  },
];
