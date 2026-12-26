# The Pickpocket

![alt text](image-1.png)

It's "Blackout" week in Wareville. The GET Bandits, Echo and Techo, have cut the town's power, and McSkidy is working by the glow of a backup generator, picking through the tools the Bandits left behind.

On one recovered machine, she finds something small and unremarkable: a tiny program that had been sitting quietly in the background, doing nothing you could see or hear. But it wasn't doing nothing. It had been lifting the saved passwords out of people's web browsers, one machine at a time, all across town. That is how the Bandits managed to stroll into every computer in Wareville as if they owned it.

That little program is a piece of malware, and today you're going to help McSkidy understand exactly what it is and how the town can shut it down. Don't worry: there's no complicated code to pull apart here. This is about awareness. By the end, you'll know what this kind of thing does, why it works, and the handful of simple habits that stop it cold.

## Learning Objectives

- Understand what malware is, and the myths that let it succeed
- Recognize the main types of malware and how they differ
- See how an info stealer lifts the passwords saved in your web browser
- Learn the everyday habits that stop it: a password manager, MFA, and careful downloads
- Watch a safe stand-in info stealer at work, and see a password manager shut it down



### What is a Malware

**"Malware"** is just a short way of saying malicious software, a program written to do something harmful to you, your computer, or your information, usually without you realizing it's there.

That's the whole idea. It's software, like any other program on your computer. The only difference is that it was built to work against you rather than for you. It doesn't need to be loud or dramatic. In fact, the best malware is the kind you never notice, like the little program McSkidy found.

**A Few Myths Worth Clearing Up**

Before we go further, let's knock down some common ideas that simply aren't true. Believing these is exactly what lets malware do its job.

- "I'd know if my computer was infected." Usually not. The most successful malware is designed to stay hidden and keep your computer working normally, so you have no reason to suspect anything.
- "It only happens if you visit dodgy websites." Ordinary, trustworthy-looking downloads, email attachments, and even ads on normal websites can carry it.
- "Antivirus means I'm completely safe." Antivirus is genuinely helpful and worth having, but it's a safety net, not a force field. New malware is created faster than any single tool can catch all of it. Your habits matter just as much.
- "It's only a problem for big companies." Everyday people are targeted constantly, precisely because their passwords, bank logins, and accounts are valuable and often less protected.

**Question:** What two words is "malware" short for?

**Answer:** Malicious Software

**Question:** Which type of malware pretends to be something safe so that you'll open it?

**Answer:** Trojan

**Question:** Which type of malware quietly watches and steals your data? (One word)

**Answer:** Spyware

----


### There is no such thing as free software

McSkidy now knows what she's dealing with: an info stealer, the digital pickpocket. The next question is the one that matters most for the rest of Wareville: how did it get onto everyone's machines, and how do we make sure it can't hurt us again?

**How a Pickpocket Gets Into Your Pocket?**

An info stealer can't do anything until someone runs it. So its whole job is to trick you into running it. The most common tricks are surprisingly ordinary:

- **"Free" versions**of software that normally costs money. A cracked game, a "free" copy of an expensive program, an activation tool that "unlocks" paid features. These are among the most common ways info stealers spread.
- **Fake downloads** A site that looks like the real thing and offers you the installer you were searching for, except the installer has a passenger.
- **Ads and search results** that aren't what they claim. Attackers pay to show fake download links right at the top of search results.
- **Email attachments and links** The old classic: an attachment that "needs" you to open it.

**Safe Good Habits:**

**1. Use a password manager instead of your browser.** A password manager is a separate app whose only job is to store your passwords in a proper locked vault. The vault stays locked behind one strong master password that you type and that isn't just sitting unlocked on the machine. If a stealer grabs the vault file, it gets a locked box with no key, very different from the browser's "here you go" behavior. 


**2. Turn on the second step (MFA / two-step verification):** MFA (multi-factor authentication, also called two-step verification) means that even someone who has your password still needs a second thing to log in: a code from an app, a tap on your phone, a physical key. 

**3. Be careful what you download** Get software from the maker's own website or an official app store. Skip the "free" cracked versions entirely; that's the front door for info stealers. If a download appeared in an ad, a random link, or an unexpected email, treat it as guilty until proven innocent.

**Challenges**

**Question** According to this task, what should you use instead of your browser to store your passwords? (Two words)

**Answer:** Password Manager

**Question** What is the name of the security habit, often called "two-step verification," that requires a second thing besides your password to log in? (Two words, or its three-letter abbreviation)


**Answer:** Multi-Factor Authentication

**Question:** The info stealer can read your scrambled browser passwords because the key that unlocks them is kept on the same [ ? ] as the passwords. (One word)

**Answer:** Computer

**Question:** Is a cracked copy of expensive software a safe way to save money? (Yea/Nay)

**Answer:** Nay

-----



### Catch in the Act

Reading about a pickpocket is one thing. Watching one work is another. You'll now run a safe stand-in for the Bandits' info stealer inside a locked-down practice machine, so you can see with your own eyes exactly what it took from Wareville, and then see the defense that stopped it.

Nothing here touches a real browser or a real account. The machine is pre-loaded with made-up logins belonging to fictional Wareville residents, and the tool only reads that practice data. It's a museum exhibit behind glass, not a loaded weapon.



![alt text](image.png)


**Question:** What is the flag hidden among the stolen logins?

**Answer:** THM{y0ur_br0ws3r_sp1lls_secr3ts}

**Question:** When you pointed the tool at the password manager vault, what did it manage to steal? (One word)

**Answer:** Nothing


