# The-Courrier-Who-Said-Yes


## The Case File Scenario

22:31 UTC on Monday 14 December 2026. Courier Calum Whitlow calls the service desk: his phone buzzed with sign-in prompts again and again, and he approved one.

Earlier that evening a missed-delivery text sent him to a redelivery page with Northline in its address, and he typed his work password. This is smishing; the address is a lookalike.

Not long after that, the push prompts (Notifications which appear on the app for authentication if the user is legitimate or not) started for number checking (Where a number appears on the sceen of the monitor and the user has to type the same number on the app), one after another. Entra ID (Identity Service that checks every sign in to Microsoft 365) writes a record of every sign-in attempt, with its time, address and result.

> The matter of fact is: The text message itself leaves no record in the company's systems. What you can read is the sign-in service. Every attempt, every prompt and every answer is written there with its time, its address and its result. That is where an account takeover is proved.

-----

### Identifying the Source Enabling the Prompt

After the password, Entra asks for a second check: a push to the Authenticator app on the owner's phone. Each attempt that reaches it gets resultType 50074 and MFA required in Azure AD.

Calum signs in only from his managed iPhone: over the mobile carrier by day, and from home in the evening. Each row names the device in deviceDetail and the address in ipAddress. Northline has no Entra ID Protection licence, so the risk fields read none.

![alt text](image.png)

![alt text](image-1.png)


We are able to see that about: 37 of 57 logs shows failed sign in.

This answers our first question, what is the source IP address that kept sending the push prompts: 198.51.100[.]183 (Defanged Format)

-----

Now: It is time to find out the what the push actually resulted in, which can be either: **approved, declined, or ignored** until it expires after about a minute. Typing the wrong number in the app also fails it.


> Each failure gets a result code and a reason in status.additionalDetails. The row that ends a prompt shares its correlationId with the 50074 row that started it. Each attempt shows a new number, so a number sent by text is no longer valid after the next attempt.

![alt text](image-2.png)

Note: As I am able to see that thirty-seven refused prompts in under half an hour, all for one account, is the pattern of a push flood: the attacker sends prompts until the person approves one. People do decline a prompt by mistake now and then, so the number and the speed are what matter.

![alt text](image-3.png)

**Question:** So which Entra wrote each time Calum declined a push, let it time out or typed the wrong number is: 

**Answer:** 500121

-----


At 22:06 a push was approved and the attacker's sign-in succeeded with resultType 0. Calum's iPhone row to the Microsoft Authenticator App seconds before is the app opening the prompt; the approval is written on the attacker's sign-in.

![alt text](image-4.png)

From that moment the session belongs to the attacker, and it reuses the approval for every app it opens. Following the same ipAddress forward to see where it went first.

![alt text](image-5.png)

**Question:** Which is the first app the attacker's session opened after its approved OfficeHome sign-in. Give its name as Entra writes it in appDisplayName, spaces included.


**Answer:** One Outlook Web
----


After the approval the session opened My Sign-Ins, the page where a user manages sign-in methods. Resetting the password is not enough if the attacker added a way to pass the second check alone. Changes to security info are written in the directory audit log. Its entries name a phone by model, not by the device name in deviceDetail.


![alt text](image-6.png)


This log seems suspicious as there is an addition of authentication device: 

![alt text](image-7.png)

The device over here are: iPhone (Belongs to the user), SM-A156B (Belongs to the attacker)

## Conclusions and Learning

Interesting Investigation came to an end as we are able to see that how the attacker ensured to give multiple push prompts, which a small mistake gave access to the user's account via authentication, which was accepted, and now the user.