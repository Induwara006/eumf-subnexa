import { downloadSrt } from "@/lib/opensubtitles";

// Where to ask "is this person signed in?". Prefer a direct server-side address of the FastAPI backend
// (SUBNEXA_BACKEND_URL, e.g. https://your-backend.onrender.com). Without it we go through the same
// /subnexa-api rewrite the browser uses.
function backendBase(request: Request) {
  const direct = process.env.SUBNEXA_BACKEND_URL;
  if (direct) return direct.replace(/\/$/, "");
  const configured = process.env.NEXT_PUBLIC_SUBNEXA_API_URL;
  if (configured) return configured.replace(/\/$/, "");
  return process.env.NODE_ENV === "production"
    ? new URL("/subnexa-api", request.url).toString().replace(/\/$/, "")
    : "http://localhost:8000";
}

// Download needs a signed-in user, so anonymous visitors cannot use up the OpenSubtitles quota.
export async function POST(request: Request) {
  const sessionUrl = `${backendBase(request)}/subnexa-auth/session`;
  // Pass on what the backend may look at when it validates a session (cookie, browser, address).
  const forward = new Headers();
  for (const name of ["cookie", "user-agent", "accept-language", "x-forwarded-for", "x-real-ip"]) {
    const value = request.headers.get(name);
    if (value) forward.set(name, value);
  }
  forward.set("accept", "application/json");

  let session: { signed_in?: boolean } | null = null;
  try {
    const reply = await fetch(sessionUrl, {
      headers: forward,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (reply.ok) {
      session = await reply.json();
    } else {
      const body = (await reply.text().catch(() => "")).slice(0, 120);
      console.error("[opensubtitles] session check failed", reply.status, sessionUrl, body);
    }
  } catch (e) {
    console.error("[opensubtitles] session check error", sessionUrl, e instanceof Error ? e.message : e);
  }
  if (session?.signed_in !== true) {
    console.error("[opensubtitles] not signed in according to backend; cookie sent:", forward.has("cookie"));
    return new Response("Sign-in check failed on the server.", { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const fileId = body?.fileId;
  if (!Number.isInteger(fileId) || fileId <= 0) return new Response("Bad request.", { status: 400 });

  try {
    const srt = await downloadSrt(fileId);
    return new Response(srt, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (e) {
    const reason = e instanceof Error ? e.message : "unknown error";
    console.error("[opensubtitles] download failed:", reason);
    return new Response(reason.slice(0, 160), { status: 502 });
  }
}
