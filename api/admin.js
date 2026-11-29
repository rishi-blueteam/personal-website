/* =====================================================================
   HIDDEN ADMIN API  (deployed on Vercel — see vercel.json)

   Routes (all under /api/admin):
     POST  {secret}            -> log in, returns a session token
     GET   ?token=...          -> ping / verify the session token
     GET   ?token=...&file=..  -> read one repo file (content + its sha)
     POST  ?token=...  {file, content, message?}  -> commit a file to the repo

   Env vars (set in Vercel, never in the repo):
     ADMIN_SECRET      your personal login secret (keep it long)
     GITHUB_TOKEN      fine-grained token, scoped to THIS repo, Contents: Read & Write
     GITHUB_OWNER      rishi-blueteam
     GITHUB_REPO       personal-website
     GITHUB_BRANCH     main

   Security model:
     - The page is hidden (random slug, no public link).
     - Only the token holder can read/commit. The secret lives in Vercel env.
     - file paths are locked to the allow-list below — a request cannot
       touch anything else in the repo.
     - Commit pushes go to GITHUB_BRANCH; GitHub Pages auto-deploys from it.
     - Session tokens expire after 24h inactivity (sliding window on each request).
     - Rotating ADMIN_SECRET in Vercel instantly revokes all sessions.
   ===================================================================== */

import crypto from "node:crypto";

/* ----- config (all from Vercel env vars, no secrets in the repo) ----- */
const OWNER = process.env.GITHUB_OWNER || "rishi-blueteam";
const REPO = process.env.GITHUB_REPO || "personal-website";
const BRANCH = process.env.GITHUB_BRANCH || "main";
const TOKEN = process.env.GITHUB_TOKEN;
const SECRET = process.env.ADMIN_SECRET;
const BASE = "https://api.github.com";

/* Token settings */
const TOKEN_TTL_SECONDS = 86400; // 24 hours
const TOKEN_LABEL = "r-secops-admin";

/* The ONLY files this API may read or commit. Anything else is refused. */
const ALLOWED = new Set([
    "js/skills-data.js",
    "js/projects-data.js",
    "js/writeups-data.js",
]);

const ghHeaders = () => ({
    "Authorization": `Bearer ${TOKEN}`,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "r-secops-admin",
});

function json(res, status, obj) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(obj));
}

/* -------- Token crypto (stateless, expiring, HMAC-signed) -------- */

function nowSec() { return Math.floor(Date.now() / 1000); }

function signToken(ts) {
    const payload = ts + ":" + TOKEN_LABEL;
    const sig = crypto.createHmac("sha256", SECRET).update(payload).digest("hex");
    return ts + "." + sig;
}

function parseToken(token) {
    if (typeof token !== "string") return null;
    const i = token.indexOf(".");
    if (i <= 0 || i === token.length - 1) return null;
    const ts = Number(token.slice(0, i));
    const sig = token.slice(i + 1);
    if (!Number.isFinite(ts) || sig.length !== 64) return null;
    const expected = signToken(ts);
    if (!crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))) return null;
    return ts;
}

function isTokenValid(token) {
    const ts = parseToken(token);
    if (ts === null) return false;
    return nowSec() - ts < TOKEN_TTL_SECONDS;
}

function freshToken() {
    return signToken(nowSec());
}

/* Constant-time compare for the login secret so the check leaks no timing. */
function secretsMatch(submitted, expected) {
    const a = Buffer.from(String(submitted));
    const b = Buffer.from(String(expected));
    if (a.length !== b.length) {
        const pad = Buffer.alloc(a.length);
        crypto.timingSafeEqual(pad, pad);
        return false;
    }
    return crypto.timingSafeEqual(a, b);
}

function validFile(f) {
    return typeof f === "string" && ALLOWED.has(f);
}

/* Attach fresh token to successful responses so the client can extend the session */
function jsonWithToken(res, status, obj) {
    const t = freshToken();
    json(res, status, { ...obj, token: t });
}

export default async function handler(req, res) {
    if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
        res.setHeader("Access-Control-Max-Age", "86400");
        res.end();
        return;
    }

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");

    let body = {};
    if (req.method === "POST") {
        try { body = req.body && Object.keys(req.body).length ? req.body : JSON.parse(req.body || "{}"); }
        catch (e) { return json(res, 400, { ok: false, error: "invalid JSON body" }); }
    }

    const q = req.query || {};

    /* ---------- 1. LOG IN ---------- */
    if (req.method === "POST" && !q.token && body.secret) {
        if (!SECRET || !TOKEN) return json(res, 500, { ok: false, error: "admin secret or GitHub token not configured on the server" });
        if (!secretsMatch(body.secret, SECRET)) return json(res, 401, { ok: false, error: "wrong secret" });
        return json(res, 200, { ok: true, token: freshToken() });
    }

    /* ---------- require a valid, unexpired token for everything else ---------- */
    const token = (q.token || body.token || (req.headers.authorization || "").replace(/^Bearer\s+/i, "")) || "";
    if (!isTokenValid(token)) return json(res, 401, { ok: false, error: "unauthorized or session expired" });

    /* ---------- 2. PING (returns fresh token for sliding window) ---------- */
    if (req.method === "GET" && !q.file && !body.file) {
        return jsonWithToken(res, 200, { ok: true, ping: true, repo: `${OWNER}/${REPO}@${BRANCH}` });
    }

    /* ---------- 3. READ a file ---------- */
    if (req.method === "GET" && q.file) {
        const file = q.file;
        if (!validFile(file)) return json(res, 400, { ok: false, error: "file not in the allow-list" });
        const url = `${BASE}/repos/${OWNER}/${REPO}/contents/${file}?ref=${encodeURIComponent(BRANCH)}`;
        const r = await fetch(url, { headers: ghHeaders() });
        if (!r.ok) return jsonWithToken(res, 502, { ok: false, error: "GitHub read failed", detail: await r.text() });
        const d = await r.json();
        const text = Buffer.from(d.content || "", "base64").toString("utf8");
        return jsonWithToken(res, 200, { ok: true, file, content: text, sha: d.sha, updatedAt: d.updated_at });
    }

    /* ---------- 4. COMMIT a file ---------- */
    if (req.method === "POST" && (q.file || body.file)) {
        const file = q.file || body.file;
        if (!validFile(file)) return jsonWithToken(res, 400, { ok: false, error: "file not in the allow-list" });
        const content = typeof body.content === "string" ? body.content : JSON.stringify(body, null, 2);
        if (content.length > 500_000) return jsonWithToken(res, 400, { ok: false, error: "content too large" });

        // 1) fetch current sha (file may not exist yet -> create)
        const readUrl = `${BASE}/repos/${OWNER}/${REPO}/contents/${file}?ref=${encodeURIComponent(BRANCH)}`;
        const rr = await fetch(readUrl, { headers: ghHeaders() });
        let sha = null;
        if (rr.ok) { const d = await rr.json(); sha = d.sha; }
        else if (rr.status !== 404) return jsonWithToken(res, 502, { ok: false, error: "GitHub read failed", detail: await rr.text() });

        // 2) commit
        const crUrl = `${BASE}/repos/${OWNER}/${REPO}/contents/${file}`;
        const payload = {
            message: body.message || `[admin] update ${file}`,
            content: Buffer.from(content, "utf8").toString("base64"),
            branch: BRANCH,
        };
        if (sha) payload.sha = sha;
        const cr = await fetch(crUrl, {
            method: "PUT",
            headers: ghHeaders(),
            body: JSON.stringify(payload),
        });
        if (!cr.ok) return jsonWithToken(res, 502, { ok: false, error: "GitHub commit failed", detail: await cr.text() });
        const cd = await cr.json();
        return jsonWithToken(res, 200, { ok: true, created: !sha, commit: cd.commit && cd.commit.sha, url: cd.content && cd.content.html_url });
    }

    return json(res, 404, { ok: false, error: "unknown admin route" });
}