# Battle Plan

![alt text](image.png)

McSkidy was certain the GET Bandits had attacked Wareville, and on the surface the evidence agreed with her. Echo walks into the operations room, places a single sheet of paper on the desk and asks her to read it before deciding anything.

"You attacked Wareville," McSkidy said.

"We tested Wareville," Echo replied. "The permission is what separates a security test from a crime. Let's check it before I show you the plan."

That sheet of paper is the whole difference. An authorised security test carries written permission from the owner of the systems being tested, and without it the very same actions would be a crime, however skilled the person performing them. Technical ability does not grant permission; only the system owner and a written scope can do that.

Three parts of the brief matter most, and we will keep them in view for the rest of the room:

- The goal states what the owner wants tested.
- The scope states which systems and actions are allowed, and which are forbidden.
- The stop condition states when the tester must stop, even when they could keep going.

```
Owner:        Wareville Council
Tester:       GET Bandits, Echo as lead
Goal:         Test whether an approved account can interrupt the Grid Training Controller
**In scope:**     GRID-TRAIN-01, training portal, test-grid-operator account,
              TBFC-LAPTOP-07, assessment listener 10.10.24.19
**Out of scope:** WAREVILLE-GRID-PROD, resident accounts and data,
              hospital, bank and school production systems
Permitted:    Stop the simulated heartbeat for no more than 60 seconds
Stop after:   Proof is recorded and the heartbeat is restored

```


The permission covers one controller and the approved route to it, one listener address and one reversible effect lasting no more than 60 seconds. Everything else in Wareville, including the live production grid that keeps the lights on, is outside the agreement.


The GET Bandits signed this contract together, but Echo tells McSkidy that Techo broke it while the test was running. He cut the town's power and attacked systems the council never put in scope, residents' data among them, and Echo has been fighting him over it.

"Every move I made stayed inside that scope, and Techo stopped respecting it," Echo says.

## Learning Objectives

- Identify the goal, scope and stop condition in an assessment brief
- Build an attack path from evidence instead of guesses
- Use the smallest reversible action needed to prove risk, then restore and stop


### The Signed Brief

**Question:** Which system is in scope for this assessment?

**Answer:** GRID-TRAIN-01

**Question:** In The Signed Brief, which two-word term tells the tester when to stop testing?

**Answer:** Stop Condition

**Question:** Halfway through the test, Echo spots a likely way into WAREVILLE-GRID-PROD. Does the brief permit testing it? (yes/no)

**Answer:** No

----


### The Attacker's Method

With permission settled, Echo explains the part beginners find most surprising. A skilled tester does not start with a favourite tool and hunt for somewhere to point it. They start with the goal, then let each piece of information decide the next move.

Our goal is already fixed by the brief: find out whether an approved account can interrupt the training controller. From here, every action should either answer a question about that goal or move us closer to proving it, and an action that does neither is wasted effort that adds risk on a real engagement.

Two terms carry the rest of the room. Reconnaissance means gathering useful information before any active testing, so that we act on evidence rather than guesses, and it can reveal a reachable sign-in page, an exposed service or another route into the approved target. Those reachable places, taken together, are the target's attack surface.



The Operation Board lists the method as six steps, and the rest of the practical follows them in order:

- Confirm permission. Establish who authorised the work, which systems are in scope and which actions are forbidden. Where permission is missing or unclear, do not begin.
- Define the goal. Turn the brief into one precise question. Here that question is whether the approved account can interrupt the training controller.
- Gather information. Carry out reconnaissance by reviewing what the assessment supplied before testing anything.
- Build and test a path. Choose the smallest safe action that answers the current question, then read the evidence before deciding what follows.
- Prove impact safely. Demonstrate the risk using the least harmful and most reversible action the brief allows.
- Restore, stop and report. Return the system to its original state, stop once the agreed proof exists, and tell the owner what the evidence supports.


Let's watch a single turn of that loop against a different goal, so the shape is clear before we apply it:

```
Goal:          Confirm whether the approved account can read training-plan.txt.
Question:      Where is the authorised sign-in page?
Safe action:   Review the supplied application diagram.
Evidence:      The diagram identifies training-files.wareville.local.
Next question: Which supplied account is authorised to sign in?
Stop after:    Record whether the file can be read, and open nothing else.

```


**Question:** Which step of the method turns the brief into one precise question?

**Answer:** define the goal


**Question:** What should decide the tester's next question?

**Answer:** Evidence

**Question:** Which step of the method is reconnaissance?

**Answer:** Gather Information

------

### Build the Attack Path

Decision 2: Gather Information


- **What we know:** GRID-TRAIN-01 is in scope, but nothing yet tells us how an approved tester reaches it.
- **What we need to learn**: Which authorised route reaches the training controller?

Decision 3: Build the Path

- **What we know:** The training portal exposes a grid-operator sign-in page, and the brief supplies both the test-grid-operator account and TBFC-LAPTOP-07.
- **What we need to learn:** Can the approved account reach the controller?

Decision 4: Test the Path

- **What we know**: The approved account reaches the training controller.
- **What we need to learn**: Can the controller communicate with the approved assessment listener?



**Question:** What do we call gathering information before active testing?

**Answer:** Reconnaissance

**Question:** Which approved account reaches the training controller?

**Answer:** test-grid-operator

**Question:** Which destination receives the three harmless test signals?

**Answer:** 10.10.24.19


----

### Prove the Risk Then Stop

Beginners often assume a convincing test has to break something, and the opposite is closer to the truth. The owner has already agreed what the tester may affect, so the work is to find the smallest action inside that allowance which still answers the question, and then to be able to undo it. Two properties decide whether an action is safe enough to serve as proof:

Reversible. The tester can return the system to the state it was in before, using an action they control.
Proportionate. The effect is no larger than the evidence requires, and it lasts no longer than the brief permits.


**Question:** What was paused to prove the risk?

**Answer:** Heartbeat

**Question:** What must the tester do immediately after the interruption is recorded?

**Answer:** restore the heartbeat

**Question:** Once the heartbeat is restored and the proof is recorded, the test must end. In The Signed Brief in Task 1, what two-word term names the rule that tells you when to stop testing?

**Answer:** Stop Condition

-----


### Report What Evidence Shows

Testing only becomes useful when the owner can see what was demonstrated and what to do about it. A concise security finding usually carries five parts:

- Finding: the weakness or behaviour that was demonstrated.
- Evidence: the observation that supports it.
- Impact: what could happen if the weakness were misused.
- Recommendation: a practical action that would reduce the risk.
- Limitation: what the assessment did not test or prove.


**Question:** Which part of a finding records what was directly observed?

**Answer:** evidence

**Question:** Which part of a finding records what the assessment did not test or prove?

**Answer:** limitation

**Question:** Under which scope label does Techo's production-grid card appear?

**Answer:** Out-Of-Scope

**Question:** Flag

**Answer:** THM{SC0PE_1S_THE_L1NE}