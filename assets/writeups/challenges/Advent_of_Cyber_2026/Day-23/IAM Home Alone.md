# IAM Home Alone

![alt text](image-5.png)

"We finally know where he's hiding," Echo says, looking at the screen. "The Power Plant. That's his base of operations."

"Great, let's go!" McSkidy adds.

"Not so fast," says Echo, frowning at the screen. "The systems are in lockdown, and the controls are in a cloud account. It looks like Techo locked us out."

"Of course he did. But..." says McSkidy, tapping her chin. "...I think I have an old temp account somewhere. Maybe that could help."

## Learning Objectives

- Enumerate IAM users, policies, and roles from the AWS Console
- Understand what IAM role assumption ("Switch Role") does and perform it
- Read objects out of an S3 bucket
- Use the Lambda console Test feature to run a function

### Enumeration

"I am logged in!" McSkidy says. "Most likely, Techo ignored it as a service account. Now what?"

"Now we go on the offense," says Echo, smiling. "Before you touch anything, look around. Let's see what we can do and what we can leverage."

![alt text](image.png)


**Question:** How many IAM users are there in total in this account?

**Answer:** 6

![alt text](image-1.png)


### Finding a Way

"The policy states that I can assume some role. What actually is a role in this case?" McSkidy wonders.

"Different kind of identity," Echo says. "You do not log in directly, you become it, temporarily, if something already trusts you to."


> Theory: A role is an identity with its own permissions, but no password or login of its own. Instead, its trust policy lists exactly who is allowed to "become" it: a user, another role, or an AWS service. That's the key difference from a user: a role always has to be handed to you by something that trusts you.




**Question:** What is the name of the first role you found?

**Answer:** PowerPlantAuditRole

![alt text](image-2.png)

-----


### Escalation

"Alright," says Echo. "Time to actually become it. Or better said, time to switch roles."

> **Theory:** Switch Role (the console version of sts:AssumeRole) temporarily swaps your active permissions for a role's, without logging out. Everything you do next happens as the role instead, until you switch back or the session expires.

We escalted our privileges, and now it is time to get the password

![alt text](image-3.png)

**Question:** What is the access code you found inside the vault?

**Answer:** TechoWasHere99


**Question:** What is the name of the second role, the one found in the vault file?

**Answer:** PowerPlantOpsRole

-----

### Unlock




**Question:** What is the flag returned once the Power Plant is unlocked?

**Answer:** THM{th3_f1n4l_sh0wd0wn}

----

### Epilogue

"We have regained full access to the Power Plant," Echo says, already heading for the door. "Quickly, he might still be inside."

![alt text](image-4.png)

McSkidy and Echo rush to the Power Plant, and enter...




