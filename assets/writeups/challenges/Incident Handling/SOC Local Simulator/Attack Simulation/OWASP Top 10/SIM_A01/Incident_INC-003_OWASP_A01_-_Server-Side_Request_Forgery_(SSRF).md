# **Incident Report INC-003**

## **Index**

- **1. OWASP A01 - Server-Side Request Forgery (SSRF) incident**
- **2. Timeline**
- **3. Detection and Analysis**
  - **3.1 Indicators of Compromise**
  - **3.2 Reason for Verdict**
- **4. Remediation Phase**
  - **4.1 Recovery**
- **5. Post-Incident Activity**

## **1. OWASP A01 - Server-Side Request Forgery (SSRF) incident**

- **Incident Classification:** Low
- **Incident Handler:** Rishab Shorey
- **Verdict:** False positive
- **Time of attack:** 15/11/2026, 6:28:03 pm
- **Attack Type:** OWASP A01 - Server-Side Request Forgery (SSRF)
- **Infected device (who):** DMZ-PROXY-NGINX
- **Impact on the device:** N/A
- **Escalation Required:** No
- **Source IP:** 198.51.100.140
- **Destination:** 203.0.113.5:443

## **2. Timeline**

- **2026-11-15T12:58:03.839Z** | Low | Rare external destination fetched by preview feature | DMZ-PROXY-NGINX | src 198.51.100.140
  - Preview endpoint requested a page on news.partner-site.example, a domain not seen before.

## **3. Detection and Analysis**

### **3.1 Indicators of Compromise**

N/A

### **3.2 Reason for Verdict**

User tried to browse the web application to access their data itself, and no suspicious activity was observed, from the source IP address.

## **4. Remediation Phase**

### **4.1 Recovery**

N/A

## **5. Post-Incident Activity**


