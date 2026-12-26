# Behind Every Door

![alt text](image-5.png)

McSkidy has been watching the GET Bandits' pattern for a few days now. Every target so far has had one thing in common: a website. Echo and Techo don't kick down doors; they click around websites until they find the one door nobody remembered to lock.

Their next target looks like it's The Wareville Gazette, the town's local newspaper site. Before the bandits get there first, McSkidy wants to check the Gazette's website herself and see what's hiding behind the homepage.

She's brought you into her SOC hall to help. Today, you're learning the trick the bandits use to find pages that were never supposed to be found.

## Learning Objectives

By the end of today, you'll be able to:

- Explain what a "hidden" web page or folder actually is
- Understand what directory brute-forcing means
- Use a real brute-forcing tool to discover hidden pages on a website
- Find an exposed configuration file and use it to log into an admin panel


### What is a Hidden Folder

Think about the last time you organized a filing cabinet, or a phone full of photo albums. You don't dump everything into one giant pile; you sort things into folders. One folder for "Holiday Photos," another for "Bills," another for "Recipes." Inside each folder, there are individual files.

A website works the same way behind the scenes. The homepage you see is just one file. Click "About Us" or "Contact," and you're really just opening a different folder on the same web server, the same way you'd open a different folder on your own computer.


**How do you find a Door with no Sign?**

You could try guessing addresses one at a time, like /admin, /staff, /backup, typing each one into your browser and seeing what happens. That works, but it takes forever if you want to try a few thousand guesses.

This is the trick the GET Bandits use, and it has a name: directory brute-forcing. Instead of guessing one folder name at a time, you use a tool that automatically tries thousands of common names in seconds and tells you which ones exist.

Picture handing a friend a list of the thousand most common closet names schools use, then having them run down the hallway and try every door on the list for you. Most doors won't open. You only care about the ones that do.

**Question:** What do we call it when a tool automatically tries thousands of possible folder or file names on a website to find ones the developer didn't link publicly?

**Answer:** Directory Brute-Forcing

------

### Brute Forcing the Wareville Gazette

As discussed in Task 1, open http://10.48.145.119 in your browser. You'll see the Gazette's homepage: news articles, a search bar, nothing unusual. There's no link anywhere to a login page or an admin panel. As far as a normal visitor can tell, none exists.

![alt text](image.png)

McSkidy isn't convinced. Every site like this needs some way for staff to publish articles. That means a hidden door exists somewhere. We have to find it.

```
gobuster dir -u http://10.48.145.119 -w /usr/share/wordlists/dirb/common.txt -x env

```

![alt text](image-1.png)

**Question:** What is the path of the hidden admin panel that Gobuster discovered?

**Answer:** /admin

![alt text](image-2.png)

**Question** What is the admin password disclosed in the config.env file?

**Answer:** Gazette2026!

![alt text](image-4.png)

**Question** What is the flag?

**Answer:** THM{WEBSITE_HACKED001}

![alt text](image-3.png)


