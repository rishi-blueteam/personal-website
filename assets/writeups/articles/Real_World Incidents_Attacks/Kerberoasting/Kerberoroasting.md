# Kerberoasting Simulation

## Understanding the Active Directory & Pass the Hash Attack

**Kerberose THE NAP: Network Authentication Protocol**

![alt text](image-1.png)

Protocol which is used to verify users to system, by rules and procedures and to provide access.  

**What is an Active Directory?**

Imagine an organization with:
- 500 employees.
- Windows laptops and desktops.
- File servers.
- Application servers.
- Domain controllers.
- Shared network resources.

The organization needs a centralized way to manage users, computers, permissions and authentication.

That's where Active Directory Domain Services (AD DS) comes in. Active Directory is Microsoft's directory service that centrally manages identities and resources within a Windows domain.

Kerberos Works primarly based on: 

- Client (User / System)
- KDC (Kerbose Distributed System)
- Service / Application Server

**What is KDC?**

![alt text](image-2.png)

The KDC is the *central authority* that handles Kerberos authentication within an Active Directory domain. The KDC is not a separate physical server in a typical Windows AD environment. **It is a service running on Domain Controllers.**

- The KDC uses the Active Directory database to retrieve account information and verify identities.
- Every writable Domain Controller in the domain can provide KDC functionality.

### Kerberose Authentication System

![alt text](image-3.png)

**The process:**
1. Alice enters her domain username and password.
2. Her computer sends an Authentication Service Request (AS-REQ) to the KDC.
3. The KDC checks the user's account information and verifies the required authentication proof.
4. If successful, the KDC responds with an Authentication Service Response (AS-REP).
5. The response contains a Ticket Granting Ticket (TGT) and associated session-key information.


**Note:** the client must prove knowledge of its credentials before the KDC issues the TGT

### Ticketing Granting Server

![alt text](image-4.png)


Now Alice has successfully logged into her laptop. She wants to access the Finance shared folder on the file server. Does she need to enter her password again?
No. This is where the TGS comes into play.

The TGS allows Alice to use her existing TGT to request a service-specific ticket.

1. Alice's laptop sends a Ticket Granting Service Request (TGS-REQ) to the KDC.
2. It presents her previously issued TGT and requests a ticket for the file server.
3. The TGS validates the TGT and the request.
4. The KDC responds with a Ticket Granting Service Response (TGS-REP).
5. The response contains a Service Ticket for the requested service.


Alice can now present that ticket to the file server. The file server validates the ticket and establishes the authenticated connection.

![alt text](image-5.png)

### Types of Ticket

Kerberos uses two major types of tickets.:

1. TGT: The Ticket Granting Ticket proves to the KDC that the client has already authenticated. It is used to request additional tickets without entering the user's password again.
2. TGS: A Service Ticket is issued for a particular service, such as:
- SQL Server
- File Server
- IIS Web Server
It is presented directly to the target service for authentication.

### What Makes it Secure?

A Kerberos ticket is cryptographically protected. 

- The TGT is encrypted using the secret key associated with the krbtgt account.
- The service ticket is encrypted using the long-term key associated with the service account.

### What is Principle and Principle Number

**Principle:** 

A Kerberos Principal is an identity that can participate in Kerberos authentication. It isn't limited to human users.

Examples:
- User principal: alice@CORP.LOCAL
- Computer principal: WORKSTATION01$@CORP.LOCAL
- Service principal: MSSQLSvc/sql01.corp.local:1433

**Remember:** Principal = WHO is participating in Kerberos authentication.


**SPN: Service Principle Number**

An SPN uniquely identifies a particular instance of a service within an Active Directory environment. 

Imagine the organization has an SQL Server running on:
sql01.corp.local

Its SPN could be:
MSSQLSvc/sql01.corp.local:1433


## Working of Principle and SPN

![alt text](image-8.png)


### Why is this important?

When Alice requests access to the SQL Server, the KDC needs to know which account's secret key should be used to encrypt the service ticket.

**The SPN provides that service-to-account association.**

**Relam:** 

A Realm is an administrative authentication domain in Kerberos.

In a Windows Active Directory environment, the domain is closely associated with the Kerberos realm.

For example:
- CORP.LOCAL
- FINANCE.LOCAL
- EUROPE.CORP.LOCAL

![alt text](image-6.png)

### Security Benifit

![alt text](image-7.png)


## Attacks of Kerberos

Some attacks abuse the way Kerberos tickets are issued, while others steal or forge tickets or abuse Windows credential material.

1. Kerberosating (Credential Access | MITRE T1558.003)
2. Golten Ticket Attack
3. Silver Ticket Attack

### Kerboroasting Attack Types:

- Sub-type A: Classic bulk roasting (SPN enumeration + RC4 tickets)
- Sub-type B: Targeted Kerberoasting (SPN planting)
- Sub-type C: Kerberoasting without pre-authentication

## Sub-Type A: Classic Bulk Roasting 

Before we go into this lets note the common Kerberos Authentication Events

- **Event ID 4768:** A Kerberos authentication ticket (TGT) was requested. Logged on domain controllers for both successful and failed TGT requests.

- **Event ID 4769:** A Kerberos service ticket (TGS) was requested. Logged on domain controllers whenever a service ticket is requested to access a resource.

- **Event ID 4771:** Kerberos pre-authentication failed. Logged on domain controllers when a Kerberos pre-authentication check fails (such as an invalid password)

- **Event ID 4776:** Computer attempted to validate the credentials for an account (NTLM authentication or NTLM fallback.



| **Framework** | **Identifier** | **Formal Name / Classification**                            | **Role in the Attack**                                           |
|:-------------:|:--------------:|-------------------------------------------------------------|------------------------------------------------------------------|
| CAPEC ( Common Attack Pattern in Enumeration and Classification)     | CAPEC-509      | Kerberoasting                                               | The specific attack pattern and execution methodology.           |
| CWE    (Common Weakeness Enumeration)       | CWE-521        | Weak Password Requirements                                  | The root cause vulnerability that makes the attack viable.       |
| CWE           | CWE-916        | Use of Password Hash With Insufficient Computational Effort | The cryptographic flaw allowing efficient offline brute-forcing. |
| ATT&CK        | T1558.003      | Steal or Forge Kerberos Tickets: Kerberoasting              | The adversary tactic and technique used for credential access.   |


```text
[ATT&CK T1558.003]                       [CWE-521]                          [CWE-916]
 Authenticated User  ==Request TGS==>  Service Account  ==Extract Hash==>  Offline Brute-Force
  (CAPEC-509 Pattern)                 with Weak Password                 Symmetric Cipher 
```

### Attack Pattern (CAPEC-509 & ATT&CK T1558.003)

- Adversary **logs in as a low privelieged user**, and then later systematically query Active Directory for accounts with a populated ServicePrincipalName (SPN)

- The attacker then **requests a Kerberos Ticket** Granting Service (TGS) ticket for those **specific SPNs.**

- **Key Distribution Center (KDC)** encrypts a portion of this ticket using a key derived from the target service account's password, the **attacker can pull the encrypted ticket out** of memory and exfiltrate it.


### Structural Weakness (CWE-521)

- This is only more of a success and weakness due to the fact that an admin or user has a weak password and then later the service cracking works offline, and can be sent. 

### Detection Techniques

![alt text](image-9.png)

- Detects Kerberoasting attempts by monitoring for anomalous **Kerberos TGS requests (Event ID 4769)** with RC4 encryption (etype 0x17), accounts requesting an unusual number of service tickets in a short period, or service accounts targeted outside normal usage baselines. 

- Also correlates suspicious process activity (e.g., Mimikatz invoking LSASS access) with Kerberos ticket anomalies.


### Mitigation Techniques

- Enable **AES Kerberos encryption** (or another stronger encryption algorithm), rather than RC4, where possible
- Ensure strong password length (ideally 25+ characters) and complexity for service accounts and that these passwords periodically expire
- Limit service accounts to minimal required privileges, including membership in privileged groups such as Domain Administrators.

## Other Sub Techniques (Could be Used)



