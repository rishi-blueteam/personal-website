# hLLM Alone

![alt text](image-8.png)

McSkidy is convinced a human did not write the phishing email that emptied Wareville. The personalisation was too precise, the volume too fast for any person. She wants to understand the machine behind it, and she needs your help to look under the hood.

## Learning Objectives

- Explain how a large language model generates text
- Define the concept of next-token prediction
- Use an LLM for security research and email analysis


**Setting up the Enviornment**

**ELF (Everyday Language Friend)** is your agent for Task 2. It runs on the same large language model technology that generated the Wareville phishing campaign. Use it to explore how LLMs work and to answer the questions in Task 2.

**AIDE (AI Investigation and Detection Engine)** is your agent for Task 3. It is configured specifically for phishing email analysis. Task 3 will tell you when to switch to it.

### The Machine Behind the Message

McSkidy has been alone in Wareville since Day 3. The SOC hall is running. The alerts are stacking up, and somewhere in between monitoring the town's network traffic and keeping the lights on at TBFC headquarters, she keeps coming back to the same question: how did that email fool everyone? Today, you are going to help her find out.

You already know what happened: a single phishing campaign, with every email perfectly personalised by name, role, and manager, emptied the whole town in a morning.

You pull up the email alongside McSkidy. Something has been nagging at you both: writing one convincing email is hard enough.Writing hundreds of them, each perfectly personalised, all at once, is not something a person does. It is something a machine does. That machine is called a large language model, or LLM.

Let's open ELF and Have a Conversation

![alt text](image.png)


**Question** What does an LLM predict at each step to generate its output?

**Answer:** Next Token

**Question:** What do we call it when an LLM produces something that sounds correct but is actually wrong?

**Answer:** hallucination

**Question:** Ask ELF: "How does next-token prediction work?" ELF ends its explanation with a specific phrase. What is it?

**Answer:** one token at a time

----

### Helping McSkidy with LLM's

Similar to ELF from the previous task, AIDE (AI Investigation and Detection Engine) is McSkidy's AI assistant, built into her SOC at Wareville. It is trained to help her analyse threats, investigate incidents, and find vulnerabilities in Wareville.

Now we will be using LLM's for Email Analysis and secure Wareville's harbour, the likely next target of attackers. 




Steps to approach the Problem:

- Enter the prompt below. It will help AIDE understand what you want and how to respond:
> "I will send you an email. Analyse whether it is phishing and explain why."

![alt text](image-3.png)

- AIDE will confirm that it is ready to receive the email
- Copy the whole email, and paste in the chat as text
- AIDE will investigate it according to your request


**Question:** Follow the steps in the LLM for Email Analysis section. What suspicious URL did AIDE highlight in the email?

**Answer:** https://tbfc-holiday-2026.thm/confirm

![alt text](image-2.png)

**Question:** The AIDE confirmed the sender email is suspicious. What attack has been used to make the sender look trusted?

**Answer:** Typoquatting

![alt text](image-1.png)

**Question:** Follow the steps in the LLM for Security Research section and dig deeper. What flag did you get after learning how to secure the lighthouse sensor? Answer Format: THM{___________________}

**Answer:** THM{lighthouse_secured!}

Steps to Follow: 

![alt text](image-5.png)

![alt text](image-6.png)

![alt text](image-7.png)

It asks a set of questions all together. 

![alt text](image-4.png)

That is when you get the flag.

