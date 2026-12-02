import crypto from "node:crypto";
import { isIP } from "node:net";
/* ---------- ENVIRONMENT VARIABLES ---------- */

const OWNER = process.env.GITHUB_OWNER || "rishi-blueteam";
const REPO = process.env.GITHUB_REPO || "personal-website";
const BRANCH = process.env.GITHUB_BRANCH || "main";

const TOKEN = process.env.GITHUB_TOKEN;
const SECRET = process.env.ADMIN_SECRET;
const SESSION_SECRET = process.env.SESSION_SECRET;
const TOTP_SECRET = process.env.ADMIN_TOTP_SECRET;

const REDIS_URL =
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL;

const REDIS_TOKEN =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN;

const BASE = "https://api.github.com";

/* ---------- SESSION CONFIGURATION ---------- */

// Five-minute absolute session lifetime (no sliding renewal)
const TOKEN_TTL_SECONDS = 300;

/* ---------- AUTHENTICATION RATE LIMITING ---------- */

const PASSWORD_MAX_ATTEMPTS = 5;
const OTP_MAX_ATTEMPTS = 5;

const AUTH_WINDOW_SECONDS = 300;
const AUTH_LOCKOUT_SECONDS = 300;

const AUTH_PREFIX = "r-secops:auth:v1";

/* ---------- FILE ALLOWLIST ---------- */

const ALLOWED = new Set([
    "js/skills-data.js",
    "js/projects-data.js",
    "js/writeups-data.js",
]);

/* ---------- GITHUB API HEADERS ---------- */

const ghHeaders = () => ({
    "Authorization": `Bearer ${TOKEN}`,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "r-secops-admin",
});

/* ---------- RESPONSE HELPER ---------- */

function json(res, status, obj) {
    res.statusCode = status;

    res.setHeader(
        "Content-Type",
        "application/json"
    );

    res.end(JSON.stringify(obj));
}

/* ================================================================
   1. CRYPTOGRAPHIC SESSION MANAGEMENT
   ================================================================ */

function nowSec() {
    return Math.floor(Date.now() / 1000);
}

function equal(a, b) {
    const x = Buffer.from(a);
    const y = Buffer.from(b);

    return (
        x.length === y.length &&
        crypto.timingSafeEqual(x, y)
    );
}

/* Constant-time password verification */

function secretsMatch(submitted, expected) {

    if (
        typeof submitted !== "string" ||
        submitted.length > 1024
    ) {
        return false;
    }

    const hash = x =>
        crypto.createHash("sha256")
            .update(x)
            .digest();

    return crypto.timingSafeEqual(
        hash(submitted),
        hash(expected)
    );
}

/* Opaque session cookie; Redis stores only an HMAC-derived identifier. */
const COOKIE_NAME = "__Host-rsecops_session";
const ADMIN_ORIGIN = "https://www.r-secops.in";
const LOGIN_PATH = "/admin-kx9f2.html";
// New namespace deliberately invalidates all legacy v3 sessions.
const ACTIVE_SESSION_KEY = "r-secops:session:v4:administrator";
function sessionDigest(token) {
    return crypto.createHmac("sha256", SESSION_SECRET).update("session:v4:" + token).digest("hex");
}
function readSession(req) {
    const raw = req.headers.cookie;
    if (typeof raw !== "string") return "";
    const matches = raw.split(";").map(x => x.trim()).filter(x => x.startsWith(COOKIE_NAME + "="));
    if (matches.length !== 1) return "";
    const token = matches[0].slice(COOKIE_NAME.length + 1);
    return /^[a-f0-9]{64}$/.test(token) ? token : "";
}
function setSessionCookie(res, token, age) {
    res.setHeader("Set-Cookie", `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`);
}
// One atomic replacement: only the newest successful session is valid.
const CREATE_SESSION_SCRIPT = `
    local previous = redis.call("GET", KEYS[1])
    redis.call("SET", KEYS[1], ARGV[1], "EX", ARGV[2])
    return previous and 1 or 0
`;
const SESSION_TTL_SCRIPT = `
    if redis.call("GET", KEYS[1]) ~= ARGV[1] then return -1 end
    return redis.call("PTTL", KEYS[1])
`;
const REVOKE_SESSION_SCRIPT = `
    if redis.call("GET", KEYS[1]) ~= ARGV[1] then return 0 end
    return redis.call("DEL", KEYS[1])
`;
async function createSession(res) {
    const token = crypto.randomBytes(32).toString("hex");
    const replaced = await redisAuthCommand(["EVAL", CREATE_SESSION_SCRIPT, 1,
        ACTIVE_SESSION_KEY, sessionDigest(token), TOKEN_TTL_SECONDS]);
    if (replaced !== 0 && replaced !== 1) throw new Error("Session creation failed");
    setSessionCookie(res, token, TOKEN_TTL_SECONDS);
    return replaced === 1;
}
async function sessionRemainingMs(token) {
    if (!token) return -1;
    const ttl = await redisAuthCommand(["EVAL", SESSION_TTL_SCRIPT, 1,
        ACTIVE_SESSION_KEY, sessionDigest(token)]);
    if (!Number.isInteger(ttl)) throw new Error("Invalid session response");
    return ttl > 0 && ttl <= TOKEN_TTL_SECONDS * 1000 ? ttl : -1;
}
async function revokeSession(token) {
    const result = await redisAuthCommand(["EVAL", REVOKE_SESSION_SCRIPT, 1,
        ACTIVE_SESSION_KEY, sessionDigest(token)]);
    if (result !== 0 && result !== 1) throw new Error("Session revocation failed");
    return result === 1;
}
function redirectLogin(res) {
    res.statusCode = 303; res.setHeader("Location", LOGIN_PATH); return res.end();
}

/* ================================================================
   2. GOOGLE AUTHENTICATOR TOTP VERIFICATION

   RFC 4648 - Base32
   RFC 4226 - HOTP
   RFC 6238 - TOTP

   Algorithm: HMAC-SHA1
   Digits: 6
   Interval: 30 seconds
   ================================================================ */

/* Decode Base32 secret */

function decodeBase32(secret) {

    const value = secret
        .trim()
        .toUpperCase()
        .replace(/=+$/, "");

    if (!/^[A-Z2-7]+$/.test(value)) {
        throw new Error("Invalid TOTP configuration");
    }

    let bits = 0;
    let acc = 0;

    const bytes = [];

    for (const c of value) {

        acc =
            (acc << 5) |
            "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c);

        bits += 5;

        if (bits >= 8) {

            bits -= 8;

            bytes.push(
                (acc >>> bits) & 255
            );
        }
    }

    if (bytes.length < 20) {
        throw new Error("TOTP secret too short");
    }

    return Buffer.from(bytes);
}

/* Verify authenticator code */

function matchingStep(otp, key) {

    if (
        typeof otp !== "string" ||
        !/^\d{6}$/.test(otp)
    ) {
        return null;
    }

    const step = Math.floor(nowSec() / 30);

    /*
       Accept the current and previous time step.
       This accommodates codes entered near rollover.
    */

    for (const candidate of [step, step - 1]) {

        const counter = Buffer.alloc(8);

        counter.writeBigUInt64BE(
            BigInt(candidate)
        );

        const digest = crypto
            .createHmac("sha1", key)
            .update(counter)
            .digest();

        const offset =
            digest[digest.length - 1] & 15;

        const code = String(
            (
                digest.readUInt32BE(offset) &
                0x7fffffff
            ) % 1000000
        ).padStart(6, "0");

        if (equal(otp, code)) {
            return candidate;
        }
    }

    return null;
}

/* ================================================================
   3. REDIS OTP REPLAY PROTECTION
   ================================================================ */

/* ================================================================
   4. FILE AUTHORIZATION
   ================================================================ */


/* ================================================================
   AUTHENTICATION THROTTLING AND SECURITY LOGGING
   ================================================================ */

/* ---------- SECURITY EVENT LOGGER ---------- */

function securityEvent(event, severity, details = {}) {

    console.log(JSON.stringify({
        timestamp: new Date().toISOString(),
        service: "r-secops-admin",
        category: "authentication",
        event,
        severity,
        ...details
    }));
}

/* ---------- CLIENT IDENTIFICATION ---------- */

function getClientIp(req) {

    const forwarded =
        req.headers["x-vercel-forwarded-for"] ||
        req.headers["x-forwarded-for"];

    if (typeof forwarded === "string") {

        const ip = forwarded
            .split(",")
            .pop()
            .trim();

        if (isIP(ip)) {
            return ip;
        }
    }

    return "unknown";
}

/* ---------- PRIVACY-PRESERVING IP IDENTIFIER ---------- */

function getClientId(req) {

    const ip = getClientIp(req);

    return crypto
        .createHmac("sha256", SESSION_SECRET)
        .update(ip)
        .digest("hex")
        .slice(0, 32);
}

/* ---------- REDIS REST COMMAND ---------- */

async function redisAuthCommand(command) {

    const url = new URL(REDIS_URL);

    if (url.protocol !== "https:") {
        throw new Error("Redis must use HTTPS");
    }

    const response = await fetch(url, {

        method: "POST",

        headers: {
            Authorization: `Bearer ${REDIS_TOKEN}`,
            "Content-Type": "application/json"
        },

        body: JSON.stringify(command),

        signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
        throw new Error("Redis unavailable");
    }

    const data = await response.json();

    if (
        data.error ||
        !Object.hasOwn(data, "result")
    ) {
        throw new Error("Redis authentication command failed");
    }

    return data.result;
}

/* Atomic credential outcome and OTP replay decision. All mutations happen in one Redis script.
   Password failures are IP-scoped. OTP failures are account-scoped after password validation. */
const AUTH_DECISION_SCRIPT = `
local function remaining(k)
    local ttl = redis.call("TTL", k)
    if ttl == -1 then return tonumber(ARGV[5]) end
    if ttl == 0 then return 1 end
    return math.max(0, ttl)
end
local function fail(counter, lock, maximum, reason)
    local n = redis.call("INCR", counter)
    if n == 1 then redis.call("EXPIRE", counter, ARGV[4]) end
    if n >= tonumber(maximum) then
        redis.call("SET", lock, "1", "EX", ARGV[5])
        redis.call("DEL", counter)
        return {reason, tonumber(ARGV[5]), n}
    end
    return {reason, 0, n}
end
local p = remaining(KEYS[2])
if p > 0 then return {"password_locked", p, 0} end
if ARGV[1] ~= "1" then return fail(KEYS[1], KEYS[2], ARGV[2], "password_failed") end
redis.call("DEL", KEYS[1])
local o = remaining(KEYS[4])
if o > 0 then return {"otp_locked", o, 0} end
if ARGV[6] ~= "1" then return fail(KEYS[3], KEYS[4], ARGV[3], "otp_failed") end
-- Recheck the time step against Redis server time at decision time.
local current = math.floor(tonumber(redis.call("TIME")[1]) / 30)
local step = tonumber(ARGV[7])
if step ~= current and step ~= current - 1 then return fail(KEYS[3], KEYS[4], ARGV[3], "otp_failed") end
if not redis.call("SET", KEYS[5], "1", "NX", "EX", 120) then
    return fail(KEYS[3], KEYS[4], ARGV[3], "otp_replay")
end
redis.call("DEL", KEYS[3])
return {"success", 0, 0}
`;
async function decideLogin(clientId, passwordOK, step, key) {
    const p = `${AUTH_PREFIX}:password:${clientId}`;
    const o = `${AUTH_PREFIX}:otp:administrator`;
    const scope = crypto.createHash("sha256").update(key).digest("hex").slice(0,32);
    const result = await redisAuthCommand(["EVAL", AUTH_DECISION_SCRIPT, 5,
        p+":attempts", p+":lock", o+":attempts", o+":lock", `r-secops:mfa:${scope}:${step ?? "invalid"}`,
        passwordOK ? "1":"0", PASSWORD_MAX_ATTEMPTS, OTP_MAX_ATTEMPTS, AUTH_WINDOW_SECONDS, AUTH_LOCKOUT_SECONDS,
        step === null ? "0":"1", step ?? 0]);
    if (!Array.isArray(result) || result.length !== 3 || !["success","password_failed","password_locked","otp_failed","otp_locked","otp_replay"].includes(result[0])) throw new Error("Invalid authentication decision");
    return {outcome:result[0], retryAfter:Number(result[1]), attempts:Number(result[2])};
}

/* ---------- RATE-LIMITED RESPONSE ---------- */

function authRateLimited(res, retryAfter) {

    const seconds = Math.max(
        1,
        Math.ceil(retryAfter)
    );

    res.setHeader(
        "Retry-After",
        String(seconds)
    );

    return json(res, 429, {
        ok: false,
        error: "Too many authentication attempts. Try again later.",
        retryAfter: seconds
    });
}






function validFile(f) {

    return (
        typeof f === "string" &&
        ALLOWED.has(f)
    );
}

/*
   Retained CRUD response helper.

   Sessions are no longer refreshed automatically.
*/

function jsonWithToken(res, status, obj) {
    json(res, status, obj);
}

/* ================================================================
   5. MAIN API HANDLER
   ================================================================ */

const DASHBOARD_HTML = [
    "<!doctype html>",
    "<html lang=\"en\">",
    "<head>",
    "    <meta charset=\"utf-8\">",
    "    <meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">",
    "    <title>Admin Console | R_Secops</title>",
    "    <style>",
    "        :root {",
    "            --bg: #050505; --fg: #e8e8e8; --muted: #888; --accent: #00e85b;",
    "            --card: #0d0d0d; --border: #222; --focus: #00e85b;",
    "            --danger: #ff4444; --warn: #ffaa00;",
    "            --preview-bg: #0a0a0a;",
    "        }",
    "        * { box-sizing: border-box; }",
    "        body { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; background: var(--bg); color: var(--fg); line-height: 1.6; }",
    "        a { color: var(--accent); text-decoration: none; } a:hover { text-decoration: underline; }",
    "        .wrap { max-width: 1100px; margin: 0 auto; padding: 24px 16px; }",
    "        h1 { font-size: 1.5rem; margin: 0 0 8px; letter-spacing: .5px; }",
    "        .subtitle { color: var(--muted); margin-bottom: 24px; }",
    "        .card { background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 16px; }",
    "        .card h2 { margin: 0 0 12px; font-size: 1.1rem; display: flex; align-items: center; gap: 8px; }",
    "        .badge { font-size: .7rem; padding: 2px 6px; border-radius: 4px; background: var(--border); color: var(--muted); }",
    "        .rs-admin-row { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }",
    "        .rs-admin-row > * { flex: 1; min-width: 180px; }",
    "        label { display: block; font-size: .8rem; color: var(--muted); margin-bottom: 4px; }",
    "        input, select, textarea { width: 100%; background: var(--bg); color: var(--fg); border: 1px solid var(--border); border-radius: 4px; padding: 8px 10px; font-family: inherit; font-size: .9rem; }",
    "        input:focus, select:focus, textarea:focus { outline: none; border-color: var(--focus); }",
    "        textarea { min-height: 120px; resize: vertical; }",
    "        .btn { padding: 10px 16px; border-radius: 4px; border: none; cursor: pointer; font-family: inherit; font-size: .9rem; font-weight: 600; transition: opacity .15s; }",
    "        .btn:hover { opacity: .9; }",
    "        .btn:disabled { opacity: .5; cursor: not-allowed; }",
    "        .btn-primary { background: var(--accent); color: #000; }",
    "        .btn-danger { background: var(--danger); color: #fff; }",
    "        .btn-ghost { background: transparent; color: var(--fg); border: 1px solid var(--border); }",
    "        .rs-admin-submit { display: flex; gap: 8px; flex-wrap: wrap; }",
    "        .hidden { display: none !important; }",
    "        .muted { color: var(--muted); font-size: .85rem; }",
    "        .list { list-style: none; padding: 0; margin: 0; }",
    "        .list li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px; border-bottom: 1px solid var(--border); flex-wrap: wrap; }",
    "        .list li:last-child { border-bottom: none; }",
    "        .item-info { flex: 1; min-width: 200px; }",
    "        .item-title { font-weight: 600; }",
    "        .item-meta { font-size: .75rem; color: var(--muted); }",
    "        .item-actions { display: flex; gap: 6px; }",
    "        .status { padding: 8px 12px; border-radius: 4px; font-size: .85rem; margin-bottom: 16px; }",
    "        .status.ok { background: rgba(0,232,91,.1); border: 1px solid var(--accent); color: var(--accent); }",
    "        .status.err { background: rgba(255,68,68,.1); border: 1px solid var(--danger); color: var(--danger); }",
    "        .status.warn { background: rgba(255,170,0,.1); border: 1px solid var(--warn); color: var(--warn); }",
    "        .tab-bar { display: flex; gap: 4px; margin-bottom: 16px; border-bottom: 1px solid var(--border); }",
    "        .tab { padding: 10px 16px; background: transparent; border: none; color: var(--muted); cursor: pointer; font-family: inherit; font-size: .9rem; border-bottom: 2px solid transparent; margin-bottom: -1px; }",
    "        .tab:hover { color: var(--fg); }",
    "        .tab.active { color: var(--accent); border-bottom-color: var(--accent); }",
    "        .panel { display: none; }",
    "        .panel.active { display: block; animation: fade .15s ease; }",
    "        @keyframes fade { from { opacity: .6; transform: translateY(4px); } to { opacity: 1; transform: none; } }",
    "",
    "        .checkbox { display: flex; align-items: center; gap: 8px; }",
    "        .checkbox input { width: auto; }",
    "        .toast { position: fixed; bottom: 24px; right: 24px; padding: 12px 18px; border-radius: 6px; font-size: .85rem; z-index: 100; animation: slide .2s ease; }",
    "        .toast.ok { background: #0a1a0a; border: 1px solid var(--accent); color: var(--accent); }",
    "        .toast.err { background: #1a0a0a; border: 1px solid var(--danger); color: var(--danger); }",
    "        @keyframes slide { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }",
    "        .login-box { max-width: 420px; margin: 60px auto; text-align: center; }",
    "        .login-box h1 { margin-bottom: 4px; }",
    "        .login-box .subtitle { margin-bottom: 24px; }",
    "        .login-box input { margin-bottom: 16px; }",
    "        .footer { margin-top: 40px; text-align: center; color: var(--muted); font-size: .75rem; }",
    "",
    "        /* ---------- EDIT STATE ---------- */",
    "        .edit-mode { border: 2px solid var(--accent); border-radius: 8px; padding: 16px; margin-bottom: 16px; background: #0b0b0b; }",
    "        .edit-mode h3 { margin-top: 0; font-size: 1rem; color: var(--accent); }",
    "        .rs-admin-edit-actions { margin-top: 12px; display: flex; gap: 8px; flex-wrap: wrap; }",
    "",
    "        /* ---------- PREVIEW ---------- */",
    "        .preview-card { background: var(--preview-bg); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 16px; }",
    "        .preview-skill { border: 1px solid var(--border); border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; background: var(--card); }",
    "        .preview-skill h4 { margin: 0 0 10px; font-size: 1rem; }",
    "        .preview-tags { display: flex; flex-wrap: wrap; gap: 6px; }",
    "        .preview-tags span { background: #00e85b; color: #000; border-radius: 12px; padding: 3px 8px; font-size: .75rem; font-weight: 600; }",
    "        .preview-project { border: 1px solid var(--border); border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; background: var(--card); }",
    "        .preview-project h4 { margin: 0 0 10px; font-size: 1rem; }",
    "        .preview-meta { font-size: .75rem; color: var(--muted); margin-bottom: 8px; }",
    "        .preview-writeup { border: 1px solid var(--border); border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; background: var(--card); }",
    "        .preview-writeup h4 { margin: 0 0 10px; font-size: 1rem; }",
    "",
    "        /* Icon artwork reused in preview */",
    "        .icon-svg { width: 24px; height: 24px; display: inline-block; vertical-align: middle; margin-right: 8px; }",
    "",
    "        /* Admin layout v3 \u2014 isolated from shared website styles */",
    "        #adminView form.rs-admin-form {",
    "            display: flex !important; flex-direction: column !important;",
    "            gap: 16px; width: 100%; min-width: 0; margin: 0;",
    "        }",
    "        #adminView form.rs-admin-form > .rs-admin-row {",
    "            display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important;",
    "            gap: 16px; align-items: start; width: 100%; margin: 0;",
    "        }",
    "        #adminView form.rs-admin-form > .rs-admin-row > div { min-width: 0; width: 100%; }",
    "        #adminView form.rs-admin-form > .rs-admin-row > div:only-child { grid-column: 1 / -1; }",
    "        #adminView form.rs-admin-form label { margin-bottom: 6px; line-height: 1.4; }",
    "        #adminView form.rs-admin-form input:not([type=radio]):not([type=checkbox]):not([type=hidden]),",
    "        #adminView form.rs-admin-form select { display: block; width: 100%; min-height: 42px; }",
    "        #adminView form.rs-admin-form textarea { display: block; width: 100%; min-height: 110px; }",
    "        #adminView form.rs-admin-form .checkbox { min-height: 42px; }",
    "        #adminView form.rs-admin-form input[type=radio],",
    "        #adminView form.rs-admin-form input[type=checkbox] { width: 16px !important; height: 16px !important; margin: 0; flex: 0 0 16px; accent-color: var(--accent); }",
    "        #adminView form.rs-admin-form > .rs-admin-submit,",
    "        #adminView form.rs-admin-form > .rs-admin-edit-actions {",
    "            display: flex !important; flex-direction: row !important; align-items: center !important;",
    "            justify-content: flex-start; flex-wrap: wrap; gap: 10px; width: 100%; margin: 0; padding-top: 4px;",
    "        }",
    "        #adminView form.rs-admin-form button { flex: 0 0 auto !important; align-self: center !important; width: auto !important; height: 42px !important; min-height: 42px; padding: 0 18px; }",
    "        #adminView form.rs-admin-form fieldset { min-width: 0; width: 100%; margin: 0 !important; padding: 14px !important; }",
    "        #adminView form.rs-admin-form fieldset .rs-admin-row { display: flex !important; flex-direction: column; gap: 10px; margin: 0 0 14px; }",
    "        #adminView form.rs-admin-form fieldset .rs-admin-row:last-child { margin-bottom: 0; }",
    "        #adminView form.rs-admin-form fieldset .rs-admin-row > div { min-width: 0; flex: initial !important; }",
    "        #adminView form.rs-admin-form fieldset label:has(input[type=radio]) { display: flex !important; align-items: center; gap: 10px; margin: 0; cursor: pointer; }",
    "        #adminView .rs-admin-form + .preview-card { margin-top: 16px; margin-bottom: 0; }",
    "        .tab-bar { overflow-x: auto; }",
    "        .tab { flex-shrink: 0; }",
    "        @media (max-width: 640px) {",
    "            #adminView form.rs-admin-form > .rs-admin-row { grid-template-columns: minmax(0, 1fr) !important; gap: 14px; }",
    "            .wrap { padding: 16px 12px; }",
    "            .card { padding: 12px; }",
    "            .tab { padding: 10px 12px; }",
    "            .item-info { min-width: 0; overflow-wrap: anywhere; }",
    "        }",
    "    ",
    "        /* Desktop layout v4: explicit rows, independent of form-grid rules. */",
    "        @media (min-width: 641px) {",
    "            #adminView form:is(#skillForm,#skillEditForm,#projectForm,#projectEditForm,#writeupForm,#writeupEditForm) {",
    "                display: flex !important; flex-direction: column !important; align-items: stretch !important;",
    "                gap: 16px !important; width: 100% !important;",
    "            }",
    "            #adminView form:is(#skillForm,#skillEditForm,#projectForm,#projectEditForm,#writeupForm,#writeupEditForm) > .rs-admin-row {",
    "                display: grid !important; grid-template-columns: minmax(0,1fr) minmax(0,1fr) !important;",
    "                align-items: start !important; width: 100% !important; gap: 16px !important; margin: 0 !important;",
    "            }",
    "            #adminView form.rs-admin-form > .rs-admin-row > div:only-child { grid-column: 1 / -1 !important; }",
    "            #adminView form.rs-admin-form > .rs-admin-submit, #adminView form.rs-admin-form > .rs-admin-edit-actions {",
    "                display: flex !important; align-items: center !important; justify-content: flex-start !important;",
    "                width: 100% !important; flex: 0 0 auto !important;",
    "            }",
    "            #adminView form.rs-admin-form button { height: 42px !important; max-height: 42px !important; width: auto !important; flex: 0 0 auto !important; }",
    "        }",
    "    </style>",
    "</head>",
    "<body>",
    "    <div class=\"wrap\" id=\"app\">",
    "        <!-- Authenticated server response -->",
    "        <div id=\"adminView\">",
    "            <header style=\"display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px;\">",
    "                <div>",
    "                    <h1>Admin Console</h1>",
    "                    <p class=\"subtitle\">Manage skills, projects, writeups \u2014 saves commit directly to GitHub <span style=\"color:var(--accent);font-size:.75rem\">\u00b7 UI v4 + protected session</span></p>",
    "                </div>",
    "                <button class=\"btn btn-ghost\" id=\"signoutBtn\" style=\"margin-top:8px;\">Sign out</button>",
    "                <div id=\"statusBar\" style=\"flex-basis:100%;\"></div>",
    "            </header>",
    "",
    "            <div class=\"tab-bar\" role=\"tablist\">",
    "                <button class=\"tab active\" role=\"tab\" data-tab=\"skills\" aria-selected=\"true\">Skills</button>",
    "                <button class=\"tab\" role=\"tab\" data-tab=\"projects\" aria-selected=\"false\">Projects</button>",
    "                <button class=\"tab\" role=\"tab\" data-tab=\"writeups\" aria-selected=\"false\">Writeups</button>",
    "            </div>",
    "",
    "            <!-- SKILLS PANEL -->",
    "            <section class=\"panel active\" id=\"panel-skills\" role=\"tabpanel\">",
    "                <div class=\"card\">",
    "                    <h2>Add Skill <span class=\"badge\">js/skills-data.js</span></h2>",
    "                    <form class=\"rs-admin-form\" id=\"skillForm\">",
    "",
    "",
    "",
    "",
    "<div class=\"rs-admin-row\"><div><label>Title</label><input name=\"title\" placeholder=\"e.g. Network Security\" required=\"\"/></div><div><label>Description</label><input name=\"desc\" placeholder=\"Short description under the title\"/></div></div><div class=\"rs-admin-row\"><div><label>Pill skills (comma-separated)</label><input name=\"skills\" placeholder=\"Wireshark, Snort, TCP/IP\"/></div></div><div class=\"rs-admin-row\"><div>",
    "<label>Icon (tile, top-left)</label>",
    "<select name=\"icon\">",
    "<option value=\"code\">code</option><option value=\"network\">network</option><option value=\"shield\">shield</option>",
    "<option value=\"wrench\">wrench</option><option value=\"layers\">layers</option><option value=\"chat\">chat</option>",
    "</select>",
    "</div><div>",
    "<label>Mark (corner icon)</label>",
    "<select name=\"mark\">",
    "<option value=\"code\">code</option><option value=\"network\">network</option><option value=\"radar\">radar</option>",
    "<option value=\"monitor\">monitor</option><option value=\"columns\">columns</option><option value=\"people\">people</option>",
    "</select>",
    "</div></div><div class=\"rs-admin-row\"><div><label>Link</label><input name=\"link\" placeholder=\"blogs.html\" value=\"blogs.html\"/></div><div><label>Link Label</label><input name=\"linkLabel\" placeholder=\"View Evidence\" value=\"View Evidence\"/></div></div><div class=\"rs-admin-submit\">",
    "<button class=\"btn btn-primary\" type=\"submit\">Add Skill</button>",
    "</div>",
    "</form>",
    "                    <div id=\"skillPreview\" class=\"preview-card hidden\"></div>",
    "                </div>",
    "",
    "                <div class=\"card edit-mode hidden\" id=\"skillEditWrap\">",
    "                    <h3 id=\"skillEditTitle\">Edit Skill</h3>",
    "                    <form class=\"rs-admin-form\" id=\"skillEditForm\">",
    "<input name=\"idx\" type=\"hidden\"/>",
    "",
    "",
    "",
    "",
    "<div class=\"rs-admin-row\"><div><label>Title</label><input name=\"title\" required=\"\"/></div><div><label>Description</label><input name=\"desc\"/></div></div><div class=\"rs-admin-row\"><div><label>Pill skills (comma-separated)</label><input name=\"skills\"/></div></div><div class=\"rs-admin-row\"><div>",
    "<label>Icon</label><select name=\"icon\">",
    "<option value=\"code\">code</option><option value=\"network\">network</option><option value=\"shield\">shield</option>",
    "<option value=\"wrench\">wrench</option><option value=\"layers\">layers</option><option value=\"chat\">chat</option>",
    "</select>",
    "</div><div>",
    "<label>Mark</label><select name=\"mark\">",
    "<option value=\"code\">code</option><option value=\"network\">network</option><option value=\"radar\">radar</option>",
    "<option value=\"monitor\">monitor</option><option value=\"columns\">columns</option><option value=\"people\">people</option>",
    "</select>",
    "</div></div><div class=\"rs-admin-row\"><div><label>Link</label><input name=\"link\"/></div><div><label>Link Label</label><input name=\"linkLabel\"/></div></div><div class=\"rs-admin-edit-actions\">",
    "<button class=\"btn btn-primary\" type=\"submit\">Update Skill</button>",
    "<button class=\"btn btn-ghost\" id=\"skillEditCancel\" type=\"button\">Cancel</button>",
    "</div>",
    "</form>",
    "                    <div id=\"skillEditPreview\" class=\"preview-card\"></div>",
    "                </div>",
    "",
    "                <div class=\"card\">",
    "                    <h2>Existing Skills</h2>",
    "                    <ul class=\"list\" id=\"skillsList\"></ul>",
    "                    <p class=\"muted hidden\" id=\"skillsEmpty\">No skills yet.</p>",
    "                </div>",
    "            </section>",
    "",
    "            <!-- PROJECTS PANEL -->",
    "            <section class=\"panel\" id=\"panel-projects\" role=\"tabpanel\">",
    "                <div class=\"card\">",
    "                    <h2>Add Project <span class=\"badge\">js/projects-data.js</span></h2>",
    "                    <form class=\"rs-admin-form\" id=\"projectForm\">",
    "",
    "",
    "",
    "",
    "",
    "",
    "<div class=\"rs-admin-row\"><div><label>ID (unique, lowercase, hyphens)</label><input name=\"id\" placeholder=\"my-new-project\" required=\"\"/></div><div><label>Category</label>",
    "<select id=\"projCat\" name=\"category\">",
    "<option value=\"threat-analysis\">Threat Analysis</option>",
    "<option value=\"soc-home-lab\">SOC Home Lab</option>",
    "<option value=\"extra-projects\">Extra Projects</option>",
    "<option value=\"security-plus-labs\">Security+ Labs</option>",
    "</select>",
    "</div></div><div class=\"rs-admin-row\"><div><label>Title</label><input name=\"title\" required=\"\"/></div><div><label>Featured</label>",
    "<div class=\"checkbox\"><input name=\"featured\" type=\"checkbox\"/><span>Show on home page</span></div>",
    "</div></div><div class=\"rs-admin-row\"><div style=\"width:100%\"><label>Summary</label><textarea name=\"summary\" placeholder=\"One-paragraph summary\" required=\"\"></textarea></div></div><div class=\"rs-admin-row\"><div><label>Skills (comma-separated)</label><input name=\"skills\" placeholder=\"SIEM, Detection, KQL\"/></div></div><div class=\"rs-admin-row\"><div><label>Image URL</label><input name=\"image\" placeholder=\"https://... or local path like Extra_Projects/CIM.png\"/></div></div><div class=\"rs-admin-row\"><div><label>GitHub Repo URL</label><input name=\"github\" placeholder=\"https://github.com/.../tree/main/...\"/></div><div><label>Readme URL</label><input name=\"readme\" placeholder=\"https://github.com/.../blob/main/README.md\"/></div></div><div class=\"rs-admin-submit\">",
    "<button class=\"btn btn-primary\" type=\"submit\">Add Project</button>",
    "</div>",
    "</form>",
    "                    <div id=\"projectPreview\" class=\"preview-card hidden\"></div>",
    "                </div>",
    "",
    "                <div class=\"card edit-mode hidden\" id=\"projectEditWrap\">",
    "                    <h3 id=\"projectEditTitle\">Edit Project</h3>",
    "                    <form class=\"rs-admin-form\" id=\"projectEditForm\">",
    "<input name=\"idx\" type=\"hidden\"/>",
    "",
    "",
    "",
    "",
    "",
    "",
    "<div class=\"rs-admin-row\"><div><label>ID</label><input name=\"id\" required=\"\"/></div><div><label>Category</label><select name=\"category\">",
    "<option value=\"threat-analysis\">Threat Analysis</option>",
    "<option value=\"soc-home-lab\">SOC Home Lab</option>",
    "<option value=\"extra-projects\">Extra Projects</option>",
    "<option value=\"security-plus-labs\">Security+ Labs</option>",
    "</select></div></div><div class=\"rs-admin-row\"><div><label>Title</label><input name=\"title\" required=\"\"/></div><div><label>Featured</label><div class=\"checkbox\"><input name=\"featured\" type=\"checkbox\"/><span>Featured</span></div></div></div><div class=\"rs-admin-row\"><div style=\"width:100%\"><label>Summary</label><textarea name=\"summary\" required=\"\"></textarea></div></div><div class=\"rs-admin-row\"><div><label>Skills</label><input name=\"skills\"/></div></div><div class=\"rs-admin-row\"><div><label>Image URL</label><input name=\"image\"/></div></div><div class=\"rs-admin-row\"><div><label>GitHub URL</label><input name=\"github\"/></div><div><label>Readme URL</label><input name=\"readme\"/></div></div><div class=\"rs-admin-edit-actions\">",
    "<button class=\"btn btn-primary\" type=\"submit\">Update Project</button>",
    "<button class=\"btn btn-ghost\" id=\"projectEditCancel\" type=\"button\">Cancel</button>",
    "</div>",
    "</form>",
    "                    <div id=\"projectEditPreview\" class=\"preview-card\"></div>",
    "                </div>",
    "",
    "                <div class=\"card\">",
    "                    <h2>Existing Projects</h2>",
    "                    <ul class=\"list\" id=\"projectsList\"></ul>",
    "                    <p class=\"muted hidden\" id=\"projectsEmpty\">No projects yet.</p>",
    "                </div>",
    "            </section>",
    "",
    "            <!-- WRITEUPS PANEL -->",
    "            <section class=\"panel\" id=\"panel-writeups\" role=\"tabpanel\">",
    "                <div class=\"card\">",
    "                    <h2>Add Writeup <span class=\"badge\">js/writeups-data.js</span></h2>",
    "                    <form class=\"rs-admin-form\" id=\"writeupForm\">",
    "",
    "",
    "",
    "",
    "",
    "",
    "<div class=\"rs-admin-row\"><div><label>ID (unique, lowercase, hyphens)</label><input name=\"id\" placeholder=\"my-writeup\" required=\"\"/></div><div><label>Category</label>",
    "<select id=\"wrCat\" name=\"category\">",
    "<option value=\"challenges\">Challenges</option>",
    "<option value=\"ctf\">CTFs</option>",
    "<option value=\"soc-simulator\">SOC Simulator</option>",
    "<option value=\"articles\">Articles</option>",
    "</select>",
    "</div></div><div class=\"rs-admin-row\"><div><label>Title</label><input name=\"title\" required=\"\"/></div><div><label>Platform</label><input name=\"platform\" placeholder=\"TryHackMe, LinkedIn, etc.\"/></div></div><div class=\"rs-admin-row\"><div><label>Date (YYYY-MM or YYYY-MM-DD)</label><input name=\"date\" placeholder=\"2026-01\"/></div><div><label>Tags (comma-separated)</label><input name=\"tags\" placeholder=\"MITRE ATT&amp;CK, Wireshark, Registry\"/></div></div><div class=\"rs-admin-row\"><div style=\"width:100%\"><label>Summary</label><textarea name=\"summary\" placeholder=\"One-paragraph summary\" required=\"\"></textarea></div></div><div class=\"rs-admin-row\"><div><label>Thumbnail (relative to assets/writeups/)</label><input name=\"thumbnail\" placeholder=\"challenges/My-Room/thumb.png\"/></div></div><fieldset style=\"border:1px solid var(--border); border-radius:6px; padding:12px; margin-bottom:12px;\">",
    "<legend style=\"font-size:.8rem; color:var(--muted); padding:0 6px;\">Content source (exactly one)</legend>",
    "<div class=\"rs-admin-row\">",
    "<div style=\"flex:1 1 100%\"><label><input checked=\"\" name=\"sourceType\" type=\"radio\" value=\"readme\"/> GitHub readme/blob URL</label></div>",
    "<div style=\"flex:1 1 100%\"><label><input name=\"sourceType\" type=\"radio\" value=\"path\"/> Local markdown path</label></div>",
    "<div style=\"flex:1 1 100%\"><label><input name=\"sourceType\" type=\"radio\" value=\"url\"/> External article URL</label></div>",
    "</div>",
    "<div class=\"rs-admin-row\">",
    "<div style=\"width:100%\"><label>Value</label><input name=\"sourceValue\" placeholder=\"https://github.com/.../blob/main/.../report.md\" required=\"\"/></div>",
    "</div>",
    "</fieldset>",
    "<div class=\"rs-admin-submit\">",
    "<button class=\"btn btn-primary\" type=\"submit\">Add Writeup</button>",
    "</div>",
    "</form>",
    "                    <div id=\"writeupPreview\" class=\"preview-card hidden\"></div>",
    "                </div>",
    "",
    "                <div class=\"card edit-mode hidden\" id=\"writeupEditWrap\">",
    "                    <h3 id=\"writeupEditTitle\">Edit Writeup</h3>",
    "                    <form class=\"rs-admin-form\" id=\"writeupEditForm\">",
    "<input name=\"idx\" type=\"hidden\"/>",
    "",
    "",
    "",
    "",
    "",
    "",
    "<div class=\"rs-admin-row\"><div><label>ID</label><input name=\"id\" required=\"\"/></div><div><label>Category</label><select name=\"category\">",
    "<option value=\"challenges\">Challenges</option>",
    "<option value=\"ctf\">CTFs</option>",
    "<option value=\"soc-simulator\">SOC Simulator</option>",
    "<option value=\"articles\">Articles</option>",
    "</select></div></div><div class=\"rs-admin-row\"><div><label>Title</label><input name=\"title\" required=\"\"/></div><div><label>Platform</label><input name=\"platform\"/></div></div><div class=\"rs-admin-row\"><div><label>Date</label><input name=\"date\"/></div><div><label>Tags</label><input name=\"tags\"/></div></div><div class=\"rs-admin-row\"><div style=\"width:100%\"><label>Summary</label><textarea name=\"summary\" required=\"\"></textarea></div></div><div class=\"rs-admin-row\"><div><label>Thumbnail</label><input name=\"thumbnail\"/></div></div><div class=\"rs-admin-row\"><div><label>Source Type</label><select name=\"sourceType\"><option value=\"readme\">readme</option><option value=\"path\">path</option><option value=\"url\">url</option></select></div><div><label>Source Value</label><input name=\"sourceValue\"/></div></div><div class=\"rs-admin-edit-actions\">",
    "<button class=\"btn btn-primary\" type=\"submit\">Update Writeup</button>",
    "<button class=\"btn btn-ghost\" id=\"writeupEditCancel\" type=\"button\">Cancel</button>",
    "</div>",
    "</form>",
    "                    <div id=\"writeupEditPreview\" class=\"preview-card\"></div>",
    "                </div>",
    "",
    "                <div class=\"card\">",
    "                    <h2>Existing Writeups</h2>",
    "                    <ul class=\"list\" id=\"writeupsList\"></ul>",
    "                    <p class=\"muted hidden\" id=\"writeupsEmpty\">No writeups yet.</p>",
    "                </div>",
    "            </section>",
    "",
    "            <footer class=\"footer\">",
    "                Commits go to <code>main</code> \u2192 Vercel auto-deploys. No build step. <span style=\"white-space:nowrap\">\u00b7 UI v4 + protected session \u2014 desktop layout</span>",
    "            </footer>",
    "        </div>",
    "    </div>",
    "",
    "    <script>",
    "        /* ================================================================",
    "           HIDDEN ADMIN CONSOLE with preview & improved edit UX",
    "        ================================================================ */",
    "        (function () {",
    "            const API = \"/api/admin\";",
    "            const FILES = {",
    "                skills: \"js/skills-data.js\",",
    "                projects: \"js/projects-data.js\",",
    "                writeups: \"js/writeups-data.js\",",
    "            };",
    "",
    "            const $ = (sel, ctx = document) => ctx.querySelector(sel);",
    "            const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];",
    "            const el = (tag, attrs = {}, ...kids) => {",
    "                const n = document.createElement(tag);",
    "                Object.entries(attrs).forEach(([k, v]) => { if (v != null && v !== false) n.setAttribute(k, v === true ? \"\" : v); });",
    "                kids.flat().forEach(k => { if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(String(k))); });",
    "                return n;",
    "            };",
    "            const toast = (msg, type = \"ok\") => {",
    "                const t = el(\"div\", { class: \"toast \" + type }, msg);",
    "                document.body.append(t);",
    "                setTimeout(() => { t.style.opacity = \"0\"; setTimeout(() => t.remove(), 200); }, 3500);",
    "            };",
    "            const statusBar = (msg, type = \"ok\") => {",
    "                const b = $(\"#statusBar\");",
    "                b.innerHTML = \"\";",
    "                if (msg) b.append(el(\"div\", { class: \"status \" + type }, msg));",
    "            };",
    "",
    "            const LOGIN = \"/admin-kx9f2.html\";",
    "            const deadline = performance.now() + Math.max(0, __SESSION_REMAINING_MS__ - 1000);",
    "            let leaving = false;",
    "            function showLogin() {",
    "                if (leaving) return;",
    "                leaving = true;",
    "                document.documentElement.style.visibility = \"hidden\";",
    "                location.replace(LOGIN);",
    "            }",
    "            function checkDeadline() {",
    "                if (performance.now() >= deadline) showLogin();",
    "            }",
    "            setTimeout(showLogin, Math.max(0, deadline - performance.now()));",
    "            document.addEventListener(\"visibilitychange\", () => {",
    "                if (!document.hidden) checkDeadline();",
    "            });",
    "            window.addEventListener(\"focus\", checkDeadline);",
    "            async function api(path, opts = {}) {",
    "                checkDeadline();",
    "                if (leaving) throw new Error(\"Session expired\");",
    "                const res = await fetch(API + path, { ...opts,",
    "                    headers: { \"Content-Type\": \"application/json\" },",
    "                    credentials: \"same-origin\", cache: \"no-store\" });",
    "                const data = await res.json().catch(() => ({}));",
    "                if (!res.ok || data.ok === false) {",
    "                    if (res.status === 401) showLogin();",
    "                    throw new Error(data.error || \"Request failed (\" + res.status + \")\");",
    "                }",
    "                return data;",
    "            }",
    "",
    "            async function readFile(file) {",
    "                return api(\"?file=\" + encodeURIComponent(file), { method: \"GET\" });",
    "            }",
    "",
    "            async function writeFile(file, content, message) {",
    "                return api(\"\", { method: \"POST\", body: JSON.stringify({ file, content, message }) });",
    "            }",
    "",
    "            function parseConfig(text, varName) {",
    "                // Evaluate the real file so formatting/comments/line endings don't matter.",
    "                // The file assigns `window.<VAR> = {...};` \u2014 give it a window and read it back.",
    "                const sandbox = { window: {} };",
    "                try {",
    "                    Function(\"window\", text)(sandbox.window);",
    "                } catch (e) {",
    "                    throw new Error(\"Could not parse \" + varName + \": \" + e.message);",
    "                }",
    "                const cfg = sandbox.window[varName];",
    "                if (!cfg) throw new Error(\"Could not find \" + varName + \" in file (file may be empty or not yet created)\");",
    "                return cfg;",
    "            }",
    "",
    "            function serializeConfig(obj, varName) {",
    "                return \"/* Auto-generated by admin console \u2014 do not hand-edit the structure */\\n\" +",
    "                       \"window.\" + varName + \" = \" + JSON.stringify(obj, null, 4) + \";\\n\";",
    "            }",
    "",
    "            /* ---------- UI state ---------- */",
    "            let skillsCfg = null, projectsCfg = null, writeupsCfg = null;",
    "",
    "            /* ---------- tabs ---------- */",
    "            $$(\".tab\").forEach(btn => {",
    "                btn.addEventListener(\"click\", () => {",
    "                    $$(\".tab\").forEach(b => { b.classList.remove(\"active\"); b.setAttribute(\"aria-selected\", \"false\"); });",
    "                    $$(\".panel\").forEach(p => p.classList.remove(\"active\"));",
    "                    btn.classList.add(\"active\"); btn.setAttribute(\"aria-selected\", \"true\");",
    "                    $(\"#panel-\" + btn.dataset.tab).classList.add(\"active\");",
    "                });",
    "            });",
    "",
    "            /* ---------- signout ---------- */",
    "            $(\"#signoutBtn\").addEventListener(\"click\", async () => {",
    "                try { await api(\"\", {method:\"POST\", body:JSON.stringify({action:\"logout\"})}); showLogin(); }",
    "                catch(e) { toast(e.message, \"err\"); }",
    "            });",
    "",
    "            /* ---------- load all catalogs ---------- */",
    "            async function loadOne(file, varName, notes) {",
    "                try {",
    "                    const d = await readFile(file);",
    "                    return parseConfig(d.content, varName);",
    "                } catch (e) {",
    "                    notes.push(file + \" \u2014 \" + e.message);",
    "                    return null;   // unavailable: saving is blocked so we never clobber it",
    "                }",
    "            }",
    "",
    "            async function loadAll() {",
    "                statusBar(\"Loading catalogs...\", \"warn\");",
    "                try {",
    "                    const notes = [];",
    "                    const [s, p, w] = await Promise.all([",
    "                        loadOne(FILES.skills, \"SKILLS_CONFIG\", notes),",
    "                        loadOne(FILES.projects, \"PROJECTS_CONFIG\", notes),",
    "                        loadOne(FILES.writeups, \"WRITEUPS_CONFIG\", notes),",
    "                    ]);",
    "                    skillsCfg = s; projectsCfg = p; writeupsCfg = w;",
    "                    renderSkills(); renderProjects(); renderWriteups();",
    "                    const counts = (skillsCfg ? skillsCfg.skills.length : \"?\") + \" skills, \" +",
    "                                   (projectsCfg ? projectsCfg.items.length : \"?\") + \" projects, \" +",
    "                                   (writeupsCfg ? writeupsCfg.items.length : \"?\") + \" writeups\";",
    "                    if (notes.length) statusBar(\"Loaded \" + counts + \" \u2014 NOT loaded: \" + notes.join(\" | \") + \" (saving disabled for those until fixed)\", \"err\");",
    "                    else statusBar(\"Loaded \" + counts, \"ok\");",
    "                } catch (e) {",
    "                    statusBar(\"Load failed: \" + e.message, \"err\");",
    "                    toast(e.message, \"err\");",
    "                }",
    "            }",
    "",
    "            /* ---------- helpers ---------- */",
    "            const ICON_NAMES = [\"code\",\"network\",\"shield\",\"wrench\",\"layers\",\"chat\"];",
    "",
    "            function skillHtml(sk) {",
    "                return `",
    "                <div class=\"preview-skill\">",
    "                    <h4>${sk.title}</h4>",
    "                    <div class=\"preview-tags\">${sk.skills.map(s => '<span>' + s + '</span>').join('')}</div>",
    "                </div>`;",
    "            }",
    "",
    "            function projectHtml(pr) {",
    "                return `",
    "                <div class=\"preview-project\">",
    "                    <h4>${pr.title}</h4>",
    "                    <div class=\"preview-meta\">${pr.category} \u2022 ${pr.id} \u2022 ${pr.skills.join(', ')}</div>",
    "                    <div>${pr.summary}</div>",
    "                </div>`;",
    "            }",
    "",
    "            function writeupHtml(wr) {",
    "                const src = wr.path ? \"path\" : (wr.url ? \"url\" : \"readme\");",
    "                return `",
    "                <div class=\"preview-writeup\">",
    "                    <h4>${wr.title}</h4>",
    "                    <div class=\"preview-meta\">${wr.category} \u2022 ${wr.platform} \u2022 ${src}</div>",
    "                    <div>${wr.summary}</div>",
    "                </div>`;",
    "            }",
    "",
    "            /* ---------- render lists ---------- */",
    "            function renderSkills() {",
    "                const ul = $(\"#skillsList\");",
    "                ul.innerHTML = \"\";",
    "                if (!skillsCfg?.skills?.length) { $(\"#skillsEmpty\").classList.remove(\"hidden\"); return; }",
    "                $(\"#skillsEmpty\").classList.add(\"hidden\");",
    "                skillsCfg.skills.forEach((sk, idx) => {",
    "                    const li = el(\"li\",",
    "                        el(\"div\", { class: \"item-info\" },",
    "                            el(\"div\", { class: \"item-title\" }, sk.title),",
    "                            el(\"div\", { class: \"item-meta\" }, sk.skills.join(\", \") + \"  \u2022  index: \" + idx)",
    "                        ),",
    "                        el(\"div\", { class: \"item-actions\" },",
    "                            el(\"button\", { class: \"btn btn-ghost\", title: \"Edit\" }, \"Edit\"),",
    "                            el(\"button\", { class: \"btn btn-danger\", title: \"Delete\" }, \"Delete\")",
    "                        )",
    "                    );",
    "                    li.querySelector(\".btn-danger\").addEventListener(\"click\", () => deleteSkill(idx));",
    "                    li.querySelector(\".btn-ghost\").addEventListener(\"click\", () => editSkill(idx));",
    "                    ul.append(li);",
    "                });",
    "            }",
    "",
    "            function renderProjects() {",
    "                const ul = $(\"#projectsList\");",
    "                ul.innerHTML = \"\";",
    "                if (!projectsCfg?.items?.length) { $(\"#projectsEmpty\").classList.remove(\"hidden\"); return; }",
    "                $(\"#projectsEmpty\").classList.add(\"hidden\");",
    "                projectsCfg.items.forEach((pr, idx) => {",
    "                    const li = el(\"li\",",
    "                        el(\"div\", { class: \"item-info\" },",
    "                            el(\"div\", { class: \"item-title\" }, pr.title + (pr.featured ? \" \u2b50\" : \"\")),",
    "                            el(\"div\", { class: \"item-meta\" }, pr.category + \"  \u2022  id: \" + pr.id + \"  \u2022  index: \" + idx)",
    "                        ),",
    "                        el(\"div\", { class: \"item-actions\" },",
    "                            el(\"button\", { class: \"btn btn-ghost\" }, \"Edit\"),",
    "                            el(\"button\", { class: \"btn btn-danger\" }, \"Delete\")",
    "                        )",
    "                    );",
    "                    li.querySelector(\".btn-danger\").addEventListener(\"click\", () => deleteProject(idx));",
    "                    li.querySelector(\".btn-ghost\").addEventListener(\"click\", () => editProject(idx));",
    "                    ul.append(li);",
    "                });",
    "            }",
    "",
    "            function renderWriteups() {",
    "                const ul = $(\"#writeupsList\");",
    "                ul.innerHTML = \"\";",
    "                if (!writeupsCfg?.items?.length) { $(\"#writeupsEmpty\").classList.remove(\"hidden\"); return; }",
    "                $(\"#writeupsEmpty\").classList.add(\"hidden\");",
    "                writeupsCfg.items.forEach((wr, idx) => {",
    "                    const src = wr.path ? \"path\" : (wr.url ? \"url\" : \"readme\");",
    "                    const li = el(\"li\",",
    "                        el(\"div\", { class: \"item-info\" },",
    "                            el(\"div\", { class: \"item-title\" }, wr.title),",
    "                            el(\"div\", { class: \"item-meta\" }, wr.category + \"  \u2022  \" + wr.platform + \"  \u2022  \" + src + \"  \u2022  index: \" + idx)",
    "                        ),",
    "                        el(\"div\", { class: \"item-actions\" },",
    "                            el(\"button\", { class: \"btn btn-ghost\" }, \"Edit\"),",
    "                            el(\"button\", { class: \"btn btn-danger\" }, \"Delete\")",
    "                        )",
    "                    );",
    "                    li.querySelector(\".btn-danger\").addEventListener(\"click\", () => deleteWriteup(idx));",
    "                    li.querySelector(\".btn-ghost\").addEventListener(\"click\", () => editWriteup(idx));",
    "                    ul.append(li);",
    "                });",
    "            }",
    "",
    "            /* ---------- generic save ---------- */",
    "            async function save(fileKey, cfg, varName, message) {",
    "                const content = serializeConfig(cfg, varName);",
    "                try {",
    "                    statusBar(\"Committing...\", \"warn\");",
    "                    await writeFile(FILES[fileKey], content, message);",
    "                    statusBar(\"Committed \u2014 Vercel will deploy in a moment\", \"ok\");",
    "                    toast(\"Saved & committed\");",
    "                    await loadAll();",
    "                } catch (e) {",
    "                    statusBar(\"Commit failed: \" + e.message, \"err\");",
    "                    toast(e.message, \"err\");",
    "                }",
    "            }",
    "",
    "            /* ---------- SKILLS CRUD ---------- */",
    "            function skillFromForm(f) {",
    "                return {",
    "                    title: f.title.value.trim(),",
    "                    desc: f.desc.value.trim(),",
    "                    skills: f.skills.value.split(\",\").map(s => s.trim()).filter(Boolean),",
    "                    icon: f.icon.value,",
    "                    mark: f.mark.value,",
    "                    link: f.link.value.trim() || \"blogs.html\",",
    "                    linkLabel: f.linkLabel.value.trim() || \"View Evidence\",",
    "                };",
    "            }",
    "",
    "            $(\"#skillForm\").addEventListener(\"submit\", async e => {",
    "                e.preventDefault();",
    "                const sk = skillFromForm(e.target);",
    "                if (!sk.title) return toast(\"Title required\", \"err\");",
    "                skillsCfg.skills.push(sk);",
    "                e.target.reset();",
    "                $(\"#skillPreview\").classList.add(\"hidden\");",
    "                await save(\"skills\", skillsCfg, \"SKILLS_CONFIG\", \"[admin] add skill: \" + sk.title);",
    "            });",
    "",
    "            function previewSkill(sk) {",
    "                const p = $(\"#skillPreview\");",
    "                p.innerHTML = skillHtml(sk);",
    "                p.classList.remove(\"hidden\");",
    "            }",
    "",
    "            $$(\"#skillForm input, #skillForm select\").forEach(input => {",
    "                input.addEventListener(\"input\", () => {",
    "                    const sk = skillFromForm($(\"#skillForm\"));",
    "                    if (sk.title) previewSkill(sk); else $(\"#skillPreview\").classList.add(\"hidden\");",
    "                });",
    "            });",
    "",
    "            function editSkill(idx) {",
    "                const sk = skillsCfg.skills[idx];",
    "                const f = $(\"#skillEditForm\");",
    "                f.idx.value = idx;",
    "                f.title.value = sk.title; f.desc.value = sk.desc; f.skills.value = sk.skills.join(\", \");",
    "                f.icon.value = sk.icon; f.mark.value = sk.mark; f.link.value = sk.link; f.linkLabel.value = sk.linkLabel;",
    "                $(\"#skillEditTitle\").textContent = \"Edit Skill: \" + sk.title;",
    "                $(\"#skillEditWrap\").classList.remove(\"hidden\");",
    "                $(\"#skillEditPreview\").innerHTML = skillHtml(sk);",
    "                $$(\".tab\")[0].click();",
    "            }",
    "",
    "            $(\"#skillEditCancel\").addEventListener(\"click\", () => {",
    "                $(\"#skillEditWrap\").classList.add(\"hidden\");",
    "            });",
    "",
    "            $(\"#skillEditForm\").addEventListener(\"submit\", async e => {",
    "                e.preventDefault();",
    "                const idx = Number(e.target.idx.value);",
    "                const sk = skillFromForm(e.target);",
    "                if (!sk.title) return toast(\"Title required\", \"err\");",
    "                skillsCfg.skills[idx] = sk;",
    "                e.target.reset();",
    "                $(\"#skillEditWrap\").classList.add(\"hidden\");",
    "                await save(\"skills\", skillsCfg, \"SKILLS_CONFIG\", \"[admin] update skill: \" + sk.title);",
    "            });",
    "",
    "            function deleteSkill(idx) {",
    "                if (!confirm(\"Delete this skill?\")) return;",
    "                skillsCfg.skills.splice(idx, 1);",
    "                save(\"skills\", skillsCfg, \"SKILLS_CONFIG\", \"[admin] delete skill\");",
    "            }",
    "",
    "            /* ---------- PROJECTS CRUD ---------- */",
    "            function projectFromForm(f) {",
    "                return {",
    "                    id: f.id.value.trim(),",
    "                    category: f.category.value,",
    "                    title: f.title.value.trim(),",
    "                    featured: f.featured.checked,",
    "                    summary: f.summary.value.trim(),",
    "                    skills: f.skills.value.split(\",\").map(s => s.trim()).filter(Boolean),",
    "                    image: f.image.value.trim() || \"NA\",",
    "                    github: f.github.value.trim(),",
    "                    readme: f.readme.value.trim(),",
    "                };",
    "            }",
    "",
    "            $(\"#projectForm\").addEventListener(\"submit\", async e => {",
    "                e.preventDefault();",
    "                const pr = projectFromForm(e.target);",
    "                if (!pr.id || !pr.title) return toast(\"ID and title required\", \"err\");",
    "                if (e.target.dataset.editIdx !== undefined) {",
    "                    projectsCfg.items[Number(e.target.dataset.editIdx)] = pr;",
    "                    delete e.target.dataset.editIdx;",
    "                    e.target.querySelector(\"button[type=submit]\").textContent = \"Add Project\";",
    "                } else {",
    "                    const existing = projectsCfg.items.findIndex(p => p.id === pr.id);",
    "                    if (existing >= 0) return toast(\"ID already exists\", \"err\");",
    "                    projectsCfg.items.push(pr);",
    "                }",
    "                e.target.reset();",
    "                await save(\"projects\", projectsCfg, \"PROJECTS_CONFIG\", \"[admin] \" + (e.target.dataset.editIdx ? \"update\" : \"add\") + \" project: \" + pr.id);",
    "            });",
    "",
    "            function previewProject(pr) {",
    "                const p = $(\"#projectPreview\");",
    "                p.innerHTML = projectHtml(pr);",
    "                p.classList.remove(\"hidden\");",
    "            }",
    "",
    "            $$(\"#projectForm input, #projectForm select, #projectForm textarea, #projectForm input[type=checkbox]\").forEach(input => {",
    "                input.addEventListener(\"input\", () => {",
    "                    const pr = projectFromForm($(\"#projectForm\"));",
    "                    if (pr.title) previewProject(pr); else $(\"#projectPreview\").classList.add(\"hidden\");",
    "                });",
    "            });",
    "",
    "            function editProject(idx) {",
    "                const pr = projectsCfg.items[idx];",
    "                const f = $(\"#projectEditForm\");",
    "                f.idx.value = idx;",
    "                f.id.value = pr.id; f.category.value = pr.category; f.title.value = pr.title;",
    "                f.featured.checked = pr.featured; f.summary.value = pr.summary;",
    "                f.skills.value = pr.skills.join(\", \"); f.image.value = pr.image;",
    "                f.github.value = pr.github; f.readme.value = pr.readme;",
    "                $(\"#projectEditTitle\").textContent = \"Edit Project: \" + pr.title;",
    "                $(\"#projectEditWrap\").classList.remove(\"hidden\");",
    "                $(\"#projectEditPreview\").innerHTML = projectHtml(pr);",
    "                $$(\".tab\")[1].click();",
    "            }",
    "",
    "            $(\"#projectEditCancel\").addEventListener(\"click\", () => {",
    "                $(\"#projectEditWrap\").classList.add(\"hidden\");",
    "            });",
    "",
    "            $(\"#projectEditForm\").addEventListener(\"submit\", async e => {",
    "                e.preventDefault();",
    "                const idx = Number(e.target.idx.value);",
    "                const pr = projectFromForm(e.target);",
    "                if (!pr.id || !pr.title) return toast(\"ID and title required\", \"err\");",
    "                projectsCfg.items[idx] = pr;",
    "                e.target.reset();",
    "                $(\"#projectEditWrap\").classList.add(\"hidden\");",
    "                await save(\"projects\", projectsCfg, \"PROJECTS_CONFIG\", \"[admin] update project: \" + pr.id);",
    "            });",
    "",
    "            function deleteProject(idx) {",
    "                if (!confirm(\"Delete this project?\")) return;",
    "                projectsCfg.items.splice(idx, 1);",
    "                save(\"projects\", projectsCfg, \"PROJECTS_CONFIG\", \"[admin] delete project\");",
    "            }",
    "",
    "            /* ---------- WRITEUPS CRUD ---------- */",
    "            function writeupFromForm(f) {",
    "                const obj = {",
    "                    id: f.id.value.trim(),",
    "                    category: f.category.value,",
    "                    title: f.title.value.trim(),",
    "                    platform: f.platform.value.trim(),",
    "                    date: f.date.value.trim() || undefined,",
    "                    summary: f.summary.value.trim(),",
    "                    tags: f.tags.value.split(\",\").map(s => s.trim()).filter(Boolean),",
    "                    thumbnail: f.thumbnail.value.trim() || undefined,",
    "                };",
    "                const sourceType = f.sourceType.value;",
    "                const val = f.sourceValue.value.trim();",
    "                if (sourceType === \"readme\") obj.readme = val;",
    "                else if (sourceType === \"path\") obj.path = val;",
    "                else obj.url = val;",
    "                return obj;",
    "            }",
    "",
    "            $(\"#writeupForm\").addEventListener(\"submit\", async e => {",
    "                e.preventDefault();",
    "                const wr = writeupFromForm(e.target);",
    "                if (!wr.id || !wr.title) return toast(\"ID and title required\", \"err\");",
    "                if (!wr.path && !wr.url && !wr.readme) return toast(\"Content source required\", \"err\");",
    "                if (e.target.dataset.editIdx !== undefined) {",
    "                    writeupsCfg.items[Number(e.target.dataset.editIdx)] = wr;",
    "                    delete e.target.dataset.editIdx;",
    "                    e.target.querySelector(\"button[type=submit]\").textContent = \"Add Writeup\";",
    "                } else {",
    "                    const existing = writeupsCfg.items.findIndex(w => w.id === wr.id);",
    "                    if (existing >= 0) return toast(\"ID already exists\", \"err\");",
    "                    writeupsCfg.items.push(wr);",
    "                }",
    "                e.target.reset();",
    "                await save(\"writeups\", writeupsCfg, \"WRITEUPS_CONFIG\", \"[admin] \" + (e.target.dataset.editIdx ? \"update\" : \"add\") + \" writeup: \" + wr.id);",
    "            });",
    "",
    "            function previewWriteup(wr) {",
    "                const p = $(\"#writeupPreview\");",
    "                p.innerHTML = writeupHtml(wr);",
    "                p.classList.remove(\"hidden\");",
    "            }",
    "",
    "            $$(\"#writeupForm input, #writeupForm select, #writeupForm textarea\").forEach(input => {",
    "                input.addEventListener(\"input\", () => {",
    "                    const wr = writeupFromForm($(\"#writeupForm\"));",
    "                    if (wr.title) previewWriteup(wr); else $(\"#writeupPreview\").classList.add(\"hidden\");",
    "                });",
    "            });",
    "",
    "            function editWriteup(idx) {",
    "                const wr = writeupsCfg.items[idx];",
    "                const f = $(\"#writeupEditForm\");",
    "                f.idx.value = idx;",
    "                f.id.value = wr.id; f.category.value = wr.category; f.title.value = wr.title;",
    "                f.platform.value = wr.platform || \"\"; f.date.value = wr.date || \"\";",
    "                f.summary.value = wr.summary; f.tags.value = wr.tags.join(\", \");",
    "                f.thumbnail.value = wr.thumbnail || \"\";",
    "                f.sourceValue.value = wr.readme || wr.path || wr.url || \"\";",
    "                f.sourceType.value = wr.readme ? \"readme\" : (wr.path ? \"path\" : \"url\");",
    "                $(\"#writeupEditTitle\").textContent = \"Edit Writeup: \" + wr.title;",
    "                $(\"#writeupEditWrap\").classList.remove(\"hidden\");",
    "                $(\"#writeupEditPreview\").innerHTML = writeupHtml(wr);",
    "                $$(\".tab\")[2].click();",
    "            }",
    "",
    "            $(\"#writeupEditCancel\").addEventListener(\"click\", () => {",
    "                $(\"#writeupEditWrap\").classList.add(\"hidden\");",
    "            });",
    "",
    "            $(\"#writeupEditForm\").addEventListener(\"submit\", async e => {",
    "                e.preventDefault();",
    "                const idx = Number(e.target.idx.value);",
    "                const wr = writeupFromForm(e.target);",
    "                if (!wr.id || !wr.title) return toast(\"ID and title required\", \"err\");",
    "                if (!wr.path && !wr.url && !wr.readme) return toast(\"Content source required\", \"err\");",
    "                writeupsCfg.items[idx] = wr;",
    "                e.target.reset();",
    "                $(\"#writeupEditWrap\").classList.add(\"hidden\");",
    "                await save(\"writeups\", writeupsCfg, \"WRITEUPS_CONFIG\", \"[admin] update writeup: \" + wr.id);",
    "            });",
    "",
    "            function deleteWriteup(idx) {",
    "                if (!confirm(\"Delete this writeup?\")) return;",
    "                writeupsCfg.items.splice(idx, 1);",
    "                save(\"writeups\", writeupsCfg, \"WRITEUPS_CONFIG\", \"[admin] delete writeup\");",
    "            }",
    "",
    "            /* ---------- auto-login if token exists ---------- */",
    "            loadAll();",
    "            // Revalidate when a page is restored from browser history.",
    "            window.addEventListener(\"pagehide\", () => { document.documentElement.style.visibility = \"hidden\"; });",
    "            window.addEventListener(\"pageshow\", e => { if (e.persisted) location.reload(); });",
    "        })();",
    "    </script>",
    "</body>",
    "</html>"
].join("\n");

export default async function handler(req, res) {

    /* Prevent caching of sensitive API responses */

    res.setHeader(
        "Cache-Control",
        "no-store"
    );

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    /* HTTP method allowlist */

    if (
        !["GET", "POST", "OPTIONS"].includes(req.method)
    ) {

        return json(res, 405, {
            ok: false,
            error: "method not allowed"
        });
    }

    if (req.method === "OPTIONS") {
        res.statusCode = 204;
        return res.end();
    }

    /* ---------- SECURITY CONFIGURATION CHECK ---------- */

    if (
        !SECRET ||
        !TOKEN ||
        !/^[a-fA-F0-9]{64}$/.test(SESSION_SECRET || "") ||
        SESSION_SECRET === SECRET ||
        !TOTP_SECRET ||
        !REDIS_URL ||
        !REDIS_TOKEN
    ) {

        return json(res, 503, {
            ok: false,
            error: "authentication service unavailable"
        });
    }

    /* Decode TOTP secret */

    let key;

    try {

        key = decodeBase32(TOTP_SECRET);

    } catch {

        return json(res, 503, {
            ok: false,
            error: "authentication service unavailable"
        });
    }

    // Strict origin validation and JSON-only writes; browser cannot forge Origin.
    if (req.method === "POST" && (req.headers.origin !== ADMIN_ORIGIN ||
        !/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || ""))) {
        return json(res, 403, {ok:false,error:"request origin or content type not allowed"});
    }
    /* ---------- REQUEST BODY VALIDATION ---------- */

    let body = {};

    if (req.method === "POST") {

        try {

            body =
                typeof req.body === "string"
                    ? JSON.parse(req.body)
                    : (req.body ?? {});

            if (
                !body ||
                typeof body !== "object" ||
                Array.isArray(body)
            ) {
                throw new Error();
            }

        } catch {

            return json(res, 400, {
                ok: false,
                error: "invalid JSON body"
            });
        }
    }

    const q = req.query || {};

    const token = readSession(req);
    const dashboard = req.method === "GET" && q.view === "dashboard";
    /* MFA login: no bearer token returned to browser JavaScript. */
    if (req.method === "POST" && Object.hasOwn(body, "secret")) {
        const clientId = getClientId(req);
        try {
            const passwordOK = secretsMatch(body.secret, SECRET);
            const step = passwordOK ? matchingStep(body.otp, key) : null;
            const decision = await decideLogin(clientId, passwordOK, step, key);
            const {outcome,retryAfter,attempts} = decision;
            const events = {password_failed:["ADMIN_LOGIN_FAILED_PASSWORD","low"],otp_failed:["ADMIN_LOGIN_FAILED_OTP","medium"],otp_replay:["ADMIN_OTP_REPLAY_DETECTED","medium"]};
            if (events[outcome]) securityEvent(...events[outcome],{clientId,attempts});
            if (retryAfter > 0) {
                securityEvent(outcome.startsWith("password") ? "ADMIN_PASSWORD_RATE_LIMITED" : "ADMIN_OTP_RATE_LIMITED", "high", {clientId,retryAfter});
                return authRateLimited(res,retryAfter);
            }
            if (outcome !== "success") return json(res,401,{ok:false,error:"invalid credentials or code"});
            const replaced = await createSession(res);
            if (replaced) securityEvent("ADMIN_SESSION_REVOKED_BY_LOGIN","info",{clientId});
            securityEvent("ADMIN_SESSION_CREATED","info",{clientId,ttlSeconds:TOKEN_TTL_SECONDS});
            securityEvent("ADMIN_LOGIN_SUCCESS","info",{clientId,mfa:true});
            return json(res,200,{ok:true});
        } catch {
            securityEvent("ADMIN_AUTH_SERVICE_UNAVAILABLE","high",{clientId});
            return json(res,503,{ok:false,error:"authentication service unavailable"});
        }
    }
    /* Every protected request checks the live Redis session. */
    let remainingMs;
    try {
        remainingMs = await sessionRemainingMs(token);
        if (remainingMs <= 0) {
            if (token) securityEvent("ADMIN_SESSION_INVALID_OR_EXPIRED","info",{clientId:getClientId(req)});
            if (dashboard) return redirectLogin(res);
            return json(res,401,{ok:false,error:"unauthorized or session expired"});
        }
        if (req.method === "POST" && body.action === "logout") {
            const revoked = await revokeSession(token);
            if (!revoked) return json(res,401,{ok:false,error:"session already expired or replaced"});
            setSessionCookie(res,"",0);
            securityEvent("ADMIN_SESSION_REVOKED","info",{clientId:getClientId(req),reason:"logout"});
            securityEvent("ADMIN_LOGOUT","info",{clientId:getClientId(req)});
            return json(res,200,{ok:true});
        }
    } catch {
        return json(res,503,{ok:false,error:"authentication service unavailable"});
    }
    if (dashboard) {
        res.statusCode = 200;
        res.setHeader("Content-Type","text/html; charset=utf-8");
        return res.end(DASHBOARD_HTML.replace("__SESSION_REMAINING_MS__", String(remainingMs)));
    }

    /* ---------- SESSION PING ---------- */

    if (
        req.method === "GET" &&
        !q.file &&
        !body.file
    ) {

        return jsonWithToken(res, 200, {
            ok: true,
            ping: true,
            repo: `${OWNER}/${REPO}@${BRANCH}`
        });
    }

    /* ========================================================
       8. READ AN AUTHORIZED GITHUB FILE
       ======================================================== */

    if (
        req.method === "GET" &&
        q.file
    ) {

        const file = q.file;

        if (!validFile(file)) {

            return json(res, 400, {
                ok: false,
                error: "file not in the allow-list"
            });
        }

        const url =
            `${BASE}/repos/${OWNER}/${REPO}/contents/${file}` +
            `?ref=${encodeURIComponent(BRANCH)}`;

        const r = await fetch(url, {
            headers: ghHeaders()
        });

        if (!r.ok) {

            return jsonWithToken(res, 502, {
                ok: false,
                error: "GitHub read failed"
            });
        }

        const d = await r.json();

        const text = Buffer.from(
            d.content || "",
            "base64"
        ).toString("utf8");

        return jsonWithToken(res, 200, {
            ok: true,
            file,
            content: text,
            sha: d.sha,
            updatedAt: d.updated_at
        });
    }

    /* ========================================================
       9. COMMIT AN AUTHORIZED GITHUB FILE
       ======================================================== */

    if (
        req.method === "POST" &&
        (q.file || body.file)
    ) {

        const file = q.file || body.file;

        /* File authorization */

        if (!validFile(file)) {

            return jsonWithToken(res, 400, {
                ok: false,
                error: "file not in the allow-list"
            });
        }

        if (typeof body.content !== "string") return json(res,400,{ok:false,error:"content must be a string"});
        const content = body.content;

        /* Content size restriction */

        if (content.length > 500_000) {

            return jsonWithToken(res, 400, {
                ok: false,
                error: "content too large"
            });
        }

        /* Retrieve current file SHA */

        const readUrl =
            `${BASE}/repos/${OWNER}/${REPO}/contents/${file}` +
            `?ref=${encodeURIComponent(BRANCH)}`;

        const rr = await fetch(readUrl, {
            headers: ghHeaders()
        });

        let sha = null;

        if (rr.ok) {

            const d = await rr.json();
            sha = d.sha;

        } else if (rr.status !== 404) {

            return jsonWithToken(res, 502, {
                ok: false,
                error: "GitHub read failed"
            });
        }

        /* Prepare GitHub commit */

        const crUrl =
            `${BASE}/repos/${OWNER}/${REPO}/contents/${file}`;

        const payload = {

            message:
                body.message ||
                `[admin] update ${file}`,

            content: Buffer.from(
                content,
                "utf8"
            ).toString("base64"),

            branch: BRANCH
        };

        if (sha) {
            payload.sha = sha;
        }

        /* Commit authorized changes */

        const cr = await fetch(crUrl, {

            method: "PUT",

            headers: ghHeaders(),

            body: JSON.stringify(payload)
        });

        if (!cr.ok) {

            return jsonWithToken(res, 502, {
                ok: false,
                error: "GitHub commit failed"
            });
        }

        const cd = await cr.json();

        return jsonWithToken(res, 200, {
            ok: true,
            created: !sha,
            commit: cd.commit && cd.commit.sha,
            url: cd.content && cd.content.html_url
        });
    }

    /* ---------- UNKNOWN ROUTE ---------- */

    return json(res, 404, {
        ok: false,
        error: "unknown admin route"
    });
}
