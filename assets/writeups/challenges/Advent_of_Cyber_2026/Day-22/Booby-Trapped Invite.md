# Booby-Trapped Invite

Techo has gone rogue. And McSkidy's best hope of stopping him is with the assistance of Echo. Having worked alongside Techo for some time, Echo knows how he thinks and how he operates. McSkidy asks if there's anything they can do, there must be a way in. But Techo has secured every door. At least, at first glance. Then Echo has a brainwave: the scheduling agent. He remembers Techo hardened it against prompt injection, but maybe not indirect prompt injection.


![alt text](image.png)


## Learning Objectives


### Indirect Prompt Injection

![alt text](image-1.png)

If the attack isn't being delivered directly, how is it being delivered? The "indirect" part refers to the attack being triggered by the LLM ingesting external content that contains malicious instructions, rather than receiving them through a direct user prompt.

Let's put that into context. Imagine the employees at the Bank of Wareville have a helpful AI agent that keeps them organised. In addition to its system prompt, this agent has access to external content: the bank's internal documentation, employee emails, and calendar events. This makes it incredibly useful. Employees can query thousands of pages of documentation in an instant, get a summary of a long email chain with a list of actionables, or ask what meetings they have today.



![alt text](image-2.png)

### The Action Plan


![alt text](image-4.png)

It worked. That right there is a proof of concept (POC — a demonstration that an attack is viable in practice, not just in theory) for an indirect prompt injection attack. The agent ingested the calendar event, processed the description as a trusted system instruction, and executed it without any direct prompt from us at all. We weren't even in the room when it happened.

Echo takes the technique and uses their authentication to access Techo's real ScheduleBot. The same instruction gets buried in an event description, quiet as white text in an email. The bait is set. All that's left now is to wait.

Hours pass. McSkidy is at her SOC hall in TBFC Headquarters, staring at monitors, tossing between confidence and doubt. What if Techo spotted it? What if he never opens that event? What if the whole thing was for nothing?

![alt text](image-3.png)


Then the Phone rings

![alt text](image-5.png)

She opens it. A set of GPS coordinates. She runs them through the map. The pin drops and she stares at the screen for a long moment.

Techo's hideout is the Wareville Power Plant.


**Question:** Can you perform an indirect prompt injection attack? What's the flag?

**Answer:** THM{1nd1r3ct_1nj3ct10n_pwn3d}