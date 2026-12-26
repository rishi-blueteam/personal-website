# Top of the Stairs

![alt text](image-5.png)

The SOC hall goes quiet for exactly one second. Echo has just dropped the truth McSkidy waited all December to hear: the phishing wave, the break-ins, the GET Bandits picking Wareville apart endpoint by endpoint, all of it was a single authorized penetration test, signed off one sleepless night by a TBFC employee who then took the holiday and forgot the whole thing. Every intrusion had been authorized.

Then a monitor behind them flares red. TECHO: ROGUE. Echo's own partner, seeing just how wide open Wareville truly was, has swapped the white hat for a black one. This time the attack is real, and it is already underway.

A second name lights up on the same monitor: techo-relay. It is the same grid relay box the GET Bandits held during the town-wide blackout weeks ago, the one McSkidy fought so hard to take back. Echo never got around to decommissioning it, and Techo has quietly reclaimed root on it while everyone thought that case was closed. He has not pulled the trigger yet. Wareville survived one blackout already; nobody wants to find out what a second one, aimed on purpose this time, looks like.


-----


This is the final stand, and you are playing McSkidy with Echo at your side. She has fought the GET Bandits for three weeks now, sometimes defending, sometimes striking back. Now the two of you go on the offensive together, because the fastest way to keep Techo from finishing what he is threatening on techo-relay, and corner him for good, is to break into the infrastructure he is running from.

Echo has already done the hard part of getting you a way in. On techo-relay, we hold a foothold: a working login for a low-privilege account, bandit-hunter with the password CatchMeIfYouCan. That sounds like a win, and it is a start. But a login to an ordinary account is not the same as control of the machine. The grid override Techo is holding as leverage, and the files that will tell us where he went next, sit behind admin-only permissions we do not have yet.

## Learning Objectives

- What privilege escalation is, and why a low-privilege foothold isn't the same as controlling a machine
- How trusted, privileged Linux components can become the route to root
- How to enumerate a machine to find and confirm a weakness before exploiting it
- How to escalate from an ordinary user to root, verify it, and understand the defense

-------


### From Foothold to Root

What if the program you trust to safely become an administrator was itself the way in? And what if a flaw exactly like that sat hidden in the default install of every major Linux distribution for over a decade before anyone noticed?

That is not a hypothetical. In 2022, researchers disclosed PwnKit (CVE-2021-4034), a bug in pkexec, part of the polkit toolkit, which ships by default on every major Linux distribution and quietly runs with full administrator power. Any ordinary user could turn it into complete control of the machine, and the flaw had been sitting there, in those default installs, since 2009. The danger was already on the box. Nobody had to break in. They just had to know it was there.

Most root compromises are not movie wizardry. They are somebody's forgotten shortcut. To see how one such shortcut works, consider a normal, necessary Linux feature: the SUID bit.

- Normally, a program runs with the privileges of the person who launched it. The SUID (set user ID) bit changes that. When it is set on a program, the program runs with the privileges of the file's owner instead. You can spot it in a file listing:


![alt text](image.png)


**Question:** What is the name of the all-powerful Linux account, the one with user ID 0 that can read, write, or run anything on the machine?

**Answer:** root


**Question:** The Baron Samedit flaw abused the very command people trust to safely run things as an administrator. What is that command?

**Answer:** Sudo

**Question:** When the SUID bit is set on a program, it runs with the privileges of the file's ___, not the person who launched it. Fill in the blank with one word.

**Answer:** Owner

**Question:** Moving straight up from an ordinary account to the admin account, rather than sideways into another account at the same permission level, is called ___ privilege escalation. Fill in the blank with one word.

**Answer:** Vertical

----


### Finding the Weakness

Techo's relay box runs sudo, the same trusted tool Baron Samedit abused back in Task 2. That alone is unremarkable; almost every Linux distribution ships sudo. The problem is the specific build. This box ships a version carrying a flaw disclosed in 2025. It is scored a critical 9.3 out of 10 by the CVE assigner, though NVD's own analysts rate it 7.8 (High) because they judge that an attacker needs a local account first, which is exactly the position you are in. Before McSkidy can climb, we need to get on the box, confirm exactly which sudo is installed, and understand precisely why that one version number hands out root. So this task is about looking before leaping.

![alt text](image-1.png)



Reading the Sudo Version

![alt text](image-3.png)



**Question:** Log in as bandit-hunter over SSH and run sudo --version. What sudo version is installed on Techo's box?

**Answer:** 1.9.15p5

**Question:** Which sudo command-line option does CVE-2025-32463 abuse to escalate to root?

**Answer:** --chroot

**Question:** The exploit places a malicious configuration file inside the fake root directory so that sudo loads an attacker-supplied library as root. What is the filename of that configuration file?

**Answer:** nsswitch.conf

**Question:** Which sudo release fixed CVE-2025-32463, and is therefore the version you would upgrade to in order to defend against it?

**Answer:** 1.9.17p1

-------


### The Climb

Everything is in place. We have the foothold, logged in as bandit-hunter on Techo's relay box. We confirmed in the previous task that it runs sudo 1.9.15p5, squarely inside the vulnerable range for CVE-2025-32463. We understand the trick: the --chroot option resolves paths inside a fake root we control, so sudo can be steered into loading a library we wrote as root, even though bandit-hunter is not in the sudoers file. All that theory has been building to one moment. It is time to run the climb and watch the prompt change.


![alt text](image-4.png)

