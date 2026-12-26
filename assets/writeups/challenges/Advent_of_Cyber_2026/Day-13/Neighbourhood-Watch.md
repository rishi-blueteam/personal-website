# Neighbourhood Watch

![alt text](image-7.png)

The lights flicker once, twice, then Wareville disappears into darkness.

McSkidy's Security Operations Centre (SOC) stays online on its backup generator. On her screens the bank, hospital and school have all stopped reporting, while the Grid Training Centre shows a single alert.

She cannot walk to every computer in town, and she does not need to, because every device, application and security tool keeps records of what it does. The SOC brings those records together in one place, where a single analyst can watch the whole town from one desk, and that idea is our starting point tonight.

![alt text](image.png)


## Learning Objectives

By the end of this room, we will be able to:

- Explain what a Security Operations Centre (SOC) does
- Describe how a Security Information and Event Management (SIEM) system collects logs from across a network and turns them into alerts
- Recognise host and network log sources
- Describe the difference between an event, a log, an alert and an incident
- Identify the source and destination in a simple network record
- Weigh an alert against its supporting context
- Decide when suspicious activity should be escalated, and write a clear hand-off


### The Town Goes Dark

A network connects devices so they can exchange information. Every time one device talks to another, the record has two ends we care about: the source is where the activity started, and the destination is where it was going.

```
Time:         08:02
Source:       SCHOOL-LAPTOP-03
Destination:  school.wareville.local
Action:       Allowed

```

**Question** Which device started the normal connection?

**Answer:** SCHOOL-LAPTOP-03

**Question** Where was the connection going?

**Answer:** school.wareville.local

---


### How does a SIEM Work

**Logs are Everywhere**

Every device in Wareville keeps a record of what it does. A laptop notes who signed in, a server notes which files were opened, and the town's network kit notes which connections were made. Two words to start with:

- An event is a single thing that happened on a device or network, such as a login, a file being opened or a connection being made.
- A log is a stored record of one or more events.

**Where do logs come from** 

- **Host sources** are the devices themselves, the laptops, workstations and servers. SCHOOL-LAPTOP-03 recording a sign-in, or BANK-SERVER-01 recording a file access, are host logs.
- **Network sources** sit between devices and watch the traffic that passes, such as firewalls, proxies and Domain Name System (DNS) servers. TOWN-DNS-01 recording which addresses were looked up is a network log.



**Challenges:**

**Question:** What is the platform that collects logs from across the network and applies detection rules to them?

**Answer:** SIEM

**Question:** Logs that come from a device itself, such as a laptop or server, are which kind of log source?

**Answer:** Host

**Question:** What does a SIEM apply to the collected logs to decide what needs a person's attention?

**Answer:** detection rules

**Question:** What do we call a stored record of one or more events?

**Answer:** Log

-----


### From Events to Alerts




The SIEM is collecting records and raising alerts, so let's work one. We met the vocabulary in Task 2: an event is something that happened, an alert is raised when a detection rule matches activity worth a person's attention, and an incident is a security problem that has been confirmed. One alert can be based on a single event or on a pattern across several, and either way it is a question, not a verdict.

![alt text](image-1.png)


**Challenges**

![alt text](image-2.png)


**Question:** Before any detection rule matches it, what do we call the single generator controller access at 08:05?

**Answer:** event

**Question:** In Task 3, which document does McSkidy check against the 08:05 generator alert? Enter the name of the document shown just below the alert.

**Answer:** maintenance schedule

**Question** Does an alert itself confirm that an incident has taken place?

**Answer:** No

-----


### Investigate the Blackout Alert

![alt text](image-3.png)

Wareville Watch now shows the alert that arrived as the town lost power:

```
Alert:  Grid controller heartbeat lost
Asset:  GRID-TRAIN-01
Raised: 08:15

```
A heartbeat is a small, regular message that tells a monitoring system that a device is still online. The missing heartbeat explains why the alert appeared, but it does not explain what happened to the controller.

![alt text](image-4.png)


> The 08:12 sign-in from TBFC-LAPTOP-07 gives us a lead, yet it proves less than it appears to. It does not show an unapproved action, and it does not tell us who was sitting at that laptop. We treat it as context that tells us where to look, and the decision rests on the other rows.

> We work a timeline the way an analyst does, comparing each destination with the approved list and then looking at what happened next. The 08:11 update went to updates.wareville.local, which is approved, so it is routine.

> The 08:13 connection went to 10.10.24.19, a bare IP address that is not on the approved list. A name stands for an address, yet no record in the timeline ties this address to either approved name, and we therefore treat it as an unapproved destination.

![alt text](image-5.png)



**Question:** Which destination was not approved for GRID-TRAIN-01?
 
**Answer:** 10.10.24.19

**Question:** In Wareville Watch, find the 08:14 timeline entry for the grid controller What does the Result column say? Enter the two-word result in lowercase.

**Answer:** Heartbeat Stopped


**Question:** In Wareville Watch, after you pin the two timeline entries, which action should McSkidy choose for the alert? Enter the action exactly as it appears on the decision screen.

**Answer:** Escalate for investigation

------

### From Lead to Handoff

Escalating is not the end of McSkidy's job. Shifts change and cases pass between analysts, so the last thing she does is write a hand-off, a short note that lets the next person carry on without repeating her work.

A good hand-off keeps two things apart: what we observed and what we have concluded. The observation is the evidence in front of us, and we can state it plainly. The conclusion, meaning who did this and why, is not something the current evidence supports, so we leave it out rather than guess. Naming an attacker we cannot prove would send the next analyst chasing the wrong lead, and that is far harder to undo than saying nothing.

![alt text](image-6.png)


That gap is the difference between a lead and a confirmed incident. We can show that an unapproved destination was contacted three times and that the heartbeat stopped straight afterwards. We cannot yet show who made the connection, how they reached the controller, what travelled across it, or whether anything else was touched. Until those questions are answered, this is a strong lead and nothing more.


**Question:** In Task 5, find the paragraph beginning “That gap is the difference”. What does McSkidy call the grid activity at this stage? Enter one word from that paragraph.

**Answer:** Lead

**Question:** In Task 5, read the paragraph beginning “A good hand-off keeps two things apart”. Does the evidence support naming who caused the grid activity? Enter yes or no.

**Answer:** No

**Question:** Complete the patrol in Wareville Watch. What is the flag revealed on the case-closed screen?

**Answer:** THM{EV1DENCE_B4_CL41MS}




