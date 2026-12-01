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

// 30-minute absolute session lifetime
const TOKEN_TTL_SECONDS = 1800;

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

/* Generate a new authenticated session */

function freshToken() {

    const payload =
        `v2.${nowSec()}.${crypto.randomBytes(16).toString("hex")}`;

    const signature = crypto
        .createHmac("sha256", SESSION_SECRET)
        .update(payload)
        .digest("hex");

    return payload + "." + signature;
}

/* Validate session token */

function isTokenValid(token) {

    if (
        typeof token !== "string" ||
        !/^v2\.\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token)
    ) {
        return false;
    }

    const [version, ts, nonce, sig] = token.split(".");

    const age = nowSec() - Number(ts);

    if (
        age < 0 ||
        age >= TOKEN_TTL_SECONDS
    ) {
        return false;
    }

    const expected = crypto
        .createHmac("sha256", SESSION_SECRET)
        .update(`${version}.${ts}.${nonce}`)
        .digest("hex");

    return equal(sig, expected);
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

async function claimOtp(step, key) {

    /*
       Generate a namespace associated with the
       enrolled TOTP secret.
    */

    const scope = crypto
        .createHash("sha256")
        .update(key)
        .digest("hex")
        .slice(0, 32);

    const url = new URL(REDIS_URL);

    if (url.protocol !== "https:") {
        throw new Error("Redis must use HTTPS");
    }

    /*
       Atomic Redis operation:

       SET key 1 NX EX 120

       NX: Only set if the key does not exist.
       EX: Automatically expire after 120 seconds.

       Prevents the same OTP time step from
       being accepted multiple times.
    */

    const response = await fetch(url, {

        method: "POST",

        headers: {
            Authorization: `Bearer ${REDIS_TOKEN}`,
            "Content-Type": "application/json"
        },

        body: JSON.stringify([
            "SET",
            `r-secops:mfa:${scope}:${step}`,
            "1",
            "NX",
            "EX",
            120
        ]),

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
        throw new Error("Redis command failed");
    }

    /* OTP successfully claimed */

    if (data.result === "OK") {
        return true;
    }

    /* OTP time step already used */

    if (data.result === null) {
        return false;
    }

    throw new Error("Unexpected Redis response");
}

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

/* ================================================================
   ATOMIC AUTHENTICATION ATTEMPT RESERVATION

   Reserves an attempt before credential verification.

   KEYS[1] = Attempt counter
   KEYS[2] = Temporary lockout

   ARGV[1] = Maximum attempts
   ARGV[2] = Counting window
   ARGV[3] = Lockout duration
   ================================================================ */

const AUTH_RESERVE_SCRIPT = `
    local lockTTL = redis.call("TTL", KEYS[2])

    if lockTTL > 0 then
        return {0, lockTTL, 0}
    end

    local attempts = tonumber(
        redis.call("GET", KEYS[1]) or "0"
    )

    if attempts >= tonumber(ARGV[1]) then

        redis.call(
            "SET",
            KEYS[2],
            "1",
            "EX",
            ARGV[3]
        )

        redis.call("DEL", KEYS[1])

        return {0, tonumber(ARGV[3]), attempts}
    end

    attempts = redis.call("INCR", KEYS[1])

    if attempts == 1 then
        redis.call("EXPIRE", KEYS[1], ARGV[2])
    end

    return {1, 0, attempts}
`;

/* ---------- ATOMIC FAILURE HANDLING ---------- */

const AUTH_FAILURE_SCRIPT = `
    local lockTTL = redis.call("TTL", KEYS[2])

    if lockTTL > 0 then
        return {0, lockTTL}
    end

    local attempts = tonumber(
        redis.call("GET", KEYS[1]) or "0"
    )

    if attempts >= tonumber(ARGV[1]) then

        redis.call(
            "SET",
            KEYS[2],
            "1",
            "EX",
            ARGV[2]
        )

        redis.call("DEL", KEYS[1])

        return {0, tonumber(ARGV[2])}
    end

    return {1, 0}
`;

/* ---------- AUTHENTICATION KEY GENERATION ---------- */

function authKeys(type, identifier) {

    return [
        `${AUTH_PREFIX}:${type}:${identifier}:attempts`,
        `${AUTH_PREFIX}:${type}:${identifier}:lock`
    ];
}

/* ---------- RESERVE AUTHENTICATION ATTEMPT ---------- */

async function reserveAuthAttempt(type, identifier) {

    const maxAttempts =
        type === "password"
            ? PASSWORD_MAX_ATTEMPTS
            : OTP_MAX_ATTEMPTS;

    const [attemptKey, lockKey] =
        authKeys(type, identifier);

    const result = await redisAuthCommand([

        "EVAL",
        AUTH_RESERVE_SCRIPT,
        2,
        attemptKey,
        lockKey,
        maxAttempts,
        AUTH_WINDOW_SECONDS,
        AUTH_LOCKOUT_SECONDS
    ]);

    if (!Array.isArray(result) || result.length !== 3) {
        throw new Error("Invalid rate limiter response");
    }

    return {
        allowed: Number(result[0]) === 1,
        retryAfter: Number(result[1]),
        attempts: Number(result[2])
    };
}

/* ---------- REGISTER FAILED AUTHENTICATION ---------- */

async function registerAuthFailure(type, identifier) {

    const maxAttempts =
        type === "password"
            ? PASSWORD_MAX_ATTEMPTS
            : OTP_MAX_ATTEMPTS;

    const [attemptKey, lockKey] =
        authKeys(type, identifier);

    const result = await redisAuthCommand([

        "EVAL",
        AUTH_FAILURE_SCRIPT,
        2,
        attemptKey,
        lockKey,
        maxAttempts,
        AUTH_LOCKOUT_SECONDS
    ]);

    if (!Array.isArray(result) || result.length !== 2) {
        throw new Error("Invalid failure counter response");
    }

    return {
        allowed: Number(result[0]) === 1,
        retryAfter: Number(result[1])
    };
}

/* ---------- RESET FAILURE COUNTER ---------- */

async function resetAuthAttempts(type, identifier) {

    const [attemptKey] = authKeys(type, identifier);

    /*
       Do not remove an active lockout.
       Locks must expire automatically.
    */

    await redisAuthCommand([
        "DEL",
        attemptKey
    ]);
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

export default async function handler(req, res) {

    /* Prevent caching of sensitive API responses */

    res.setHeader(
        "Cache-Control",
        "no-store"
    );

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

    /* Authentication through Authorization header only */

    const token =
        typeof req.headers.authorization === "string"
            ? req.headers.authorization.replace(
                /^Bearer\s+/i,
                ""
            )
            : "";


/* ========================================================
   6. MULTI-FACTOR LOGIN WITH BRUTE-FORCE PROTECTION
   ======================================================== */

if (
    req.method === "POST" &&
    Object.hasOwn(body, "secret")
) {

    const clientId = getClientId(req);

    /*
       Single administrator account.

       OTP restrictions apply across every IP address,
       but only after successful password verification.
    */

    const otpAccountId = "administrator";

    try {

        /* =================================================
           STAGE 1 - PASSWORD RATE LIMITING
           ================================================= */

        const passwordLimit =
            await reserveAuthAttempt(
                "password",
                clientId
            );

        if (!passwordLimit.allowed) {

            securityEvent(
                "ADMIN_PASSWORD_RATE_LIMITED",
                "high",
                {
                    clientId,
                    retryAfter: passwordLimit.retryAfter
                }
            );

            return authRateLimited(
                res,
                passwordLimit.retryAfter
            );
        }

        /* ---------- VERIFY PASSWORD ---------- */

        if (!secretsMatch(body.secret, SECRET)) {

            const failure =
                await registerAuthFailure(
                    "password",
                    clientId
                );

            securityEvent(
                "ADMIN_LOGIN_FAILED_PASSWORD",
                "low",
                {
                    clientId,
                    attempts: passwordLimit.attempts
                }
            );

            if (!failure.allowed) {

                securityEvent(
                    "ADMIN_PASSWORD_RATE_LIMITED",
                    "high",
                    {
                        clientId,
                        retryAfter: failure.retryAfter
                    }
                );

                return authRateLimited(
                    res,
                    failure.retryAfter
                );
            }

            return json(res, 401, {
                ok: false,
                error: "invalid credentials or code"
            });
        }

        /*
           Password verified successfully.
           Reset password attempt counter.
        */

        await resetAuthAttempts(
            "password",
            clientId
        );

        /* =================================================
           STAGE 2 - OTP RATE LIMITING
           ================================================= */

        const otpLimit =
            await reserveAuthAttempt(
                "otp",
                otpAccountId
            );

        if (!otpLimit.allowed) {

            securityEvent(
                "ADMIN_OTP_RATE_LIMITED",
                "high",
                {
                    clientId,
                    retryAfter: otpLimit.retryAfter
                }
            );

            return authRateLimited(
                res,
                otpLimit.retryAfter
            );
        }

        /* ---------- VERIFY GOOGLE AUTHENTICATOR ---------- */

        const step = matchingStep(
            body.otp,
            key
        );

        if (step === null) {

            const failure =
                await registerAuthFailure(
                    "otp",
                    otpAccountId
                );

            securityEvent(
                "ADMIN_LOGIN_FAILED_OTP",
                "medium",
                {
                    clientId,
                    attempts: otpLimit.attempts
                }
            );

            if (!failure.allowed) {

                securityEvent(
                    "ADMIN_OTP_RATE_LIMITED",
                    "high",
                    {
                        clientId,
                        retryAfter: failure.retryAfter
                    }
                );

                return authRateLimited(
                    res,
                    failure.retryAfter
                );
            }

            return json(res, 401, {
                ok: false,
                error: "invalid credentials or code"
            });
        }

        /* =================================================
           STAGE 3 - OTP REPLAY PROTECTION
           ================================================= */

        const claimed = await claimOtp(
            step,
            key
        );

        if (!claimed) {

            const failure =
                await registerAuthFailure(
                    "otp",
                    otpAccountId
                );

            securityEvent(
                "ADMIN_OTP_REPLAY_DETECTED",
                "medium",
                {
                    clientId,
                    attempts: otpLimit.attempts
                }
            );

            if (!failure.allowed) {

                securityEvent(
                    "ADMIN_OTP_RATE_LIMITED",
                    "high",
                    {
                        clientId,
                        retryAfter: failure.retryAfter
                    }
                );

                return authRateLimited(
                    res,
                    failure.retryAfter
                );
            }

            return json(res, 401, {
                ok: false,
                error: "invalid credentials or code"
            });
        }

        /* =================================================
           STAGE 4 - AUTHENTICATION SUCCESS
           ================================================= */

        await resetAuthAttempts(
            "otp",
            otpAccountId
        );

        securityEvent(
            "ADMIN_LOGIN_SUCCESS",
            "info",
            {
                clientId,
                mfa: true
            }
        );

        return json(res, 200, {
            ok: true,
            token: freshToken()
        });

    } catch {

        /*
           Fail closed if Redis or another
           authentication security dependency fails.
        */

        securityEvent(
            "ADMIN_AUTH_SERVICE_UNAVAILABLE",
            "high",
            {
                clientId
            }
        );

        return json(res, 503, {
            ok: false,
            error: "authentication service unavailable"
        });
    }
}


    /* ========================================================
       7. AUTHENTICATE ALL OTHER API REQUESTS
       ======================================================== */

    if (!isTokenValid(token)) {

        return json(res, 401, {
            ok: false,
            error: "unauthorized or session expired"
        });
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
                error: "GitHub read failed",
                detail: await r.text()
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

        const content =
            typeof body.content === "string"
                ? body.content
                : JSON.stringify(body, null, 2);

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
                error: "GitHub read failed",
                detail: await rr.text()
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
                error: "GitHub commit failed",
                detail: await cr.text()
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
