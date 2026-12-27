# Broken Access Control

The app checks who you are but not what you’re allowed to touch. It stays #1 on the Top 10:2025, and SSRF, previously its own category, was merged into it because it is an access control failure on the server side.

**Server-Side Request Forgery (SSRF)** is a web security vulnerability that allows an attacker to trick a server-side application into making HTTP requests to an unintended location.

- The application fetches a remote resource—such as a webhook, profile picture from a URL, or PDF generator—without properly validating the user-supplied URL. Because the request comes from the trusted server itself, it can bypass firewalls and network controls.



## Working of SSRF (Extra Note)

- **User Input:** An application accepts a URL or IP address from the user to fetch data.
- **Server Execution:** The server uses that input to make an HTTP request on the user's behalf.
- **Exploitation:** Instead of providing a normal external link, an attacker enters an internal address like http://localhost/admin or a cloud metadata endpoint.
- **Bypassed Controls**: Internal systems trust the request because it originates from the application server rather than an external user.

## Working of Broken Access Control

1. **The user sends a request**. A legitimate user clicks a button or loads a page, sending a request to the server (for example, GET /api/orders/1001).
2. **The attacker alters the request:** The attacker intercepts or edits the request parameters, URL path, headers, or HTTP method (for example, changing 1001 to 1002, or changing GET to DELETE).
3. **The server skips validation:** The backend code checks that the user is logged in, then immediately fetches or modifies the requested resource without checking if the user actually owns it or has the required role.
4. **Unauthorized access succeeds:**. The server returns private data or executes a restricted command as if the user were authorized.

### Checklist for Broken Access Control

For BAC: these are key factors...a backend authorization flaw, a reachable target endpoint, and a predictable or discoverable target reference

1. Root Cause Analysis

- **Missing ownership checks:** The server verifies that a user is logged in, but never checks if that user actually owns the specific record they are requesting.
- **Missing role checks:** The server fails to verify if the user's account has the required admin or manager privileges before running a restricted action.
- **Trusting client-side data** The server relies on unverified data sent by the user's browser, such as a hidden form field saying isAdmin=true or an unsigned cookie.


2. Access to the Endpoint (Reachability)

- **Public or self-registered access**. Either the endpoint works for anonymous visitors, or the attacker can create a regular, low-privileged account on their own.
- **Known or guessable API routes**. The attacker can see the endpoint in their browser's network traffic, read it in public JavaScript files, or guess standard paths like /api/admin/users.

3. Target Identifier

- **Sequential or guessable IDs**. To access another user's data, the attacker needs a way to point to it, such as simple numbers (user_id=101, 102, 103) or predictable usernames.
- **Leaked random IDs**. If the system uses complex, random strings (like UUIDs), the attacker can only exploit the flaw if those IDs are exposed somewhere else, such as in a public profile URL, a shared link, or an API list response.


> The mapped weaknesses include: 
- CWE-284 (Improper Access Control)
- CWE-285 (Improper Authorization)
- CWE-425 (Forced Browsing)
- CWE-862 (Missing Authorization)
- CWE-863 (Incorrect Authorization)
- CWE-918 (SSRF)


> NOTE: All server side attacks, will be taking place on both public facing server and Internal server


## Broken Access Control Sub-Types

### Sub-type A: IDOR / BOLA (object ID tampering)

**CAPEC / CWE: CWE-639** (Authorization Bypass Through User-Controlled Key). 
The related variant is **CWE-566 (User-Controlled SQL Primary Key).** Vulnerability records for CWE-639 commonly cite CAPEC-180 (Exploiting Incorrectly Configured Access Control Security Levels).

![alt text](image.png)


**Concequences:**

- **Bypass Protection Mechanism** : Access control checks for specific user data or functionality can be bypassed.
- **Gain Privileges or Assume Identity:** Horizontal escalation of privilege is possible (one user can view/modify information of another user).
**- Vertical escalation of privilege** is possible if the user-controlled key is actually a flag that indicates administrator status, allowing the attacker to gain administrative access.


**Defense:**

- For each and every data access, ensure that the user has sufficient privilege to access the record that is being requested.
- Make sure that the key that is used in the lookup of a specific user's record is not controllable externally by the user or that any tampering can be detected.
- Use encryption in order to make it more difficult to guess other legitimate values of the key or associate a digital signature with the key so that the server can verify that there has been no tampering.

**Cyber Kill Chain**

1. Reconnaissance: log in as a normal user and observe the ID format in URLs and API calls.
2. Weaponization: write a loop or use a proxy tool to iterate IDs.
3. Delivery / Exploitation: request IDs belonging to other users.
4. Installation / C2: none.
5. Actions on Objectives: read, edit or delete other users’ records.





**Ideal Indicators Spotted: Post Login Sessions**

### Sub-type B : Forced Browsing

In a forced browsing attack (also called forceful browsing), an attacker visits URLs containing sensitive information by simply guessing the URL or following a commonly known URL pattern. This attack is made possible by the insecure design of a web application or API. 

**CWE Link:** https://cwe.mitre.org/data/definitions/425.html

**Forced browsing**: Sensitive resources (admin panels, configuration files, backup archives) that are accessible by direct URL without any authentication or authorization gate.

**Working**

- **Security by obscurity fails**: Developers sometimes assume that if there is no visible link or button pointing to a page, no one will ever find it.
- **Direct URL requests**: An attacker manually types guessed paths (like /admin, /dashboard, or /backup.zip) into the browser address bar or uses automated tools to test thousands of common folder and file names.
- **Missing server checks**: Because the web server fails to verify the user's role or session permissions before serving the page, it loads the restricted resource directly.

**Mitigation**

- **Enforce server-side authorization:** Require strict authentication and role verification on every restricted route, never relying on hidden links for security.
- **Remove unused files from production:** Delete backup archives, test scripts, and temporary exports from live web servers.
- **Restrict direct file access:** Store sensitive documents and user uploads outside the public web root, serving them only through an authenticated backend script.


**Cyber Kill Chain:**

1. **Reconnaissance:** spider the public links, then try well-known or guessable locations for admin, debug or internal functions. 
2. **Weaponization:** a wordlist of sensitive paths.
3. **Delivery / Exploitation:** a burst of GET requests, mostly 404 or 403, a few 200.
4. **Installation / C2**: none.
5. **Actions on Objectives:** view unprotected sensitive data or run privileged functions.

**Mitigation:**

- **Prevent:** authenticate and authorize requests to every resource, and don’t hard-code predictable page names. 
- **Detect:** alert on high 404/403 ratios per source, and on 200 for admin paths without a session.
- **Respond:** block the source, then review what the successful 200 pages exposed.

**Detailed Infrastructure Prevention Methods**

- **Enforce deny-by-default rules**: Configure your web framework so every route requires authentication and a specific role check unless explicitly marked as public.

- **Centralize authorization checks**: Use middleware or security filters to verify user permissions automatically before any page or API endpoint runs

- **Use unpredictable identifiers**: Replace sequential file names like report_101.pdf with long, cryptographically random UUIDs so files cannot be easily guessed.

- Host admin panels on an internal network, behind a VPN, or restrict them by IP address rather than exposing /admin to the public internet.

- Set server rules to immediately deny HTTP access to backup files, configuration files, and version control folders.

- **Keep robots.txt free of secrets**: Never list sensitive or hidden administrative paths inside robots.txt, because attackers read that file specifically to find restricted URLs.

- **Clean up production environments**: Remove test pages, debug endpoints, sample scripts, and old database backups before deploying code to a live server.

### Sub-Type C : Server-Side Request Forgery (SSRF)


The adversary submits crafted input that forces the server to make a request to itself, to services on its internal network, or to external parties, and the request carries the server’s privilege level, bypassing its authentication controls.

**Server-Side Request Forgery (SSRF)** is a web security flaw where an attacker tricks a server into sending HTTP requests to an unintended destination. Because the request originates from the trusted server itself, it bypasses firewalls and reaches internal networks, local services, or cloud metadata endpoints that are blocked from the public internet.

![alt text](image-1.png)


Also known as : Cross Site Port Attack

**Common Concequences**

- Affects the Confidentiality, Integrity, and Access Control

> By providing URLs to unexpected hosts or ports, attackers can make it appear that the server is sending the request, possibly bypassing access controls such as firewalls that prevent the attackers from accessing the URLs directly. 
> The server can be used as a proxy to conduct port scanning of hosts in internal networks, use other URLs such as that can access documents on the system (using file://), or use other protocols such as **gopher:// or tftp://**, which may provide greater control over the contents of requests.


**Working**

1. Unvalidated Input: The application accepts a user-supplied URL parameter (e.g., POST /fetch-avatar with url=https://example.com).
2. Target Swap: The attacker replaces the public URL with an internal address, such as http://127.0.0 or a cloud metadata IP (http://169.254.169)
3. Trust Abuse: The backend server makes the request from inside the private network. Internal services accept the connection because they trust traffic coming from the application server.
4. Response Handling: Either the server displays the fetched internal data directly to the attacker (In-Band SSRF) or executes the action silently without showing the response (Blind SSRF)


**Cyber Kill Chain**


1. **Reconnaissance:** The attacker inspects web traffic, JavaScript files, and API endpoints to find parameters that fetch remote URLs (such as url=, webhook=, or redirect=).

2. **Weaponization:** The attacker crafts a malicious payload targeting internal IP ranges (10.0.0.0/8, 192.168.0.0/16), localhost (127.0.0.1), or cloud metadata services. If filters exist, they obfuscate the IP using decimal/hex encoding or open redirects.

3. **Delivery:** The attacker sends the crafted HTTP request to the vulnerable web application endpoint.

4. **Exploitation:** The vulnerable server processes the input and executes the outbound request against the internal target.

5. **Installation / Lateral Movement:** Using internal port scanning (XSPA), the attacker maps hidden internal services. They may chain SSRF with unauthenticated internal tools (like Redis or internal APIs) to achieve Remote Code Execution (RCE).

6. **Command And Control:**  The attacker exfiltrates sensitive data, dumps internal databases, or steals cloud IAM credentials to take over the broader cloud infrastructure.

**Detection Methods**

**Dynamic Application Security Testing (DAST):** Automated scanners and proxies like PortSwigger Burp Suite inject out-of-band callback URLs (like Burp Collaborator or ProjectDiscovery Interactsh) into every parameter to detect blind DNS or HTTP pings from the server


**Static Application Security Testing (SAST):** Code analyzers scan source code for dangerous sinks where user input flows directly into HTTP client libraries (like requests.get(), curl_exec(), or fetch()) without validation

**Evidences Noticed:**

- A public client’s request whose URL parameter contains an internal IP or localhost.
Immediately after, an outbound connection from DMZ-PROXY-NGINX to an internal host, such as 10.20.1.10.
- A response size that doesn’t match a normal page.
Internal ports (80, 8080, 445) contacted from the DMZ that normally never are.

**Mitigations:**

- If there is a known list of applications, IP, hostname, and/or domains to which the product is allowed to communicate, then use allowlists to ensure that outgoing requests are restricted to these known entities. The allowlists could be in the application code or possibly enforced by firewalls or network segmentation.

- If the product is expected to be able to connect to arbitrary IP addresses or domains, consider using a denylist that includes private network addresses, internal domain names, etc. The denylist could be in the application code or possibly enforced by firewalls or network segmentation


