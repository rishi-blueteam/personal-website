/* =========================================================
   SKILLS DATA  (edit via the hidden admin console)

   This file is managed by the admin console. The shape of
   each skill object is:
     title      card heading
     desc       short description under the title
     skills[]   the blue pills
     icon       tile icon (top-left)      -> one of the names in ICONS (see js/skills.js)
     mark       faint corner icon          -> one of the names in ICONS
     link       where "View Evidence" goes
     linkLabel  text of that link

   Add / remove / reorder by editing the "skills" list.
   ========================================================= */
window.SKILLS_CONFIG = {
    skills: [
        { title: "Programming Languages", desc: "Building automation, analysis tools and scripts.",
          skills: ["Python", "PowerShell", "SQL", "KQL", "HTML & CSS"],
          icon: "code", mark: "code", link: "blogs.html", linkLabel: "View Projects" },
        { title: "Network Security", desc: "Analyzing and securing networks.",
          skills: ["WIPS", "Network Traffic Analysis", "Packet Analysis", "TCP/IP", "Firewall", "IPS/IDS", "VPN"],
          icon: "network", mark: "network", link: "blogs.html", linkLabel: "View Evidence" },
        { title: "SOC Operations", desc: "Detecting, investigating and responding to threats.",
          skills: ["Security Alert Analysis", "Log Analysis", "Incident Escalation", "Threat Detection", "SIEM"],
          icon: "shield", mark: "radar", link: "blogs.html", linkLabel: "View Evidence" },
        { title: "Security Tools & SIEM Platforms", desc: "Tools used for threat detection and analysis.",
          skills: ["Wireshark", "Snort", "Tcpdump", "VirusTotal", "Wazuh", "Elastic Search", "Splunk", "Microsoft Sentinel"],
          icon: "wrench", mark: "monitor", link: "blogs.html", linkLabel: "View Evidence" },
        { title: "Cyber Frameworks", desc: "Following industry standards and frameworks.",
          skills: ["NIST", "Pyramid of Pain", "MITRE ATT&CK"],
          icon: "layers", mark: "columns", link: "blogs.html", linkLabel: "View Evidence" },
        { title: "Soft Skills", desc: "Collaborating, communicating and problem solving.",
          skills: ["Communication", "Critical Thinking", "SLA Management"],
          icon: "chat", mark: "people", link: "blogs.html", linkLabel: "View Evidence" }
    ]
};
