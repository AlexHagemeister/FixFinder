// FixFinder's Worker script. wrangler.jsonc sends only /api/* requests here; the app itself is static files.

import { handleDescribePhoto, type DescribePhotoEnv } from "./describe-photo.ts";
import { handleDraftReport } from "./draft-report.ts";
import { handleFindResponsibleParty } from "./find-responsible-party.ts";
import { listModelCalls, totalModelCalls } from "./model-calls.ts";
import { handleDataRequest, type DataEnv } from "./data/index.ts";
import { currentUser, handleAuthRequest, signOutCookies, type AuthEnv } from "./auth/index.ts";

type Env = DescribePhotoEnv & DataEnv & AuthEnv;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // The record of every model call and its totals (issue #12). Open to anyone with the link: it holds only
    // operation names, models, token counts, and costs.
    if (url.pathname === "/api/model-calls" && request.method === "GET") {
      const calls = await listModelCalls(env.MODEL_CALLS_DB);
      return Response.json({ totals: totalModelCalls(calls), calls });
    }

    // The photo reader (issue #25). It spends money, so it guards itself: see describe-photo.ts.
    if (url.pathname === "/api/describe-photo" && request.method === "POST") {
      return handleDescribePhoto(request, env);
    }

    // The responsible-party lookup (issue #26). It spends money too, and guards itself the same way.
    if (url.pathname === "/api/find-responsible-party" && request.method === "POST") {
      return handleFindResponsibleParty(request, env);
    }

    // The report drafter (issue #150). It spends money too, and guards itself the same way.
    if (url.pathname === "/api/draft-report" && request.method === "POST") {
      return handleDraftReport(request, env);
    }

    // The demo's shared data (issue #74): problems, rabbles, campaigns, joins, updates, comments, reports, photos.
    if (url.pathname.startsWith("/api/data/")) {
      return handleDataRequest(request, env, (req) => currentUser(req, env), (req) => signOutCookies(req, env));
    }

    // Sign-in (issue #74): Better Auth's routes, and the local-only test session. See worker/auth/.
    if (url.pathname === "/api/auth" || url.pathname.startsWith("/api/auth/")) {
      return handleAuthRequest(request, env);
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
