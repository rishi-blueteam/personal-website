# Who Turned Out the Lights?

![alt text](image-7.png)

The lights are out across Wareville. From her window, McSkidy can see the whole town gone dark, every house, the Gazette, the harbour, all of it. Only one building still glows: her own SOC hall, humming along on a generator with a fuel gauge she does not want to look at too closely.

The GET Bandits cut the power. They think the dark hides them. It does not.

Just before the town went black, McSkidy's SOC did one last useful thing. It recorded. Every message that crossed the network in those final minutes got saved to a file, a packet capture, sitting on the desktop in front of her right now.

"If I can read what they sent," she says, pulling the file up on the one monitor still lit, "I can find out where they're hiding."

Taped to the side of that monitor is a coffee-stained sticky note, something she scribbled to herself during training and never got round to throwing away. http, "follow the stream", two lines that mean nothing to her yet. She almost peels it off and bins it in the recycling. Almost.

Little does she know, that grubby sticky note is exactly what she is about to need.

Our job in this room is to sit next to McSkidy and do what she is about to do: open that capture, work out how the GET Bandits switched off the town, and follow the trail back to wherever they are operating from. Everything here happens in a graphical tool called Wireshark. There is no command line, no scripting, just clicking, filtering, and reading.


## Learning Objectives 

- Explain what a packet is and what a packet capture actually contains
- Open a capture in Wireshark and read the packet list
- Use a display filter to cut a busy capture down to only the traffic that matters
- Follow a single conversation to read exactly what was sent, including login credentials the moment Wireshark decodes them for us
- Spot an attacker's signature repeated across many packets


### What is a Network Traffic

- Every time one computer sends data to another, that data gets broken up and wrapped into small chunks called packets. Think of a packet as an envelope. It has a "from" address, a "to" address, and a small amount of content inside. A single web page might be far too big to fit in one envelope, so it gets split across dozens or hundreds of packets, each one sent separately and reassembled at the other end.


- Every device on a network has an IP address, a set of numbers that acts like a postal address. An IP address looks something like 10.87.45.2. When a packet travels from one computer to another, it carries a source IP address (who sent it) and a destination IP address (who it was sent to).

- Computers do not just send raw data at each other; they agree on a shared language first, called a protocol. Below are a few common network protocols, including HTTP and TCP, which we will encounter directly in this room:

![alt text](image.png)



**Question** What do we call a single "envelope" of data sent across a network?

**Answer:** Packet


**Question:** What piece of information acts like the "from" and "to" address on that envelope?

**Answer:** IP Address

**Question:** What is the name for a saved recording of network traffic? (Four-letter term)

**Answer:** PCAP

-----


### Introduction to Wireshark

Wireshark is a free tool that opens a packet capture and lays out every single packet in a list we can actually read. It looks intimidating the first time we open it - rows of numbers and unfamiliar words, but we only need a handful of ideas to get comfortable, and we will practise all of them on a small, harmless file before we go anywhere near the blackout.


**Question:** Which display filter shows only web (website) traffic?

**Answer:** HTTP

**Question:** In the packet list, which column tells us which computer a packet was sent to?

**Answer:** Destination

**Question:** Using Follow HTTP Stream on the training file, what single word appears in the page title?

**Answer:** Welcome

**Question:** The staff login page rejects one request and accepts the next. What credentials does the accepted request use to log in?

**Answer:** townhall:gingerbread


![alt text](image-1.png)
 

-----

### Practical : Catching the Bandits


**Question:** What is the User Agent attacker using on their requests?

**Answer:** GET-Bandits/1.0

![alt text](image-3.png)


**Question:** What page did the attacker request to cut the power?

**Answer:** /admin/blackout

![alt text](image-4.png)
 

**Question:** What credentials did the attacker use to log into the Wareville Power Grid admin page?

**Answer:** gridops:black0ut

![alt text](image-5.png)


**Question:** Following the streams, what flag did you find?

**Answer:** THM{gr1d_g03s_d4rk_1n_w4r3v1ll3}

![alt text](image-6.png)


### Conclusion

Back in Wareville, McSkidy has what she needs. The repeated signature in the GET Bandits' traffic is now unmistakable, and on her one working monitor, the Power Grid's status finally flickers from red toward green. The lights are not back on yet, but for the first time since the blackout began, she has a lead she can act on.

