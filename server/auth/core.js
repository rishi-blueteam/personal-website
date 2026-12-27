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


export { OWNER, REPO, BRANCH, BASE, TOKEN, SECRET, SESSION_SECRET, TOTP_SECRET, REDIS_URL, REDIS_TOKEN, TOKEN_TTL_SECONDS, ghHeaders, json, decodeBase32, readSession, getClientId, secretsMatch, matchingStep, decideLogin, securityEvent, authRateLimited, createSession, sessionRemainingMs, redirectLogin, revokeSession, setSessionCookie, ADMIN_ORIGIN, validFile, jsonWithToken, redisAuthCommand, ACTIVE_SESSION_KEY, AUTH_PREFIX };
