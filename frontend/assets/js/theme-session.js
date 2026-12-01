(function() {
    if (window.__mellThemeSessionInit) return;
    window.__mellThemeSessionInit = true;

    const THEME_KEY = 'melldrive_theme';
    const SESSION_KEY = 'melldrive_active_session_v1';
    const ACCOUNT_COOKIE = 'melldrive_account_cookie';
    const DB_KEY = 'melldrive_accounts_db_v1';

    const ICON_TO_LIGHT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/></svg>';
    const ICON_TO_DARK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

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

    let activeSess = null;
    try {
        const sessRaw = localStorage.getItem(SESSION_KEY);
        if (sessRaw) {
            const parsed = JSON.parse(sessRaw);
            if (parsed && parsed.loggedIn === true && parsed.email) {
                activeSess = parsed;
                setCookie(ACCOUNT_COOKIE, JSON.stringify({
                    email: parsed.email,
                    name: parsed.name || '',
                    role: parsed.role || 'user',
                    license: parsed.license || ''
                }), 14);
            } else {
                setCookie(ACCOUNT_COOKIE, '', 0);
            }
        } else {
            const cookieAcc = getCookie(ACCOUNT_COOKIE);
            if (cookieAcc) {
                const parsedCookie = JSON.parse(cookieAcc);
                if (parsedCookie && parsedCookie.email) {
                    if (parsedCookie.email.toLowerCase() === 'admin@melldrive.ru') {
                        activeSess = {
                            loggedIn: true,
                            role: 'admin',
                            accountId: 'admin-1',
                            name: 'Администратор MELLDRIVE',
                            email: 'admin@melldrive.ru',
                            phone: '+7 (800) 555-35-35',
                            license: '7700000001',
                            licenseConfirmed: true
                        };
                        localStorage.setItem(SESSION_KEY, JSON.stringify(activeSess));
                    } else {
                        const db = JSON.parse(localStorage.getItem(DB_KEY) || '[]');
                        const found = Array.isArray(db) ? db.find(u => u.email === parsedCookie.email) : null;
                        if (found) {
                            activeSess = {
                                loggedIn: true,
                                role: found.role || 'user',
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
                    }
                }
            }
        }
    } catch (e) {}

    const isInPages = window.location.pathname.includes('/pages/') || window.location.pathname.includes('\\pages\\');
    const pagesPrefix = isInPages ? '' : 'pages/';

    window.mellLogout = function() {
        localStorage.removeItem(SESSION_KEY);
        localStorage.removeItem('melldrive_admin_session_v1');
        setCookie(ACCOUNT_COOKIE, '', 0);
        window.location.href = isInPages ? '../index.html' : 'index.html';
    };

    const loggedIn = Boolean(activeSess && activeSess.loggedIn === true && activeSess.email);
    const isAdmin = Boolean(loggedIn && (activeSess.role === 'admin' || activeSess.email.toLowerCase() === 'admin@melldrive.ru'));
    const roleAttr = isAdmin ? 'admin' : (loggedIn ? 'user' : 'guest');
    document.documentElement.setAttribute('data-role', roleAttr);

    applyTheme(getSavedTheme());

    const headerActions = document.querySelector('header .header__actions');
    if (headerActions && !headerActions.querySelector('.theme-toggle')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-toggle';
        btn.id = 'themeToggle';
        headerActions.prepend(btn);
        applyTheme(getSavedTheme());
    }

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

    // Строго удаляем все статические ссылки на админку и UI-кит и добавляем их ТОЛЬКО для админа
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

    // Падающий снег в шапке
    function initHeaderSnow() {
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
