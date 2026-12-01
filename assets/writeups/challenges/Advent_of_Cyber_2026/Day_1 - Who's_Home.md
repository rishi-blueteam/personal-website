
![alt text](AOC_2026_Begins.gif)

# Day-1 : Who's Home


Advent of Cybersecurity is a bang, after last year, this time I am more excited to complete this years challenge let's go!!!

## Setting the scene 

McSkidy stops and takes a deep breath. She has managed to regain access to her SOC (Security Operations Centre), but it seems her worries were true... she's HOME ALONE!

With everyone gone, she would expect the cyberspace across Wareville to be silent, but that's not quite the case. From her SOC she has detected signs that she's not quite alone here. This could mean either one of her townspeople also did not fall for the suspicious holiday offer, or... we have an unwanted guest in Wareville.

## Learning Objectives 

- Understand what an operating system does and why it keeps track of user accounts.
- Tell the difference between standard user and administrator accounts, and explain how groups and built-in accounts fit in.
- Use Local Users and Groups and Event Viewer to review accounts, account creations and logins.
- Spot a suspicious account and disable it.

**Question 1: What tells hardware what to do?**

**Answer:** Operating Systems

## Learning about Windows Fundamentals

### Keys to the Workshop

Coming to the basics again is a good revision!

**User Accounts** 

A user account is your ID badge for a computer. It's made up of a username (who you are) and a password (proof that it's really you). Each account also gets its own files, settings and desktop, so one person's stuff stays separate from everyone else's.

**Not All accounts are equal**

- **Standard users** get an account which can use apps and manage their own files, but can't change how the machine is set up.
- **Administrators** get the master key. They can install software, change settings, and create, change or disable other accounts.

What decides which account you get? Groups. Windows puts accounts into groups: standard users go in the Users group, and admins go in the Administrators group. Give someone the master key who shouldn't have it, and they can do almost anything to the machine.

**Question:** Which group gives an account full control of a Windows machine?

**Answer** Administrators

**Question:** Which tool shows a record of events on a Windows machine?

**Answer** Event Viewer

**Question** What Event ID shows a successful login?

**Answer** 4624

## Challenge - The Un-Invited Guest

### Task Mentioned

Your job is to find the account that shouldn't be there

For each of them I will ensure to follow the exact steps and get the desired result: 

Steps to be followed: 

- **Step 1: Who Has Access?** Double-click Local Users and Groups on the desktop. The Users folder lists every account on the machine.

![alt text](image.png)

- **Step 2: Who Are the Admins?** : Click the Groups folder, then double-click Administrators to see its members. These accounts hold the master key.

![alt text](image-1.png)

Step 3: Who's New?
Double-click Event Viewer on the desktop. The Security log opens by default. Click Filter Current Log..., type 4720 in the Event ID box and click OK. You'll now only see accounts being created. Click each event to see who created which account in the details pane underneath, and note down each new account name.

![alt text](image-2.png)

Step 4: Who Was Active Last Night?
Click Filter Current Log... again, change the Event ID to 4624 and click OK. Wareville emptied at 18:00 on 30 Nov, so any login between then and McSkidy's own login at 08:00 on 1 Dec happened last night. Click each one and note down the account name.

Note: the lab shows dates as day/month, so 01/12/2026 is 1 December 2026, not 12 January.




Step 5: Check the Alibis
Every account you noted in Steps 3 and 4 is a suspect. Open the Notice Board and Mail from the desktop, and look for a good reason for each suspect to be there. If a suspect has a good reason, they're innocent. The one with no explanation at all is our unwanted guest.

![alt text](image-3.png)

This is getting interesting we got a suspect finally. 

Step 6: Lock Them Out
Back in Local Users and Groups, double-click the suspicious account. On the General tab, tick Account is disabled and click Apply. If you pick the wrong account, don't worry: you'll get a warning and it will be switched back on. Pick the right one and you'll get the flag!


![alt text](image-5.png)


Voilaa!!

**Question:** Who is the Employee of the Month?

**Answer:** Vihari

![alt text](image-4.png)


**Question:** Who is the new intern?

**Answer:** Buzz

**Question:** What is the flag you receive after disabling the imposter's account?

**Answer:** THM{b3tt1_d4ngs_l0ck3d_0ut}

----

A little of extra digging and see this, this is maybe the actual reason as to why the admin account was compromised. More to come for Day 2!!!!


![alt text](image-6.png)