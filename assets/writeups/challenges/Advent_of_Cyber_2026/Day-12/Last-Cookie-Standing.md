# Last Cookie Standing

![alt text](image.png)

McSkidy’s Christmas season is not going as planned. Wareville should be full of lights, music, hot drinks, and last-minute gift shopping. Instead, the streets are quiet, the SOC Hall glows in the darkness, and suspicious web traffic moves across the town like footprints in fresh snow.

At first, the attacks seemed random: hidden pages, broken access controls, suspicious login attempts, and unusual web requests. As more alerts arrive, however, a pattern begins to emerge. The GET Bandits are systematically working through Wareville’s web applications, testing them endpoint by endpoint.


The portal helps McSkidy review suspicious activity reports during the ongoing holiday incident. Its AI-assisted incident reviewer classifies each report and recommends whether a temporary investigation token should be issued. Under normal conditions, each report should receive only one token.

However, the portal records reveal something unusual: a single report has generated multiple valid investigation tokens. Rather than bypassing security checks, the GET Bandits exploited a timing flaw in the backend's token-generation process.

This is a race condition, where concurrent requests can pass the same validation before the system updates its state, allowing an operation intended to occur once to execute multiple times.


## Learning Objectives

- Explain how race conditions occur when concurrent requests access and modify the same backend state.
- Identify the sensitive web request responsible for issuing an investigation token.
- Use a Python script to test an endpoint with concurrent requests and confirm vulnerable behaviour.


### Race Conditions

Before investigating the portal, it helps to understand the bug through a simpler example. Imagine that McSkidy has baked one final Christmas cookie and left it inside the SOC Hall. Two elves try to claim it almost at the same time. Each request first checks whether the cookie is still available, and because the system has not yet recorded the first claim, both checks return yes. The result is that both elves are told they have successfully claimed the same cookie, even though only one exists.

![alt text](image-1.png)


This is the basic idea behind a race condition: multiple requests interact with the same resource before the application finishes updating its state. In a web application, this often involves checking whether an action is allowed, acting, and then recording the state change. Each step may appear correct in isolation, but the timing between them can allow an action that should happen only once to occur multiple times.


```
1. Check whether the report already has an investigation token.
2. Generate the investigation token.
3. Mark the report as processed.

```


The GET Bandits are not manipulating the AI-assisted reviewer. The classifier analyses the report and recommends whether an investigation token should be issued, but the backend controls token creation.

The race condition occurs because multiple requests can pass the initial check before the report is marked as processed, allowing more than one token to be generated.


![alt text](image-2.png)


Script for Mutliple Token Request to be Sent for Investigation Report



**Question:** What type of vulnerability can happen when multiple requests interact with the same resource at nearly the same time?

**Answer:** Race Condition

**Question:** What makes a race condition possible when several requests reach the same resource before the backend updates its state?

**Answer:** Timing

**Question** How many investigation tokens should one report generate?

**Answer:** One

**Question:** What HTTP method is used to issue the token?

**Answer** Post

**Question:** Is the AI classifier the root cause of this vulnerability (yea/nay)?

**Answer:** Nay

**Question:** What flag is revealed after you generate multiple investigation tokens for the same report?

**Answer:** THM{one_token_too_many}






```python
import concurrent.futures
import requests

URL = "http://10.48.182.25/api/reports/12/issue-token"

def issue_token():
    response = requests.post(URL)
    return response.json()

with concurrent.futures.ThreadPoolExecutor(max_workers=10) as executor:
    results = list(executor.map(lambda _: issue_token(), range(10)))

for result in results:
    print(result)

```

![alt text](image-3.png)
