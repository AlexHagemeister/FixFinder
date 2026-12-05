// `bun run dev:worker`: the app against a Worker running on this machine, with its own local D1 database.
// Starts `wrangler dev` and Vite together. Vite sends /api/data/* and /api/auth/* to the local Worker (see
// vite.config.ts); the AI routes still go to the live Worker, so nobody needs an OpenRouter key.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

const WORKER_PORT = 8787;
const WORKER_URL = `http://localhost:${WORKER_PORT}`;

// wrangler.jsonc serves ./dist, and `wrangler dev` refuses to start when that folder is missing. Only /api/* reaches
// the Worker (run_worker_first), so an empty folder is enough: Vite serves the app itself. dist/ is gitignored.
if (!existsSync("dist")) mkdirSync("dist");

// Sign-in needs its secrets even for the test session. The first run writes a .dev.vars (gitignored) with a random
// session key and placeholder Google values, so the test session works with no setup. Google sign-in itself needs the
// real client ID and secret in place of the placeholders. A .dev.vars that already exists is left alone.
if (!existsSync(".dev.vars")) {
  writeFileSync(
    ".dev.vars",
    [
      "# Local-only secrets for `bun run dev:worker` (scripts/dev-worker.ts). Never commit this file.",
      `BETTER_AUTH_SECRET=${randomBytes(32).toString("base64")}`,
      "GOOGLE_CLIENT_ID=placeholder-for-local-test-session",
      "GOOGLE_CLIENT_SECRET=placeholder-for-local-test-session",
      "",
    ].join("\n"),
  );
}

const run = (cmd: string, args: string[], env: Record<string, string> = {}) =>
  spawn(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } });

// FIXFINDER_TEST_SESSION opens the local-only test session (worker/auth/test-session.ts), which signs the browser in
// as a seeded user without Google. Only this script sets it; the deployed Worker never has it.
const worker = run("bunx", [
  "wrangler", "dev", "--port", String(WORKER_PORT), "--ip", "127.0.0.1",
  "--var", "FIXFINDER_TEST_SESSION:local-only",
]);
const vite = run("bunx", ["vite"], { FIXFINDER_LOCAL_WORKER: WORKER_URL });

const stop = () => {
  worker.kill();
  vite.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

// If either process ends, take the other down with it.
worker.on("exit", () => { stop(); process.exit(0); });
vite.on("exit", () => { stop(); process.exit(0); });
