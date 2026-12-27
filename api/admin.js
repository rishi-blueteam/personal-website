import { CatalogValidationError } from "../server/security/catalog-validator.js";
import { parseCatalog, serializeCatalog } from "../server/security/catalog-parser.js";
import { OWNER, REPO, BRANCH, BASE, TOKEN, SECRET, SESSION_SECRET, TOTP_SECRET, REDIS_URL, REDIS_TOKEN, TOKEN_TTL_SECONDS, ghHeaders, json, decodeBase32, readSession, getClientId, matchingStep, decideLogin, securityEvent, authRateLimited, createSession, sessionRemainingMs, redirectLogin, revokeSession, setSessionCookie, ADMIN_ORIGIN, validFile, jsonWithToken } from "../server/auth/core.js";
import { verifyAdminPassword, handleRecovery } from "../server/auth/recovery.js";
import { DASHBOARD_HTML } from "../server/dashboard/layout.js";
import { repositoryActivity } from "../server/services/activity.js";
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
    /* Password recovery: runs before the session check because the user is signed out. */
    if (req.method === "POST" && (body.action === "recover_start" || body.action === "recover_finish")) {
        return handleRecovery(req, res, body, key);
    }
    /* MFA login: no bearer token returned to browser JavaScript. */
    if (req.method === "POST" && Object.hasOwn(body, "secret")) {
        const clientId = getClientId(req);
        try {
            const passwordOK = await verifyAdminPassword(body.secret);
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

    if (req.method === "GET" && q.view === "activity") {
        try { return json(res,200,{ok:true,...await repositoryActivity()}); }
        catch { return json(res,502,{ok:false,error:"GitHub activity unavailable"}); }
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

        let catalog;
        try { catalog = parseCatalog(file, text); }
        catch { return json(res, 502, {ok:false,error:"Invalid remote catalog; editing disabled"}); }
        return jsonWithToken(res, 200, {
            ok: true,
            file,
            catalog,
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

        let content;
        try {
            if (Object.hasOwn(body, "content")) throw new Error("Raw content prohibited");
            content = serializeCatalog(file, body.catalog);
        } catch (error) {
            return json(res,400,{ok:false,error:error instanceof CatalogValidationError ? error.message : "Invalid catalog data"});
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
            try {
                parseCatalog(file, Buffer.from(d.content || "", "base64").toString("utf8"));
                if (typeof d.sha !== "string" || !d.sha) throw new Error("Missing SHA");
            } catch { return json(res,502,{ok:false,error:"Invalid remote catalog; save disabled"}); }
            sha = d.sha;

        } else {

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
