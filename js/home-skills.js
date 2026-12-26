/* =========================================================
   HOME PAGE SKILLS — rendered from window.SKILLS_CONFIG (js/skills-data.js)
   Each skill card uses the same ICON artwork as js/skills.js.
   ========================================================= */
(function () {
    const SKILLS = (window.SKILLS_CONFIG && window.SKILLS_CONFIG.skills) || [];
    if (!SKILLS.length) { console.warn('[home-skills] no data in SKILLS_CONFIG'); return; }

    const ICONS = {
        code:    '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/>',
        network: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5v4M12 11.5l-5.5 5.5M12 11.5l5.5 5.5"/>',
        shield:  '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5l8-3z"/><path d="M9 12l2 2 4-4"/>',
        wrench:  '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.6-.6-2.6z"/>',
        layers:  '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
        chat:    '<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/>'
    };

    const grid = document.querySelector('.skills-grid');
    if (!grid) return;

    grid.replaceChildren();
    // Set dynamic columns: 3 for 6 or fewer, 4 for 7-8+
    const cols = SKILLS.length > 6 ? 4 : 3;
    grid.style.setProperty('--cols', cols);

    SKILLS.forEach((sk, idx) => {
        const card = document.createElement('div');
        card.className = 'skill-card skill-' + (idx + 1);
        const head = document.createElement('div');
        head.className = 'skill-head';
        const icon = document.createElement('span');
        icon.className = 'skill-icon';
        // Only local, fixed SVG artwork enters the HTML parser.
        const artwork = Object.hasOwn(ICONS, sk.mark) ? ICONS[sk.mark] : ICONS.code;
        icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + artwork + '</svg>';
        const title = document.createElement('h3');
        title.textContent = sk.title;
        head.append(icon, title);
        const tags = document.createElement('div');
        tags.className = 'skill-tags';
        sk.skills.forEach(skill => {
            const tag = document.createElement('span');
            tag.textContent = skill;
            tags.appendChild(tag);
        });
        card.append(head, tags);
        grid.appendChild(card);
    });
})();
