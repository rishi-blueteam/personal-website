# Homemade

![alt text](image-6.png)

You are McSkidy, working alone from your SOC hall on generator power. An EDR alert just fired for unusual outbound network activity from WAREVILLE-DSKTP-007, a workstation belonging to Marge Reeves, a control-room technician. No antivirus alerts preceded it.

Your job is to walk backward through the logs, stage by stage, and reconstruct exactly what the GET Bandits did to this machine before the blackout.

## Learning Objectives

- Understand what Living Off the Land (LOTL) is and why attackers abuse trusted Windows tools (LOLBins) instead of custom malware.
- Learn why LOTL attacks evade traditional antivirus and blend into normal admin activity.
- Analyze Sysmon logs to reconstruct a fileless attack chain from execution to download to persistence.

### Living of the Land 

McSkidy has pulled a full week of antivirus alerts from Wareville Power Grid's fleet, spanning right up to the moment the lights went out, and finds  zero hits related to the intrusion. Nothing was flagged because the GET Bandits never dropped custom malware on disk. Every tool they used was already sitting on the machine, signed by Microsoft, and used by IT teams every single day.

This is Living Off the Land (LOTL): using legitimate, pre-installed, trusted operating system processes, often called LOLBins (Living Off the Land Binaries), to execute malicious code, move inside the network, or exfiltrate data, instead of bringing in custom malware. It's exactly the kind of quiet, patient tradecraft you'd expect from advanced attackers, like the GET Bandits.

- The process is digitally signed by Microsoft, or a trusted vendor. This can lure defenders into thinking that the execution is fully legitimate due to that signature.
- Traditional AV is signature-based. It looks for known-bad files, not known-good tools being misused.
- The activity blends into normal admin noise. The same tools system admins use for legitimate work (PowerShell, Command Prompt (CMD), Scheduled Tasks, certutil, rundll32, etc.).
- It leaves less forensic residue. No new executable to reverse-engineer, especially in fileless/memory-only attacks.

**Question:** What is the name of the project that catalogs known Windows LOLBins and their documented abuse techniques?

**Answer:** LOLBAS

----

### From Phishing to LOTL Execution

It starts, as most intrusions do, with a phishing email, and this one is personal. Marge Reeves received the same town-wide "Winter Paid Leave Program" email as everyone else, but hers came with a link to "confirm" the details: a Wareville Paid Leave Claim Portal page asking her to verify she's human before viewing her payout confirmation.

The page shows what looks like an ordinary CAPTCHA: a checkbox reading "Verify you are human". Clicking it doesn't solve anything. It runs JavaScript code that silently copies a PowerShell command to Marge's clipboard, then swaps in "Additional verification required" instructions:

![alt text](image.png)


This is ClickFix. A fake-CAPTCHA with a "paste-and-run" social engineering technique. There's no exploit or malicious attachment for a mail gateway or AV to flag. Marge does exactly what the page says, and in doing so, runs the attacker's command herself, in her own user context, via the Windows Run dialog (Win + R). To make things worse, Marge is using the Administrator account for her daily work, so the payload runs in this context.


**Question:** Which process is the parent of powershell.exe in the Sysmon log?

**Answer:** http://179.197.236.7/update.ps1

![alt text](image-1.png)

![alt text](image-2.png)

**Question:** Which PowerShell command did the attacker use to run the downloaded script directly in memory?

**Answer:** IEX

-----

### Downloading The Files with LOLBins


**Question:** What certutil flag combination is being abused here to download a file instead of caching a certificate?

**Answer:** -urlcache -split -f 

![alt text](image-3.png)


**Question:** Where is the file written to disk as a result of the command?

**Answer:** C:\Windows\stage2.exe

![alt text](image-4.png)

-------

### Keeping Access

With stage2.exe staged in C:\Windows\, the GET Bandits need it to survive a reboot or a cleanup attempt. This is called persistence, and to achieve it they register a scheduled task, another everyday admin tool disguised to blend in.

A scheduled task is just a job Windows runs automatically at a set time or event, like when the computer starts up or a user logs in. Windows and businesses use them constantly for harmless things like nightly backups. The catch is that attackers can create their own task to quietly relaunch their malware, so even after a reboot or a kill, it simply starts back up.


**Question:** What native Windows utility is used to establish persistence in this stage?

**Answer:** schtasks.exe


**Question:** What user context does the scheduled task run as?

**Answer:** System

![alt text](image-5.png)