# /Home Alone

![alt text](image-1.png)

With Wareville deserted, McSkidy has spent the last few hours doing the least glamorous job in cybersecurity: an inventory. If she's going to defend this town alone, she needs to know exactly what's plugged in, what's running, and what can be weaponized. One machine at a time, she's been walking the Wareville Data Centre, cataloguing everything into her SOC inventory.

Most of it was exactly what she'd expect. But then she spots something tucked in the back corner: an old test machine, dusty, quiet, clearly not touched in a long time. She still has the login for it, from... whenever this was. She can't quite remember.

## Learning Objectives


- Move around a Linux file system
- Read the contents of a file from the terminal
- Check basic system information
- Investigate a running service

### Old Ghosts

**Common linux commands to be known**

We go through some of linux common commands which are very much handy. 

uptime -p


We have to first switch to the directory to find the ghost hence: 

```
cd /var/www
pwd (Ensure you are in the www directory as of now)
cat call-ecto1.sh
```

**Question:** What is the secret revealed in the script file?

**Answer** THM{m3rry_chr1stm4s_mcsk1dy}

![alt text](image.png)



