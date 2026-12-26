# Day 2 - Key Under the Mat

![alt text](preview.png)

## Scenario 

McSkidy's SOC dashboard had been blinking non-stop since dawn. Dozens of alerts poured in overnight, but one alert made her stomach drop: unauthorised access confirmed on SleighTrack, the town's mission-critical gift-tracking system. Someone had walked straight into multiple elf accounts and tampered with shipment routes for three entire regions. If this was not contained fast, Christmas deliveries would be thrown into chaos.

### Learning Objectives

By the end of this room, you will be able to:

- Understand what makes a password weak or strong.
- Build a strong password using known best practices.
- Understand password managers and multi-factor authentication (MFA).


### What makes a Password Weak

Its all about having a weak password : A weak password is one that an attacker can guess, crack, or find with minimal effort. Weak passwords tend to share a handful of predictable traits, and recognising these traits is the first step towards building better ones.


| Password  | Why It Is Weak                                                                |
|-----------|-------------------------------------------------------------------------------|
| 123456    | Simple numeric pattern; #1 most common password globally.                     |
| password  | A literal dictionary word; appears on every attacker's list.                  |
| sarah1990 | Contains a first name and birth year; easily guessed using social media data. |
| qwerty    | Keyboard walk pattern; well-known and instantly crackable.                    |
| iloveyou  | Common phrase; appears in the top 20 leaked passwords every year.             |
| Fluffy99  | Likely a pet name plus a number; personal info combined with a short length.  |



Password Attacking type: 

| Attack Type         | How It Works                                                          | What It Exploits                                             |
|---------------------|-----------------------------------------------------------------------|--------------------------------------------------------------|
| Brute Force         | Tries every possible character combination systematically             | Short passwords with limited character variety               |
| Dictionary Attack   | Tests a pre-built list of common words, phrases, and leaked passwords | Dictionary words, common substitutions, predictable patterns |
| Credential Stuffing | Reuses stolen username/password pairs across multiple services        | Password reuse across accounts                               |


**Question 1:** Which attacker technique reuses the same leaked password across multiple services?

**Answer:** Credential Stuffing

**Question 2:** What is the name of the error users make when they create passwords such as: qwerty, tyuiop?

**Answer** Keyboard Walk Pattern

----------

### Password Nobody can Guess - Building a Strong Password

With a clear picture of how attacks work, you are now ready to learn what actually makes a password strong. 

**Basic Steps:** 

- Make it Longer
- Make it unpredictbale
- Sprinkle In Some Complexity

**Question:** What is the most important best practice you should use in a password?

**Answer:** Length


### Password Manager and Resue the Problem

- A **password manager** is a secure vault. It generates a unique, random password for every account and stores them all. You remember just one, your master password, and it handles the rest: filling in logins, creating new passwords, warning you if one leaks.

**Multi Factor Authentication (MFA)**

Multi-Factor Authentication (MFA) closes that gap. It asks you to prove who you are with two or more factors from different categories:

- Something you know: your password or PIN.
- Something you have: your phone, an authenticator app, or a hardware key.
- Something you are: your fingerprint or face.

**Question** What is the name of the password you can't forget when you are using a password manager?

**Answer:** Master Password

## Challenge - Save Wareville

Now that you know what password security is, McSkidy asked Elf Robin, a friendly hacker from Wareville, to help you spot the problems in the elves' passwords.

Elf Robin created PassSec, a game that walks you through how attackers exploit weak passwords and how defenders stop them. After completing each mini challenge, you will receive a flag to answer the questions.


**Question:** What is the flag for The Break-In challenge?

**Answer:** THM{Ch3ckl1st_B34ts_H4ck3rs}

![alt text](image-1.png)

**Question:** What is the flag for The Stalker's Notebook challenge?

**Answer:** THM{Y0ur_P0st5_4r3_Clu35}

![alt text](image.png)

**Question:** What is the flag for The Spare Key challenge?

**Answer** THM{MFA_St0ps_Br34ch3s}

![alt text](image-2.png)





