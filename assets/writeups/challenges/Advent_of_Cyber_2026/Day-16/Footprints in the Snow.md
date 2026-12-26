# Footprints in the Snow

![alt text](image-7.png)


The town of Wareville is under attack again. The GET Bandits have found a forgotten server connected to the town's network, and they are trying to break into it. McSkidy's SOC team detected hundreds of failed login attempts coming from an unknown machine, but before they could block the attacker, the system was compromised.

Inside the server is valuable information about the attackers' next move. The only way to uncover whether the threat actor successfully logged into the environment is to investigate the login attempts, understand how attackers break into systems, and recover the credentials they used.

Your mission is to help McSkidy investigate the compromised server, understand how brute-force attacks work, and learn how defenders detect and prevent them.


# Learning Objectives

- Understand what SSH is and how remote authentication works
- Learn how attackers perform password brute-force attacks against SSH services
- Recognise brute-force activity inside authentication logs
- Understand how to defend SSH servers against password attacks



### Starting from Basics

Before investigating the attack, we first need to understand the service the attackers targeted. The server McSkidy discovered was not accessed directly. Instead, the GET Bandits attempted to connect remotely using SSH.

SSH is a protocol that allows users to securely connect to another computer over a network. System administrators use SSH every day to manage servers, update software, transfer files, and troubleshoot machines without physically being in front of them.

When someone connects through SSH, the server asks for proof of identity. This process is called authentication. The user provides credentials, usually a username and password, and the SSH server checks whether they are correct. If the credentials match, access is granted. If they do not, the login attempt is rejected.


**How SSH Works?**

![alt text](image.png)

**Question:** What UID number do you see after running the id command on the compromised host?

**Answer:** 1002

![alt text](image-1.png)


### Threat Actor's Side

McSkidy now understands what the GET Bandits targeted, but one question remains: how did they get past the login screen? The attackers did not exploit a flaw in the server itself. Instead, they relied on a much simpler idea: keep trying passwords until one works.

This technique is called a **brute-force attack**. It is a method where an attacker attempts many possible passwords or keys until they discover the correct one. The attacker does not need to know the password beforehand; they simply rely on repeated guesses and automation to increase their chances of success.


**How SSH Attack Works?**

- **The target server**: The IP address or hostname running the SSH service
- **The username:** The account they want to access
- **A list of possible passwords:** A collection of common or stolen passwords to test


One of the most common tools used for password brute-force testing is hydra. Hydra is a fast login cracker that supports many network services, including SSH, FTP, HTTP, and more.

Security professionals also use tools like Hydra during authorised penetration tests to identify weak passwords before attackers find them.

**Question:** Which tool do attackers regularly use for brute-force attacks?

**Answer:** Hydra

### Ready to Detect

The GET Bandits may have tried to hide their activity, but every action they performed left traces behind. When someone attempts to connect to a Linux server through SSH, the system records important details about the login attempt.

These records are called authentication logs. They contain information about successful logins, failed password attempts, invalid usernames, and other events related to user authentication.

For defenders, these logs are like a security camera. They do not stop an attacker, but they provide evidence of what happened and can reveal suspicious behaviour.


**Spotting Brute Force Attack** 

A single failed login is not unusual. Users forget passwords, mistype usernames, or accidentally enter incorrect credentials. The warning sign is when hundreds of failed attempts appear close together.

- The same IP address making many login attempts
- Repeated attempts against the same username
- Attempts against many different usernames
- A successful login after many failures

![alt text](image-2.png)




**Question:** Was the server actually under a brute-force attack? (Answer Format: Yea/Nay)

**Answer:** Yea


**Question:** What source IP address was used for the Brute Force Attack (Answer Format: Yea/Nay)

**Answer:** 192.168.130.54

![alt text](image-3.png)


**Question:** Which users were targeted by the brute-force attack? List them in alphabetical order.

**Answer:** it-admin, it-backup, it-support

```
analyst@cort-srv:~$ grep -oP "Failed password for (invalid user )?\K\S+" /var/log/auth.log.1 | sort -u

it-admin
it-backup
it-support

```

![alt text](image-4.png)


**Question:**  When was the active user's password first cracked during the brute-force attack? (Answer Format: YYYY-MM-DD HH:MM:SS)

**Answer:** 2026-07-28 10:27:29

![alt text](image-5.png)




