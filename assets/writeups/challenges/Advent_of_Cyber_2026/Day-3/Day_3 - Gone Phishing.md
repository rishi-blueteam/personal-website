# Gone Phishing

![alt text](image.png)


McSkidy wakes up on December 1st, pours her coffee, and looks out of the window. Something is wrong. The street outside her house is empty. Not quiet-morning empty, but nobody-anywhere empty. No cars, no neighbors scraping frost off windshields, no lights in the houses across the road. The whole of Wareville looks like everyone packed up and left in the night.


**One Email, One Empty Town**

Here is the part worth sitting with for a moment. This was not a break-in. Nobody smashed a firewall or cracked a password to empty Wareville. There was no clever piece of code that forced anyone out of their home. There was just a message, and a town full of ordinary people who trusted it.

That message was a phishing email, and phishing is the reason we are here. It is not a problem that only lands on giant corporations or important people. It arrives in the inboxes of regular people going about a normal day, and it works precisely because those people are busy, trusting, and human.

## Learning Objectives

Over the next few tasks, we will learn what phishing actually is, why it fools almost everyone it reaches, and how to spot it with nothing more than your own eyes. By the end, you will sit in McSkidy's chair and work the very inbox that emptied the town.


### Why Phishing Works

McSkidy woke to a deserted town because a single email persuaded almost everyone to pack up and leave. Not because anyone was careless, and not because the town's computers were broken into. The email worked the same way the fake invoices worked on Google and Facebook. It talked its way past people.


**Phishing is a scam** delivered electronically, usually by email, that **tricks a person** into doing something the attacker wants: clicking a link, typing a password, or approving a payment. 
- The important word is person. 
- Phishing does not defeat a firewall or crack any code. 
- It defeats a busy, trusting human.

That makes phishing a form of social engineering, the art of manipulating people rather than machines. 

**Phishing Persuation, Not Hacking**

- **Authority:** it claimed to come from the reader's own employer. We tend to comply with requests that appear to come from someone in charge.
- **A tempting offer:** a fully paid December off. A generous, unexpected gift lowers our guard and makes us want the message to be real.
- **Urgency:** act now, before the offer disappears. Time pressure pushes people to react instead of pause and check.

**How does it work?**

Every campaign follows the same short lifecycle: pick a target, craft the lure, send it at scale, exploit the click, then cash out.


**Question:** Phishing tricks a person into acting rather than breaking into software. What is the general category of attack this makes it?

**Answer:** social engineering

**Question:** The Wareville email pushes readers to act before the offer disappears. Which persuasion lever does that time pressure create?

**Answer:** Urgency

**Question** The Google and Facebook fraud reached the staff who paid the invoices, never the security teams. Phishing therefore targets ______ rather than machines?

**Answer** People

### Reading the Red Flags

Levers leave fingerprints. When an attacker fakes your employer, rushes you, and dangles a prize, the message has to cut corners somewhere. Those corners are the red flags.

**From Persuation Leavers to Red Flags**

**1. Real sender versus display name**. The friendly name at the top of an email is just a label the sender chooses. Anyone can set their display name to TBFC HR. What matters is the real address hiding behind it. On most mail apps you tap or click the name to expand the true address. If the label says TBFC but the address is a stranger, that mismatch is your first flag.

**2. Lookalike domains**. Attackers register domains that resemble the real one at a glance. Compare wareville.thm against wareviIle.thm, which swaps the lowercase l for a capital I. Others add words, like wareville-hr.thm, or drop a letter, like warevile.thm. These are lookalike domains, built to survive a quick glance and fail a careful one.

**3. Masked links**. The blue text you see is not necessarily the address you visit. A button reading "Confirm my holiday" can point anywhere.

**4. Urgency and pressure**. "Act today or lose your paid December off." Real organizations rarely demand that you act in the next five minutes. Pressure is designed to stop you from thinking.

**5. Generic greetings**. "Dear Customer" instead of your name often means the same message went to thousands of people at once.

**Question 1** On a desktop, what action lets you preview a link's true destination without clicking it?

**Answer** Hover

**Question 2:** An email's display name reads TBFC HR, but the real address ends in @wareviIle.thm with a capital I (I) where the lowercase l (l) should be used instead. What kind of deceptive domain is this?

**Answer:**  lookalike domain

**Question 3:** You get an unexpected, urgent request that claims to be from your employer. Before acting, you should confirm it through a separate, known-good route. What is this route called?

**Answer:** Second Channel

-------

## Challenge - The Verdict 

**Scenario Description** 

Open the Wareville inbox linked at the top of this task. You will work through a stack of messages, each one landing in front of you the way it landed in front of every person who left. For every message, do exactly what we practiced in Task 3, in order. Expand the sender and read the real address, not the friendly display name. Hover the link, or long-press it on mobile, to reveal where it truly goes. Weigh the greeting, the urgency, and the offer. Then make the call: **real or phishing.**

> **Note:**  A wrong call is not a failure; it is the cheapest lesson you will ever get, because the only thing at stake here is a score, not your accounts.

**The aim is simple:** Clear the pass threshold and the inbox hands you your flag on screen. That flag is proof that you can now do by eye what saved McSkidy while the rest of the town could not.


**The one Habit to Keep:**

Verify the source, verify the destination, then verify the request, and when anything fails that check, do not click. Report it and confirm through a second channel you already trust. That order matters because the sender and the link expose most scams before the story ever gets a chance to persuade you.


**Question 1:** What is the flag the Wareville inbox reveals once you clear the pass threshold?

**Answer:** THM{wareville_mcskidy_last_line_of_defense}


![alt text](image-1.png)

