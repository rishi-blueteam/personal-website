# Home (Page) Alone

![alt text](image-2.png)

Home alone in an empty Wareville, McSkidy isn't ready to panic. Last week on Day 6, she used an LLM to investigate the email that sent Wareville away on holiday. Today, it's time to focus on the suspicious URL buried inside it. By taking it apart and learning how the website really works, we will uncover who was behind the phishing email and learn many things along the way.

## Learning Objectives

- Learn the building blocks of a web page: HTML, CSS, and JS
- Explore how the World Wide Web works behind the scenes
- Investigate the URL and get closer to uncovering the AoC mystery


### How a Web Page is Made

The email that tricked Wareville into leaving the town for "holidays" serves the dual purpose: to leave the town undefended and McSkidy home alone, and lure the town into clicking the link, https://tbfc-holiday-2026.thm/confirm. The attackers already disabled access there, but McSkidy was quick enough to save the copy in the TBFC office. Let's find out how it works and what's inside!

**Question** What language defines the structure of web pages and uses tags like <p>?

**Answer:** HTML

**Question** In the demo site (View Site → The Code — What the developer sees), what is the hex value of the page’s background (e.g., B2CD5)?

**Answer:**  #fdf6e3

![alt text](image.png)

**Question:** What language can be used for web page animation and interactivity?

**Answer:** javascript

----

### GET Bandits and Thier Sites

**Question:** What is the IP address of the malicious tbfc-holiday-2026.thm domain?

**Answer:** 10.10.87.42

![alt text](image-1.png)


**Question** What User-Agent header did the browser provide?

**Answer:** Mozilla/5.0

**Question** And what status code did the web server return?

**Answer:** 200



