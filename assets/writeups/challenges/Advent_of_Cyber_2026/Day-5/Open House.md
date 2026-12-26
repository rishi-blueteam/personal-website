# Open House

![alt text](image-4.png)

Something about that phishing email has been bothering McSkidy all morning. It wasn't a generic scam. Every single person in Wareville got one, and every single one was different. The baker's mentioned her bakery by name. The harbourmaster's knew which boat he owned. The whole town clicked because every email read like it had been written by someone who actually knew them.

Nobody broke into anything to learn all that, and McSkidy is fairly sure the bandits never had to. She thinks the town simply handed it over, one page and one post at a time, and nobody noticed. There is one way to find out, so she opens a browser and starts looking at Wareville the way an attacker would.

## Learning Objectives

- Understand what OSINT is and why attackers start there
- Find pages a website did not intend you to visit
- Read the hidden details stored inside a file
- Follow a username to the person behind it

### Looking Up Wareville

"Right. If I were them, where would I start?" she asks the empty SOC hall.

Not with hacking. That comes later, and often it never comes at all. An attacker's first move is usually to sit and read, because there is an astonishing amount of information about people and organisations sitting in plain sight, free to anyone who bothers to look.

This brings in the concept of OSINT

> **OSINT stands for Open Source Intelligence.** "Open source" here has nothing to do with software; it just means the information is out in the open and free for anyone to access. Reading someone's public profile is OSINT. Looking up a company's staff page is OSINT. No hacking, no passwords, no laws broken. That is exactly what makes it so useful to attackers, and so hard to spot: the target never even knows you were looking.

We first explored the page, and then we tried out to find the robots.txt file which is a plain text file.

![alt text](image.png)


Lets go ahead to the next file which is the : /archieve/ directory and hello there...

![alt text](image-1.png)

**Challenge**


**Question:**  What is the name of the file that tells search engines which pages to skip?

**Answer:** robots.txt

**Question:** Which username is stored in the report's metadata?

**Answer:** jfrostwood

![alt text](image-3.png)


**Question:** Which member of Gazette staff does that username belong to? 

**Answer:** Jamie Frostwood

![alt text](image-2.png)

### What the Town Gave Away

Nobody in Wareville did anything reckless. The Gazette published a staff page, because newspapers do. Someone uploaded an old report without thinking about what was buried inside it. Someone else used the same username they have used since school. Every one of those decisions was perfectly reasonable on its own.

Together, they wrote the email that emptied the town.

"You can't patch this," she says. "There's no update that un-publishes a staff page."

**Question:** If you enjoyed this room, feel free to check out the OhSINT room.

**Answer:** No Answer needed