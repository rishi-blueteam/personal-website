# Unwrap the Evidence

![alt text](image-12.png)

The lights are out across Wareville. The GET Bandits have cut the power, and McSkidy's SOC hall is running on a dying backup generator. In the dark, she manages to recover a single file the bandits left behind on a machine at the power grid, but it is damaged, and nothing will open it.

That file is the only lead. Hidden inside it is the intel McSkidy needs to strike back and switch the town's power back on. Your job, as her last line of defence, is to bring that file back to life and pull out every secret it is hiding.

This is digital forensics: the art of examining a file the way a detective examines a crime scene, looking for what was left behind, what was hidden, and what it can tell us about what happened.

## Learning Objectives

- Understand how a computer really identifies a file, and why a file can appear "broken"
- Repair a corrupted file by hand and open it
- Read the hidden information a file remembers about itself
- Uncover and extract data secretly hidden inside a file


### Bring Evidence to Life

When attackers want to hide what a file contains, one of the simplest and most effective things they can do is deliberately corrupt it. A corrupted file refuses to open, and to a casual observer it looks like useless junk. But a forensic investigator knows that the data is usually still intact, and that a corrupted file can often be repaired and read. There are several ways an attacker can corrupt a file. They might tamper with bytes deep inside it, or they might damage the magic bytes at the very start. In this task, we will focus on the second and most common case. To understand it, we first need to understand how a computer decides what a file actually is.



![alt text](image.png)


Here is something that surprises most people: the name of a file, including its extension like .jpg, is really just a label, and anyone can rename it. Different systems decide what a file is in different ways, and forensic tools in particular look inside the file rather than trusting its name. What they read are the very first few bytes of the file, a hidden signature called the magic bytes (sometimes called a "file signature"). Every file type begins with its own unique signature, and this is what lets an investigator identify a file no matter what its name says.


The attacker's trick is now clear. If you damage those first few bytes, every program checks the signature, fails to recognise it, and refuses to open the file, even though all the real data inside is perfectly intact. The investigator's job is to work out what the file really is and restore that signature.


**Question:** When you first run the file command on the evidence (before repairing it), what does the system report the file type as?

**Answer:** Data

![alt text](image-1.png)

**Question:** What type of file is the evidence?

**Answer:** JPEG


![alt text](image-2.png)

So we have to switch to the original method to find the file, using the HEX...

![alt text](image-3.png)

**Question:** What is the full magic byte signature (in hex) you restored to revive the evidence file?

**Answer:** FF D8 FF

![alt text](image-4.png)

**Question:** What did the bandits name this operation?

**Answer:** Operation-Blackout

![alt text](image-5.png)


### What the File Remembers

Repairing a file is only the beginning. A file quietly records a great deal of information about itself, and a forensic investigator knows to look for it. For a photograph, this can include the exact moment it was taken, the device that took it, and sometimes even the location where it was captured. Attackers and careless users alike often forget that this information is riding along inside their files, and it has cracked many real investigations.

![alt text](image-6.png)


**This hidden information is called metadata**, which simply means data about data. For photos it is stored in a standard called EXIF (Exchangeable Image File Format), which cameras and phones automatically write into every picture.

**Question** What is the original date and time the grid_dump photo was taken? (Format: YYYY:MM:DD HH:MM:SS)

**Answer:** 2026:12:15 03:47:22

**Question:** Paste the GPS coordinates into a mapping service. Which city do they point to?

**Answer:** London

![alt text](image-7.png)

### The Bandit's Hidden Stash

Skilled attackers rarely leave important information sitting in the open. They hide it. One of their favourite techniques takes advantage of a simple fact: every file is really just a long stream of bytes, so readable notes, or even an entire second file, can be tucked away inside something as innocent as a photo. A casual glance would never find it. A curious forensic investigator, however, knows to look, and knows the tools that reveal what is hidden.

![alt text](image-8.png)


**Question:** What password did you find hidden inside the file?

**Answer:** bl4ck0ut
![alt text](image-9.png)

**Question:** According to the binwalk output, what type of file is hidden inside the image?

**Answer:** zip

![alt text](image-10.png)

**Question:** According to the recovered note, what is the IP address of the GET Bandits' control server?

**Answer:** 10.10.13.37

![alt text](image-11.png)

**Question:** According to the note, what must be disabled to restore the power?

**Answer:** grid lockout