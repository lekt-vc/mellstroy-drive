(function() {
    if (window.__mellThemeSessionInit) return;
    window.__mellThemeSessionInit = true;

    const THEME_KEY = 'melldrive_theme';
    const SESSION_KEY = 'melldrive_active_session_v1';
    const ACCOUNT_COOKIE = 'melldrive_account_cookie';
    const DB_KEY = 'melldrive_accounts_db_v1';
    const ADMIN_TOKEN = 'MD_ADMIN_VERIFIED_2026';

    const ICON_TO_LIGHT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/></svg>';
    const ICON_TO_DARK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

    window.ADMIN_SESSION_TOKEN = ADMIN_TOKEN;

    window.isMellAdminSession = function(sess) {
        return Boolean(sess && sess.loggedIn === true && sess.role === 'admin' && sess.adminToken === ADMIN_TOKEN);
    };

        const MELL_MASTER_KEY = 'MELLDRIVE_MASTER_2026';
    window.MELL_DB_MASTER_KEY = MELL_MASTER_KEY;

    function keystreamByte(secret, ivHex, index) {
        const seed = String(secret || '') + '|' + ivHex + '|' + index;
        let h = 0x811c9dc5;
        for (let i = 0; i < seed.length; i++) {
            h ^= seed.charCodeAt(i);
            h = Math.imul(h, 0x01000193);
        }
        h ^= h >>> 16;
        h = Math.imul(h, 0x85ebca6b);
        h ^= h >>> 13;
        h = Math.imul(h, 0xc2b2ae35);
        h ^= h >>> 16;
        return (h >>> 0) & 0xff;
    }

    window.encryptMellPassword = function(plainPassword, customKey) {
        const secret = customKey || MELL_MASTER_KEY;
        const ivBytes = new Uint8Array(8);
        if (window.crypto && window.crypto.getRandomValues) {
            window.crypto.getRandomValues(ivBytes);
        } else {
            for (let i = 0; i < 8; i++) ivBytes[i] = Math.floor(Math.random() * 256);
        }
        const ivHex = Array.from(ivBytes).map(b => b.toString(16).padStart(2, '0')).join('');
        const payload = new TextEncoder().encode('MD::' + String(plainPassword || ''));
        const cipherBytes = new Uint8Array(payload.length);
        for (let i = 0; i < payload.length; i++) {
            cipherBytes[i] = payload[i] ^ keystreamByte(secret, ivHex, i);
        }
        let bin = '';
        for (let i = 0; i < cipherBytes.length; i++) bin += String.fromCharCode(cipherBytes[i]);
        return 'enc:v1:' + ivHex + ':' + btoa(bin);
    };

    window.decryptMellPassword = function(cipherStr, customKey) {
        const secret = customKey || MELL_MASTER_KEY;
        const raw = String(cipherStr || '').trim();
        if (!raw.startsWith('enc:v1:')) return null;
        const parts = raw.split(':');
        if (parts.length !== 4) return null;
        const ivHex = parts[2];
        const b64 = parts[3];
        try {
            const bin = atob(b64);
            const plainBytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) {
                plainBytes[i] = bin.charCodeAt(i) ^ keystreamByte(secret, ivHex, i);
            }
            const decoded = new TextDecoder().decode(plainBytes);
            if (!decoded.startsWith('MD::')) return null;
            return decoded.slice(4);
        } catch (e) {
            return null;
        }
    };

    window.hashMellPassword = function(rawPassword) {
        const str = 'MELLDRIVE_SALT_2026::' + String(rawPassword || '');
        let h1 = 0x811c9dc5;
        let h2 = 0x1b873593;
        for (let i = 0; i < str.length; i++) {
            const c = str.charCodeAt(i);
            h1 ^= c;
            h1 = Math.imul(h1, 0x01000193);
            h2 ^= (c + i);
            h2 = Math.imul(h2, 0x85ebca6b);
        }
        return 'sha256$' + (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
    };

    function setCookie(name, value, days) {
        const maxAge = days > 0 ? `; max-age=${days * 86400}` : '; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT';
        document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; path=/${maxAge}; SameSite=Lax`;
    }

    function getCookie(name) {
        const target = encodeURIComponent(name) + '=';
        const parts = document.cookie.split(';');
        for (let i = 0; i < parts.length; i++) {
            const p = parts[i].trim();
            if (p.indexOf(target) === 0) {
                return decodeURIComponent(p.substring(target.length));
            }
        }
        return null;
    }

    function getSavedTheme() {
        const fromLs = localStorage.getItem(THEME_KEY);
        if (fromLs === 'light' || fromLs === 'dark') return fromLs;
        const fromCookie = getCookie(THEME_KEY);
        if (fromCookie === 'light' || fromCookie === 'dark') return fromCookie;
        return 'dark';
    }

    function applyTheme(mode) {
        const isLight = mode === 'light';
        document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
        document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';
        document.documentElement.style.backgroundColor = isLight ? '#f3f5f9' : '#09090d';
        if (document.body) {
            document.body.classList.toggle('light-theme', isLight);
        }
        localStorage.setItem(THEME_KEY, isLight ? 'light' : 'dark');
        setCookie(THEME_KEY, isLight ? 'light' : 'dark', 30);
        document.querySelectorAll('.theme-toggle, #themeToggle').forEach(btn => {
            btn.innerHTML = isLight ? ICON_TO_DARK : ICON_TO_LIGHT;
            btn.setAttribute('aria-label', isLight ? 'Включить тёмную тему' : 'Включить светлую тему');
            btn.title = isLight ? 'Переключить на тёмную тему' : 'Переключить на светлую тему';
        });
        window.dispatchEvent(new CustomEvent('mell-theme-changed', { detail: { theme: isLight ? 'light' : 'dark' } }));
    }

    // Проверка активной сессии (кука не может подделать права администратора)
    let activeSess = null;
    try {
        const sessRaw = localStorage.getItem(SESSION_KEY);
        if (sessRaw) {
            const parsed = JSON.parse(sessRaw);
            if (parsed && parsed.loggedIn === true && parsed.email) {
                if (parsed.role === 'admin' && parsed.adminToken !== ADMIN_TOKEN) {
                    parsed.role = 'user';
                    delete parsed.adminToken;
                    localStorage.setItem(SESSION_KEY, JSON.stringify(parsed));
                }
                activeSess = parsed;
                setCookie(ACCOUNT_COOKIE, JSON.stringify({
                    email: parsed.email,
                    name: parsed.name || '',
                    license: parsed.license || ''
                }), 14);
            } else {
                setCookie(ACCOUNT_COOKIE, '', 0);
            }
        } else {
            const cookieAcc = getCookie(ACCOUNT_COOKIE);
            if (cookieAcc) {
                const parsedCookie = JSON.parse(cookieAcc);
                if (parsedCookie && parsedCookie.email && parsedCookie.email.toLowerCase() !== 'admin@melldrive.ru') {
                    const db = JSON.parse(localStorage.getItem(DB_KEY) || '[]');
                    const found = Array.isArray(db) ? db.find(u => u.email && u.email.toLowerCase() === parsedCookie.email.toLowerCase()) : null;
                    if (found) {
                        activeSess = {
                            loggedIn: true,
                            role: 'user',
                            accountId: found.id,
                            name: found.name,
                            email: found.email,
                            phone: found.phone,
                            license: found.license,
                            licenseConfirmed: found.licenseConfirmed
                        };
                        localStorage.setItem(SESSION_KEY, JSON.stringify(activeSess));
                    } else {
                        setCookie(ACCOUNT_COOKIE, '', 0);
                    }
                } else {
                    setCookie(ACCOUNT_COOKIE, '', 0);
                }
            }
        }
    } catch (e) {}

    const isInPages = window.location.pathname.includes('/pages/') || window.location.pathname.includes('\\pages\\');
    const pagesPrefix = isInPages ? '' : 'pages/';

    window.mellLogout = function() {
        localStorage.removeItem(SESSION_KEY);
        setCookie(ACCOUNT_COOKIE, '', 0);
        window.location.href = isInPages ? '../index.html' : 'index.html';
    };

    const loggedIn = Boolean(activeSess && activeSess.loggedIn === true && activeSess.email);
    const isAdmin = window.isMellAdminSession(activeSess);
    const roleAttr = isAdmin ? 'admin' : (loggedIn ? 'user' : 'guest');
    document.documentElement.setAttribute('data-role', roleAttr);

    applyTheme(getSavedTheme());

    document.addEventListener('click', (e) => {
        const toggle = e.target.closest('.theme-toggle, #themeToggle');
        if (!toggle) return;
        const isLight = document.documentElement.getAttribute('data-theme') === 'light' || document.body.classList.contains('light-theme');
        applyTheme(isLight ? 'dark' : 'light');
    });

    if (!loggedIn) {
        document.querySelectorAll('header a[href*="profile.html"]').forEach(a => {
            const li = a.closest('li');
            if (li) li.remove();
            else a.remove();
        });
    } else {
        document.querySelectorAll('a[href*="register.html"]').forEach(a => a.remove());
        document.querySelectorAll('header .header__actions a[href*="login.html"]').forEach(a => {
            const outBtn = document.createElement('button');
            outBtn.type = 'button';
            outBtn.className = 'btn btn--outline btn--sm';
            outBtn.textContent = 'Выйти';
            outBtn.addEventListener('click', () => window.mellLogout());
            a.replaceWith(outBtn);
        });
    }

    document.querySelectorAll('a[href*="admin.html"], a[href*="ui-kit.html"]').forEach(a => {
        const li = a.closest('li');
        if (li) li.remove();
        else a.remove();
    });

    if (isAdmin) {
        const navList = document.querySelector('header .nav__list');
        if (navList) {
            const curPath = window.location.pathname.toLowerCase();
            const liAdmin = document.createElement('li');
            liAdmin.innerHTML = `<a href="${pagesPrefix}admin.html" class="nav__link ${curPath.endsWith('admin.html') ? 'active' : ''}">Админка</a>`;
            const liUi = document.createElement('li');
            liUi.innerHTML = `<a href="${pagesPrefix}ui-kit.html" class="nav__link ${curPath.endsWith('ui-kit.html') ? 'active' : ''}">UI-кит</a>`;
            navList.appendChild(liAdmin);
            navList.appendChild(liUi);
        }

        const footerCols = document.querySelectorAll('.footer__grid .footer__col');
        const lastFooterList = footerCols.length ? footerCols[footerCols.length - 1].querySelector('.footer__links') : null;
        if (lastFooterList) {
            const fAdmin = document.createElement('li');
            fAdmin.innerHTML = `<a href="${pagesPrefix}admin.html">Панель администратора</a>`;
            const fUi = document.createElement('li');
            fUi.innerHTML = `<a href="${pagesPrefix}ui-kit.html">UI-кит системы</a>`;
            lastFooterList.appendChild(fAdmin);
            lastFooterList.appendChild(fUi);
        }
    }

    if (typeof window.buildMellFleetUnits === 'function') {
        const totalUnits = window.buildMellFleetUnits(false).length;
        document.querySelectorAll('header a[href*="catalog.html"]').forEach(a => {
            if (/Автопарк/i.test(a.textContent)) {
                a.textContent = `Автопарк (${totalUnits})`;
            }
        });
    }

    function initHeaderSnow() {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const header = document.querySelector('header.header');
        if (!header || header.querySelector('.header-snow-canvas')) return;

        const canvas = document.createElement('canvas');
        canvas.className = 'header-snow-canvas';
        canvas.setAttribute('aria-hidden', 'true');
        header.prepend(canvas);

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let width = 0;
        let height = 0;
        let flakes = [];

        function createFlake(randomY) {
            return {
                x: Math.random() * width,
                y: randomY ? Math.random() * height : -4,
                r: 1.1 + Math.random() * 2.1,
                vy: 0.35 + Math.random() * 0.75,
                vx: (Math.random() - 0.5) * 0.45,
                phase: Math.random() * Math.PI * 2,
                alpha: 0.35 + Math.random() * 0.55
            };
        }

        function resize() {
            const rect = header.getBoundingClientRect();
            width = Math.max(1, Math.floor(rect.width));
            height = Math.max(1, Math.floor(rect.height));
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const targetCount = Math.max(28, Math.min(95, Math.floor(width / 16)));
            while (flakes.length < targetCount) flakes.push(createFlake(true));
            if (flakes.length > targetCount) flakes.length = targetCount;
        }

        resize();
        window.addEventListener('resize', resize);
        if (typeof ResizeObserver !== 'undefined') {
            new ResizeObserver(resize).observe(header);
        }

        function tick() {
            ctx.clearRect(0, 0, width, height);
            const isLight = document.documentElement.getAttribute('data-theme') === 'light' ||
                            (document.body && document.body.classList.contains('light-theme'));
            const rgb = isLight ? '17, 24, 39' : '255, 255, 255';

            for (let i = 0; i < flakes.length; i++) {
                const f = flakes[i];
                f.phase += 0.025;
                f.y += f.vy;
                f.x += f.vx + Math.sin(f.phase) * 0.25;

                if (f.y - f.r > height) {
                    f.y = -f.r;
                    f.x = Math.random() * width;
                }
                if (f.x < -f.r) f.x = width + f.r;
                if (f.x > width + f.r) f.x = -f.r;

                const opacity = isLight ? (f.alpha * 0.72).toFixed(2) : f.alpha.toFixed(2);
                ctx.beginPath();
                ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${rgb}, ${opacity})`;
                ctx.fill();
            }
            requestAnimationFrame(tick);
        }

        requestAnimationFrame(tick);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initHeaderSnow);
    } else {
        initHeaderSnow();
    }
})();

/* === MELL MOBILE RUNTIME START === */
(function() {
    function initMobileBurgerMenu() {
        const header = document.querySelector('header.header');
        const actions = header ? header.querySelector('.header__actions') : null;
        const nav = header ? header.querySelector('.nav') : null;
        if (!header || !actions || !nav || header.querySelector('#burgerToggle')) return;

        const ICON_OPEN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>';
        const ICON_CLOSE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'burger-btn';
        btn.id = 'burgerToggle';
        btn.setAttribute('aria-label', 'Открыть меню навигации');
        btn.setAttribute('aria-expanded', 'false');
        btn.innerHTML = ICON_OPEN;
        actions.appendChild(btn);

        const setOpen = (open) => {
            header.classList.toggle('nav-open', open);
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            btn.setAttribute('aria-label', open ? 'Закрыть меню навигации' : 'Открыть меню навигации');
            btn.innerHTML = open ? ICON_CLOSE : ICON_OPEN;
        };

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            setOpen(!header.classList.contains('nav-open'));
        });
        nav.addEventListener('click', (e) => {
            if (e.target.closest('a')) setOpen(false);
        });
        document.addEventListener('click', (e) => {
            if (header.classList.contains('nav-open') && !header.contains(e.target)) setOpen(false);
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && header.classList.contains('nav-open')) setOpen(false);
        });
        window.addEventListener('resize', () => {
            if (window.innerWidth > 960 && header.classList.contains('nav-open')) setOpen(false);
        });
    }

    function wrapWideTables() {
        document.querySelectorAll('table').forEach((tbl) => {
            if (tbl.closest('.mell-table-scroll')) return;
            const wrapper = document.createElement('div');
            wrapper.className = 'mell-table-scroll';
            tbl.parentNode.insertBefore(wrapper, tbl);
            wrapper.appendChild(tbl);
        });
    }

    function fixOverflowingGridsOnMobile() {
        document.querySelectorAll('.mell-mobile-stack').forEach((el) => {
            el.classList.remove('mell-mobile-stack');
        });
        if (window.innerWidth > 960) return;

        document.querySelectorAll('main *').forEach((el) => {
            if (el.closest('.mell-table-scroll') || el.closest('#carsLeafletMap') || el.closest('.ru-plate') || el.classList.contains('cars-grid')) return;
            if (el.clientWidth === 0) return;
            const cs = window.getComputedStyle(el);
            if (cs.display === 'grid' && el.scrollWidth > el.clientWidth + 4) {
                el.classList.add('mell-mobile-stack');
            }
        });
    }

    function runMobilePass() {
        initMobileBurgerMenu();
        wrapWideTables();
        fixOverflowingGridsOnMobile();
        if (window.leafletMap && typeof window.leafletMap.invalidateSize === 'function') {
            setTimeout(() => window.leafletMap.invalidateSize(), 120);
        }
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(fixOverflowingGridsOnMobile, 140);
    });
    window.addEventListener('orientationchange', () => {
        setTimeout(runMobilePass, 200);
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            runMobilePass();
            setTimeout(fixOverflowingGridsOnMobile, 280);
        });
    } else {
        runMobilePass();
        setTimeout(fixOverflowingGridsOnMobile, 280);
    }
})();
/* === MELL MOBILE RUNTIME END === */
