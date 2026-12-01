import { NextResponse, type NextRequest } from "next/server";

// PIN landing page: nothing in this app loads until the entry PIN is entered.
// Uses FAMILY_PASSCODE if set, otherwise PARENT_PIN. If neither is set, the app stays locked.

const COOKIE = "tidy_family";
const UNLOCK = "/__family-unlock";

async function token(passcode: string) {
  const data = new TextEncoder().encode(`tidy-team:${passcode}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const privateHeaders = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
};

function lockPage(action: string, error = false) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Private</title><style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f4f4f4}form{background:#fff;padding:2rem;border-radius:16px;box-shadow:0 4px 20px rgba(0,0,0,.08);display:grid;gap:1rem;width:min(320px,90vw)}h1{margin:0;font-size:1.3rem}input,button{font-size:1.1rem;padding:.8rem;border-radius:10px;border:1px solid #ccc}button{background:#001632;color:#fff;border:0;cursor:pointer}p{margin:0;color:#b00020}</style></head><body><form method="post" action="${action}"><h1>Enter your PIN</h1>${error ? "<p>That PIN didn't work. Try again.</p>" : ""}<input type="password" name="passcode" autocomplete="current-password" inputmode="numeric" placeholder="Enter PIN" required autofocus><button type="submit">Unlock</button></form></body></html>`;
  return new NextResponse(html, { status: 401, headers: privateHeaders });
}

export async function middleware(request: NextRequest) {
  const passcode = process.env.FAMILY_PASSCODE || process.env.PARENT_PIN;
  const base = request.nextUrl.basePath || "";

  if (!passcode) {
    return new NextResponse("This page is private.", { status: 503, headers: privateHeaders });
  }

  const expected = await token(passcode);

  if (request.nextUrl.pathname === UNLOCK) {
    if (request.method !== "POST") return lockPage(base + UNLOCK);
    const form = await request.formData();
    const given = String(form.get("passcode") ?? "");
    if ((await token(given)) !== expected) return lockPage(base + UNLOCK, true);
    const response = NextResponse.redirect(new URL(base || "/", request.url), 303);
    response.cookies.set(COOKIE, expected, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: base || "/",
      maxAge: 60 * 60 * 24 * 180,
    });
    return response;
  }

  if (request.cookies.get(COOKIE)?.value === expected) return NextResponse.next();

  return lockPage(base + UNLOCK);
}

export const config = {
  matcher: ["/", "/((?!_next/static|_next/image).*)"],
};
