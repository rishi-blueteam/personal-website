/* ================================================================
   PASSWORD RECOVERY
   Step 1: Google Authenticator code  -> emails a one-time code
   Step 2: emailed code + same browser -> sets a new password

   The new password is stored in Redis as a scrypt hash and replaces
   ADMIN_SECRET. To fall back to ADMIN_SECRET, delete the Redis key
   "r-secops:password:v1:administrator".
   ================================================================ */
import crypto from "node:crypto";
import { promisify } from "node:util";
import {
    SECRET, SESSION_SECRET, json, matchingStep, secretsMatch, getClientId,
    securityEvent, authRateLimited, redisAuthCommand, ACTIVE_SESSION_KEY,
    setSessionCookie, AUTH_PREFIX
} from "./core.js";

const scrypt = promisify(crypto.scrypt);
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 5 };

const PASSWORD_KEY = "r-secops:password:v1:administrator";
const PENDING_KEY = "r-secops:recovery:v1:pending";
const TRIES_KEY = "r-secops:recovery:v1:tries";
const RECOVERY_COOKIE = "__Host-rsecops_recovery";

const CODE_TTL_SECONDS = 600;
const CODE_MAX_ATTEMPTS = 5;
const IP_MAX_STARTS = 5;          // per 15 minutes
const GLOBAL_MAX_STARTS = 20;     // per 24 hours
const MIN_PASSWORD_LENGTH = 12;

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const RECOVERY_EMAIL = process.env.ADMIN_RECOVERY_EMAIL;
const RECOVERY_FROM = process.env.RECOVERY_FROM_EMAIL || "onboarding@resend.dev";

const hmac = value =>
    crypto.createHmac("sha256", SESSION_SECRET).update("recovery:v1:" + value).digest("hex");

/* ---------- PASSWORD STORAGE AND CHECK ---------- */

async function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const hash = await scrypt(password, salt, 64, SCRYPT_OPTIONS);
    return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyAdminPassword(submitted) {
    if (typeof submitted !== "string" || submitted.length > 1024) return false;
    const stored = await redisAuthCommand(["GET", PASSWORD_KEY]);
    if (stored === null) return secretsMatch(submitted, SECRET);
    const [scheme, saltHex, hashHex] = String(stored).split(":");
    if (scheme !== "scrypt" || !saltHex || !hashHex) throw new Error("Invalid stored password");
    const expected = Buffer.from(hashHex, "hex");
    const actual = await scrypt(submitted, Buffer.from(saltHex, "hex"), 64, SCRYPT_OPTIONS);
    return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
}

/* ---------- EMAIL ---------- */

async function sendMail(subject, text) {
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: RECOVERY_FROM, to: [RECOVERY_EMAIL], subject, text }),
        signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error("Email delivery failed");
}

/* ---------- COOKIE ---------- */

function setRecoveryCookie(res, value, age) {
    res.setHeader("Set-Cookie",
        `${RECOVERY_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`);
}

function readRecoveryCookie(req) {
    const match = String(req.headers.cookie || "")
        .split(";").map(x => x.trim())
        .find(x => x.startsWith(RECOVERY_COOKIE + "="));
    const value = match ? match.slice(RECOVERY_COOKIE.length + 1) : "";
    return /^[a-f0-9]{64}$/.test(value) ? value : "";
}

/* ---------- ATOMIC REDIS SCRIPTS ---------- */

// Returns 0 when allowed, otherwise seconds to wait.
const LIMIT_SCRIPT = `
local function hit(key, max, window)
    local n = redis.call("INCR", key)
    if n == 1 then redis.call("EXPIRE", key, window) end
    if n > tonumber(max) then return math.max(1, redis.call("TTL", key)) end
    return 0
end
local wait = hit(KEYS[1], ARGV[1], 900)
if wait > 0 then return wait end
return hit(KEYS[2], ARGV[2], 86400)
`;

// Single use of each authenticator time step, shared with normal login.
const CLAIM_STEP_SCRIPT = `
local current = math.floor(tonumber(redis.call("TIME")[1]) / 30)
local step = tonumber(ARGV[1])
if step ~= current and step ~= current - 1 then return 0 end
if not redis.call("SET", KEYS[1], "1", "NX", "EX", 120) then return 0 end
return 1
`;

// Verifies the emailed code, then changes the password and ends any session.
const FINISH_SCRIPT = `
local pending = redis.call("GET", KEYS[1])
if not pending then return "expired" end
if string.sub(pending, 1, 64) ~= ARGV[1] then return "expired" end
local tries = redis.call("INCR", KEYS[2])
if tries == 1 then redis.call("EXPIRE", KEYS[2], ARGV[4]) end
if tries > tonumber(ARGV[5]) then
    redis.call("DEL", KEYS[1], KEYS[2])
    return "expired"
end
if string.sub(pending, 66) ~= ARGV[2] then return "wrong" end
redis.call("SET", KEYS[3], ARGV[3])
redis.call("DEL", KEYS[1], KEYS[2], KEYS[4], KEYS[5], KEYS[6])
return "ok"
`;

/* ---------- STEP 1: AUTHENTICATOR CODE ---------- */

async function startRecovery(req, res, body, key, clientId) {
    const failed = () => json(res, 401, { ok: false, error: "invalid code" });
    if (typeof body.otp !== "string" || !/^\d{6}$/.test(body.otp)) return failed();

    const wait = await redisAuthCommand(["EVAL", LIMIT_SCRIPT, 2,
        `${AUTH_PREFIX}:recovery:${clientId}`, `${AUTH_PREFIX}:recovery:global`,
        IP_MAX_STARTS, GLOBAL_MAX_STARTS]);
    if (wait > 0) {
        securityEvent("ADMIN_RECOVERY_RATE_LIMITED", "high", { clientId, retryAfter: wait });
        return authRateLimited(res, wait);
    }

    const step = matchingStep(body.otp, key);
    const scope = crypto.createHash("sha256").update(key).digest("hex").slice(0, 32);
    const claimed = step === null ? 0 : await redisAuthCommand(["EVAL", CLAIM_STEP_SCRIPT, 1,
        `r-secops:mfa:${scope}:${step}`, step]);
    if (claimed !== 1) {
        securityEvent("ADMIN_RECOVERY_FAILED_OTP", "medium", { clientId });
        return failed();
    }

    const ticket = crypto.randomBytes(32).toString("hex");
    const code = String(crypto.randomInt(0, 100000000)).padStart(8, "0");
    await redisAuthCommand(["SET", PENDING_KEY,
        `${hmac("ticket:" + ticket)}:${hmac("code:" + ticket + code)}`, "EX", CODE_TTL_SECONDS]);
    await redisAuthCommand(["DEL", TRIES_KEY]);
    await sendMail("R_SecOps admin recovery code",
        `Your recovery code is ${code}. It expires in 10 minutes.\n\n` +
        `If you did not request this, someone has a valid authenticator code. ` +
        `Replace ADMIN_TOTP_SECRET now.`);

    setRecoveryCookie(res, ticket, CODE_TTL_SECONDS);
    securityEvent("ADMIN_RECOVERY_CODE_SENT", "high", { clientId });
    return json(res, 200, { ok: true });
}

/* ---------- STEP 2: EMAIL CODE AND NEW PASSWORD ---------- */

async function finishRecovery(req, res, body, clientId) {
    const ticket = readRecoveryCookie(req);
    const password = body.newPassword;
    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH || password.length > 1024) {
        return json(res, 400, { ok: false, error: `password must be ${MIN_PASSWORD_LENGTH} to 1024 characters` });
    }
    if (!ticket || typeof body.code !== "string" || !/^\d{8}$/.test(body.code)) {
        return json(res, 401, { ok: false, error: "invalid or expired recovery code" });
    }

    const lock = `${AUTH_PREFIX}:password:${clientId}`;
    const result = await redisAuthCommand(["EVAL", FINISH_SCRIPT, 6,
        PENDING_KEY, TRIES_KEY, PASSWORD_KEY, ACTIVE_SESSION_KEY, lock + ":attempts", lock + ":lock",
        hmac("ticket:" + ticket), hmac("code:" + ticket + body.code), await hashPassword(password),
        CODE_TTL_SECONDS, CODE_MAX_ATTEMPTS]);

    if (result !== "ok") {
        securityEvent("ADMIN_RECOVERY_FAILED_EMAIL_CODE", "medium", { clientId });
        return json(res, 401, { ok: false, error: "invalid or expired recovery code" });
    }

    setRecoveryCookie(res, "", 0);
    securityEvent("ADMIN_PASSWORD_RESET", "high", { clientId });
    // The password is already changed, so a failed notice must not report failure.
    try {
        await sendMail("R_SecOps admin password changed",
            "The admin password was just reset and active sessions were signed out.");
    } catch {
        securityEvent("ADMIN_RECOVERY_NOTICE_FAILED", "medium", { clientId });
    }
    return json(res, 200, { ok: true });
}

/* ---------- ROUTER ---------- */

export async function handleRecovery(req, res, body, key) {
    const clientId = getClientId(req);
    if (!RESEND_API_KEY || !RECOVERY_EMAIL) {
        return json(res, 503, { ok: false, error: "recovery is not configured" });
    }
    try {
        return body.action === "recover_start"
            ? await startRecovery(req, res, body, key, clientId)
            : await finishRecovery(req, res, body, clientId);
    } catch {
        securityEvent("ADMIN_RECOVERY_SERVICE_UNAVAILABLE", "high", { clientId });
        return json(res, 503, { ok: false, error: "recovery service unavailable" });
    }
}
