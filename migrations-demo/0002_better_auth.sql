-- Better Auth's own tables for Google sign-in (issue #74): users, their sessions, their linked Google accounts, and
-- the short-lived values the sign-in round trip keeps. The app's tables in 0001_demo_data.sql point at "user"(id).
--
-- Generated, not hand-written. Everything below these comments is the CLI's output, unchanged:
--   npx auth@1.7.29 generate --config <config> --output <file> -y
-- run against an empty local SQLite file (the CLI cannot reach D1), with a config matching the Worker's: better-auth
-- 1.7.29, basePath /api/auth, Google as the only social provider, no plugins, no extra user fields. If worker/auth/
-- adds a plugin or a field, generate again the same way and add the difference as a new migration. Never edit this one.
--
-- The app reads "user" only for its id and name. Seeded fake users are rows here too, with no session or account.

create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" integer not null, "image" text, "createdAt" date not null, "updatedAt" date not null);

create table "session" ("id" text not null primary key, "expiresAt" date not null, "token" text not null unique, "createdAt" date not null, "updatedAt" date not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);

create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" date, "refreshTokenExpiresAt" date, "scope" text, "password" text, "createdAt" date not null, "updatedAt" date not null);

create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" date not null, "createdAt" date not null, "updatedAt" date not null);

create index "session_userId_idx" on "session" ("userId");

create index "account_userId_idx" on "account" ("userId");

create index "verification_identifier_idx" on "verification" ("identifier");
