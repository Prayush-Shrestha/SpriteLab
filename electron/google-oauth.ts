import { app, BrowserWindow, shell } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

export interface GoogleUserProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

function readEnvLocal(): Record<string, string> {
  const out: Record<string, string> = {};
  const candidates = [
    path.join(app.getAppPath(), ".env.local"),
    "D:\\DesktopPets\\SpriteLab\\.env.local",
  ];
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      for (const raw of lines) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq <= 0) continue;
        const k = line.slice(0, eq).trim();
        const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
        if (k && v) out[k] = v;
      }
      if (out.GOOGLE_CLIENT_ID || out.NEXT_PUBLIC_GOOGLE_CLIENT_ID) break;
    } catch {
      // ignore
    }
  }
  return out;
}

function getGoogleOAuthConfig() {
  const envFile = readEnvLocal();
  const clientId = (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    envFile.GOOGLE_CLIENT_ID ||
    envFile.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    ""
  ).trim();
  const clientSecret = (
    process.env.GOOGLE_CLIENT_SECRET ||
    envFile.GOOGLE_CLIENT_SECRET ||
    ""
  ).trim();
  return { clientId, clientSecret: clientSecret || undefined };
}

function base64Url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/**
 * Opens the REAL Google Account Chooser (accounts.google.com) in the user's
 * system browser (Chrome/Edge) using official Desktop Loopback + PKCE OAuth 2.0.
 */
export async function startGoogleOAuthLogin(
  mainWindow: BrowserWindow
): Promise<{ ok: true; profile: GoogleUserProfile } | { ok: false; needsSetup?: boolean; error: string }> {
  const cfg = getGoogleOAuthConfig();
  if (!cfg.clientId) {
    return {
      ok: false,
      needsSetup: true,
      error: "Local Google Account Chooser",
    };
  }

  const codeVerifier = base64Url(crypto.randomBytes(32));
  const codeChallenge = base64Url(crypto.createHash("sha256").update(codeVerifier).digest());
  const state = base64Url(crypto.randomBytes(16));

  return new Promise(resolve => {
    let settled = false;
    let timeoutId: NodeJS.Timeout | null = null;

    const finish = (
      result: { ok: true; profile: GoogleUserProfile } | { ok: false; error: string },
      server?: http.Server
    ) => {
      if (settled) return;
      settled = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (server) {
        try {
          server.close();
        } catch {
          // ignore
        }
      }
      if (!mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
      resolve(result);
    };

    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
        if (reqUrl.pathname !== "/oauth/callback") {
          res.writeHead(404);
          res.end("Not found");
          return;
        }

        const err = reqUrl.searchParams.get("error");
        const returnedState = reqUrl.searchParams.get("state");
        const code = reqUrl.searchParams.get("code");

        if (err || !code || returnedState !== state) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(
            "<html><body style='font-family:Segoe UI,sans-serif;text-align:center;padding:60px;background:#f6f2e9;color:#181a20'><h2>Google sign-in cancelled</h2><p>You can close this tab and return to SpriteLab.</p></body></html>"
          );
          finish(
            { ok: false, error: err ? `Google sign-in cancelled (${err}).` : "Invalid OAuth state." },
            server
          );
          return;
        }

        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/oauth/callback`;

        const params = new URLSearchParams({
          client_id: cfg.clientId,
          code,
          code_verifier: codeVerifier,
          grant_type: "authorization_code",
          redirect_uri: redirectUri,
        });
        if (cfg.clientSecret) params.set("client_secret", cfg.clientSecret);

        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params.toString(),
        });
        const tokenData = (await tokenRes.json()) as {
          access_token?: string;
          error?: string;
          error_description?: string;
        };

        if (!tokenRes.ok || !tokenData.access_token) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(
            "<html><body style='font-family:Segoe UI,sans-serif;text-align:center;padding:60px;background:#f6f2e9;color:#181a20'><h2>Could not complete sign-in</h2><p>Check your GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env.local.</p></body></html>"
          );
          finish(
            {
              ok: false,
              error: tokenData.error_description || tokenData.error || "Token exchange failed.",
            },
            server
          );
          return;
        }

        const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const info = (await userRes.json()) as {
          sub?: string;
          email?: string;
          name?: string;
          picture?: string;
        };

        if (!info.email) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end("<html><body><h2>Missing email from Google profile.</h2></body></html>");
          finish({ ok: false, error: "Could not read Google email." }, server);
          return;
        }

        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(
          `<html><body style="font-family:Segoe UI,sans-serif;text-align:center;padding:64px;background:#f6f2e9;color:#181a20">
            <div style="display:inline-block;background:#fff;border:2px solid #181a20;border-radius:18px;padding:30px 36px;box-shadow:5px 5px 0 #181a20">
              <h2 style="margin:0 0 8px">Signed in to SpriteLab!</h2>
              <p style="margin:0;color:#5d6270">Welcome, <strong>${info.name || info.email}</strong>. You can close this tab now.</p>
            </div>
          </body></html>`
        );

        finish(
          {
            ok: true,
            profile: {
              sub: info.sub || info.email,
              email: info.email,
              name: info.name || info.email.split("@")[0] || "Google User",
              picture: info.picture,
            },
          },
          server
        );
      } catch (e) {
        res.writeHead(500);
        res.end("OAuth error");
        finish(
          { ok: false, error: e instanceof Error ? e.message : "Google OAuth error." },
          server
        );
      }
    });

    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      const redirectUri = `http://127.0.0.1:${port}/oauth/callback`;

      const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      authUrl.searchParams.set("client_id", cfg.clientId);
      authUrl.searchParams.set("redirect_uri", redirectUri);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "openid email profile");
      authUrl.searchParams.set("code_challenge", codeChallenge);
      authUrl.searchParams.set("code_challenge_method", "S256");
      authUrl.searchParams.set("state", state);
      authUrl.searchParams.set("prompt", "select_account");

      void shell.openExternal(authUrl.toString());

      timeoutId = setTimeout(() => {
        finish({ ok: false, error: "Google sign-in timed out. Please try again." }, server);
      }, 120_000);
    });

    server.on("error", err => {
      finish({ ok: false, error: err.message }, server);
    });
  });
}
