# Casing the Joint

![alt text](image-8.png)

It's Week 3 of Advent of Cyber 2026, and Wareville is dark. Techo has seized the town's power grid control server and locked down access, cutting electricity to thousands of homes right before the holidays. McSkidy and Echo are done playing defence. It's time to hit back.

![alt text](image.png)


Before she can do anything, she needs to know what she's up against. The seized server is live on the network, and somewhere on it is a control channel — a hidden port the Bandits are using to maintain access to the grid. Find that channel and you've found the way back in. This room is step one of McSkidy's offensive: casing the joint.

You're running McSkidy's recon. Let's map the grid.


## Learning Objectives

- Run a basic TCP port scan with nmap and interpret the results
- Use -p- to scan all 65535 TCP ports
- Detect service names and version strings with -sV
- Grab a raw service banner using netcat (nc)
- Run a UDP scan with nmap -sU and understand why it behaves differently
- Perform a port knock sequence to open a gated TCP port


### A Knock Before Christmas

Port scanning is the art of finding out which doors on a target machine are open and what's listening behind them. Think of it as an apartment building. You can knock on each door and, if you get an answer, it means someone is home, i.e. the port is open.

 Nmap (Network Mapper) is the industry-standard tool for this. It sends packets to each port and watches for responses that indicate whether a port is open, closed, or filtered.

When McSkidy cases a target, she works through the ports methodically:

1. Discovery of Open Ports

![alt text](image-1.png)


2. Reading the Operations Dashboard

![alt text](image-2.png)





![alt text](image-3.png)





3. Service and Version Detection on Port 8080


![alt text](image-4.png)

4. Banner Grabbing Port 3000 with Netcat

![alt text](image-6.png)


5. UDP Scanning the Grid Relay Beacon (Port 40311)

![alt text](image-5.png)

6. Port Knocking to Open Port 1225

```
Starting Nmap 7.94SVN ( https://nmap.org ) at 2026-12-20 16:09 UTC
Nmap scan report for 10.48.166.16
Host is up (0.00039s latency).

PORT   STATE  SERVICE
24/tcp closed priv-mail

Nmap done: 1 IP address (1 host up) scanned in 0.08 seconds
Starting Nmap 7.94SVN ( https://nmap.org ) at 2026-12-20 16:09 UTC
Nmap scan report for 10.48.166.16
Host is up (0.00042s latency).

PORT   STATE  SERVICE
12/tcp closed unknown

Nmap done: 1 IP address (1 host up) scanned in 0.09 seconds
Starting Nmap 7.94SVN ( https://nmap.org ) at 2026-12-20 16:09 UTC
Nmap scan report for 10.48.166.16
Host is up (0.00041s latency).

PORT     STATE  SERVICE
2026/tcp closed scrabble

Nmap done: 1 IP address (1 host up) scanned in 0.08 seconds

```

7. Connecting to Port 1225 — The Way In

![alt text](image-7.png)


**Question:** How many TCP ports were open on the initial nmap scan?

**Answer:** 4

**Question:** What version string does the service on port 8080 report?

**Answer:** 1.6.1

**Questions:** What flag does the Techo-relay service on port 3000 reveal in its banner?

**Answer:** THM{b4nd1t_c0mms_l3ak3d}

**Question:** What is the port-knock sequence broadcast by the Techo-relay on UDP 40311?

**Answer:** 24,12,2026

**Question:** Which TCP port opens after a successful knock?

**Answer:** 1225

**Question:** What is the final flag from the uncovered service?

**Answer:** THM{f0und_th3_w4y_1n}

-----

