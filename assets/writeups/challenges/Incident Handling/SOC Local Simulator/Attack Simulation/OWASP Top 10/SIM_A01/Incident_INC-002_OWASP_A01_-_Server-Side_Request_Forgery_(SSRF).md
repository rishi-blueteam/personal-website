# **Incident Report INC-002**

## **Index**

- **1. OWASP A01 - Server-Side Request Forgery (SSRF) incident**
- **2. Timeline**
- **3. Detection and Analysis**
  - **3.1 Indicators of Compromise**
  - **3.2 Reason for Escalation**
  - **3.3 Reason for Verdict**
- **4. Remediation Phase**
  - **4.1 Containment**
  - **4.2 Eradication**
  - **4.3 Recovery**
- **5. Post-Incident Activity**

## **1. OWASP A01 - Server-Side Request Forgery (SSRF) incident**

- **Incident Classification:** High
- **Incident Handler:** Rishab Shorey
- **Verdict:** True positive
- **Time of attack:** 15/11/2026, 6:28:44 pm
- **Attack Type:** OWASP A01 - Server-Side Request Forgery (SSRF)
- **Infected device (who):** DMZ-PROXY-NGINX, CORP-SRV-APP01
- **Impact on the device:**
  - Theft of cloud credentials
  - Privellidge Escalation
  - Sensitive database and file access, admin authentication
- **Escalation Required:** Yes
- **Source IP:** 192.0.2.201, 10.70.1.10
- **Destination:** 203.0.113.5:443, 10.20.1.10:8080, 10.20.1.10:445

## **2. Timeline**

- **2026-11-15T12:58:44.397Z** | Medium | Internal address supplied in URL parameter | DMZ-PROXY-NGINX | src 192.0.2.201
  - Request to /api/v1/preview carried url=http://127.0.0.1/ from an external client.
- **2026-11-15T12:59:01.821Z** | High | DMZ proxy connecting to internal server on unusual ports | DMZ-PROXY-NGINX | src 10.70.1.10
  - DMZ-PROXY-NGINX opened connections to CORP-SRV-APP01 on ports 22, 445, 389 and 8080 within seconds.
- **2026-11-15T12:59:10.058Z** | Medium | Request for cloud metadata address | DMZ-PROXY-NGINX | src 192.0.2.201
  - url parameter pointed at 169.254.169.254. The request timed out (504).
- **2026-11-15T12:59:22.631Z** | High | Internal admin path requested from DMZ host | CORP-SRV-APP01 | src 10.70.1.10
  - CORP-SRV-APP01 served /internal/config (18 KB) to DMZ-PROXY-NGINX, which has never requested internal paths before.
- **2026-11-15T13:00:35.307Z** | High | Logon to internal server from DMZ proxy | CORP-SRV-APP01 | src 10.70.1.10:53715
  - svc_webapp logged on to CORP-SRV-APP01 over SMB from DMZ-PROXY-NGINX after one failed attempt, then ran a directory search.

## **3. Detection and Analysis**

### **3.1 Indicators of Compromise**

Our website/domain hosted in this example is: news.partner-site.example

- **Attacker IP Address:**  192.0.2.201

- **Attacker OS / User Agent:** python-requests/2.31.0

DMZ Server accepted internal address / local address query to 

- Attacker IP: 192.0.2.201
- User Agent: python-requests/2.31.0
- Vulnerable Public Facing Server Accepting IP based query for DMZ-Server: 203.0.113.5
- Vulnerable Internal Facing Server Accepting IP based query for DMZ-Server: 10.70.1.10
- Vulnerable Internal Server Accepting IP based query internal: 10.20.1.10




### **3.2 Reason for Escalation**

Attackers' queries a URL in a web request to the server which forwards the request the internal server, and the DMZ server is taking unauthorized request to config servers, and user details. It violates the CIA triad.

### **3.3 Reason for Verdict**

Attacker tried to access the robots.txt file...evidence clearly shown. 
His first clear move was : news.partner-site.example/robots.txt 

![alt text](image-1.png)

- Since it was successful event that took place from the server, that provided him the response, he later tried to initiate a a request stating: news.partner-site.example/api/v1/preview?url=http%3A%2F%2F127.0.0.1%2F.
![alt text](image-3.png)

- The DMZ server allowed that request to be passed to the internal server

Attacker tried accessing various ports for the same internal address that passed the query ahead.
![alt text](image-2.png)

- Connections were open within seconds for multiple ports:  22, 445, 389 and 8080

- URL parameter pointed at 169.254.169.254. The request timed out (504).

![alt text](image-4.png)

Attacker was able to access and get a lot of key information from the port 8080 via the URL original path as: 	
/api/v1/preview?url=dict%3A%2F%2F10.20.1.10%3A8080%2Finfo which are: 


- internal%2Fstatus
- internal%2Fconfig
- internal%2Fusers.json

The URL query further ahead goes to the internal server: 

![alt text](image-5.png)

The request made by the attacker will further be as a form of an attack where the as the DMZ server, which is making the request for the internal config, status, and users. The attacker might have accessed these crucial details about various users.

We have to look for authentication events made by the DMZ Server now: 

- Spotted one failed authentication event to the internal server for network protocol: SMB , Port Number: 51,381

![alt text](image-6.png)

- One successful event also found from DMZ Server: Protocol SMB, Port Number: 53,715

![alt text](image-7.png)
![alt text](image-8.png)

**Further event action:** ldap-search taken place.

![alt text](image-9.png)







## **4. Remediation Phase**

### **4.1 Containment**

- Block malicious traffic at the edge of the perimeter, i.e. DMZ. 
- Apply emergency firewall or security group rules on the affected server to block all outbound requests to private IP ranges and cloud metadata endpoints.
- Force a global session logout or expire active JSON Web Tokens (JWTs) if an attacker exploited broken access control to hijack user or admin accounts.

### **4.2 Eradication**

- Enforce proper allow-list and deny-list as to what request who has the right authorization to the resources. IAM management needs to be enforced properly. 
- Avoid validate the DNS to hostname
- Immediately revoke and regenerate cloud IAM roles, API keys, database passwords, and environment secrets.
- Segment the network properly as DMZ servers shouldn't be authorized in any way pass internal server data to out to public (Internet)
- Implement centralized, server-side authorization checks on every endpoint using a deny-by-default model, verifying both user role and resource ownership.


### **4.3 Recovery**

- Verify zero trust is enabled
- If an attacker used broken access control or internal API access to corrupt or delete records, restore affected databases from verified, pre-incident backups.
- Lift temporary feature blocks in stages while closely monitoring server performance and error logs.

## **5. Post-Incident Activity**

- Internal trust is dangerous. Traditional security often assumes that traffic originating from inside the corporate network or a web server is inherently safe.
- Internal microservices, admin panels, and databases must require strong authentication and authorization rather than trusting requests solely because they come from localhost or a private IP range.
- Blocking strings like 127.0.0.1 or localhost fails against alternative IP encodings (decimal, hex, octal, IPv6), open redirects, and DNS rebinding.
