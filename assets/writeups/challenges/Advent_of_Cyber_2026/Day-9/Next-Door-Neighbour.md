# Next Door Neighbour

![alt text](image-3.png)

McSkidy knows who she's dealing with now. The web focus, the way they work through a site endpoint by endpoint, the sheer cheek of it. The GET Bandits.

Which means the next question is how much damage they have already done, and the Gazette's subscriber portal is where she is most worried. Thousands of Wareville residents have accounts on it, with their names, addresses and payment details sitting inside. She still has her own subscriber login, so rather than wait to find out what the bandits managed, she is going to log in as herself and try the first thing they would have tried.


## Learning Objectives

- Understand what an IDOR is and why it happens
- Spot a number in a web address that you are allowed to change
- Read another user's private data by changing it
- Understand why hiding the number does not fix anything


### The COAT Check

Picture the coat check at a hotel. You hand over your coat, the attendant gives you ticket number 42, and your coat goes on hook 42. When you come back, you hand over the ticket and the attendant fetches whatever is on hook 42.

Now picture an attendant who never actually looks at your face. You walk up, say "forty-three please", and they hand you somebody else's coat without a second thought. You did not pick a lock or sneak past anyone. You asked politely for a thing that was not yours, and nobody checked.


> **Theory:** IDOR stands for Insecure Direct Object Reference, which is a mouthful for a very simple idea. Websites keep your data in numbered slots, and they often put that number straight into the web address so the site knows which one to fetch. That number is the coat check ticket. It becomes an IDOR when the site fetches whatever number you ask for without ever checking whether it is yours. The number is sitting in the address bar, and you are allowed to type anything you like in there.


![alt text](image.png)

Lets change the number in the url present to see if it redirects to another account:

![alt text](image-1.png)


We will be able to notice that the missing check is there in both requests, not just the second one. When you asked for account 54, the site handed it over without confirming it was yours. It just happened to be yours. The flaw was there the whole time and nothing gave it away until you asked for something you should not have.


> **Theory:** Two different checks need to happen when you ask a website for something, and they answer two different questions. Authentication asks "who are you?" and you answer it by logging in. Authorisation asks "are you allowed to have this specific thing?" and the site has to answer that one itself, every single time.


**Question:** What is the name of the parameter in the address bar that decides which account is displayed?

**Answer:**  user_id

**Question:** What flag is stored in the head of security's account notes?

**Answer:** THM{n3v3r_ch3ck3d_th3_t1ck3t}


![alt text](image-2.png)





