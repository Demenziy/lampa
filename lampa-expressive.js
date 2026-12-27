(function () {
    'use strict';

    if (window.lampa_expressive_loaded) return;
    window.lampa_expressive_loaded = true;

    /* ==========================================================================
       1. CONSTANTS, STORAGE & SETTINGS
       ========================================================================== */
    var PREFIX = 'lexp_';
    var DEFAULT_FOLDERS = [
        { id: 'watch', name: 'Хочу посмотреть', items: [] },
        { id: 'loved', name: 'Любимое', items: [] },
        { id: 'series', name: 'Сериалы', items: [] }
    ];

    var DEFAULT_REZKA_PROXY = 'https://worker-patient-dream-26d8.bdvburik.workers.dev:8443/';

    var logoCache = {};
    var commentsCache = {};

    function getStorage(key, fallback) {
        try {
            return Lampa.Storage.get(key, fallback);
        } catch (e) {
            return fallback;
        }
    }

    function setStorage(key, value) {
        try {
            Lampa.Storage.set(key, value);
        } catch (e) {}
    }

    function getRezkaSettings() {
        var host = (getStorage('rezka_comment_host', 'https://rezka.ag') || 'https://rezka.ag')
            .trim()
            .replace(/\/+$/, '');
        var cookie = (getStorage('rezka_comment_cookie', '') || '').trim();
        var proxy = (getStorage('rezka_comment_proxy', DEFAULT_REZKA_PROXY) || DEFAULT_REZKA_PROXY).trim();
        if (proxy && proxy.charAt(proxy.length - 1) !== '/') proxy += '/';
        return { host: host, cookie: cookie, proxy: proxy };
    }

    function getFolders() {
        var folders = getStorage(PREFIX + 'fav_folders', null);
        if (!Array.isArray(folders) || !folders.length) {
            folders = JSON.parse(JSON.stringify(DEFAULT_FOLDERS));
            setStorage(PREFIX + 'fav_folders', folders);
        }
        return folders;
    }

    function saveFolders(folders) {
        setStorage(PREFIX + 'fav_folders', folders);
    }

    function normalizeCard(movie) {
        return {
            id: movie.id,
            title: movie.title || movie.name || 'Без названия',
            original_title: movie.original_title || movie.original_name || '',
            name: movie.name || '',
            poster_path: movie.poster_path || '',
            release_date: movie.release_date || movie.first_air_date || '',
            vote_average: movie.vote_average || 0,
            media_type: movie.name ? 'tv' : 'movie'
        };
    }

    function tmdbPoster(path, size) {
        if (!path) return '';
        var sz = size || 'w780';
        var url = 't/p/' + sz + (path.charAt(0) === '/' ? path : '/' + path);
        try {
            return Lampa.TMDB.image(url);
        } catch (e) {
            return 'https://image.tmdb.org/' + url;
        }
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function registerSettings() {
        try {
            Lampa.SettingsApi.addComponent({
                component: 'lampa_expressive',
                name: 'Expressive Mobile',
                icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="3"/><line x1="9" y1="18" x2="15" y2="18"/></svg>'
            });

            Lampa.SettingsApi.addParam({
                component: 'lampa_expressive',
                param: {
                    name: PREFIX + 'enabled',
                    type: 'trigger',
                    default: true
                },
                field: {
                    name: 'Мобильный интерфейс',
                    description: 'Включить Material 3 Expressive карточку и нижнюю навигацию'
                },
                onChange: function (val) {
                    document.body.classList.toggle('lexp-enabled', !!val);
                }
            });

            Lampa.SettingsApi.addParam({
                component: 'lampa_expressive',
                param: {
                    name: PREFIX + 'logo_mode',
                    type: 'select',
                    values: {
                        logo_only: 'Только логотип',
                        logo_and_text: 'Логотип и название'
                    },
                    default: 'logo_only'
                },
                field: {
                    name: 'Отображение логотипа TMDB',
                    description: 'Подменять заголовок официальным логотипом фильма'
                }
            });

            Lampa.SettingsApi.addParam({
                component: 'lampa_expressive',
                param: {
                    name: 'rezka_comment_host',
                    type: 'input',
                    placeholder: 'https://rezka.ag',
                    values: getStorage('rezka_comment_host', 'https://rezka.ag'),
                    default: 'https://rezka.ag'
                },
                field: {
                    name: 'HDRezka: зеркало',
                    description: 'Общий ключ с rezkacomment.js'
                },
                onChange: function (v) { setStorage('rezka_comment_host', v); }
            });

            Lampa.SettingsApi.addParam({
                component: 'lampa_expressive',
                param: {
                    name: 'rezka_comment_cookie',
                    type: 'input',
                    placeholder: 'cookie из браузера',
                    values: getStorage('rezka_comment_cookie', ''),
                    default: ''
                },
                field: {
                    name: 'HDRezka: Cookie',
                    description: 'Нужно для обхода защиты от ботов'
                },
                onChange: function (v) { setStorage('rezka_comment_cookie', v); }
            });

            Lampa.SettingsApi.addParam({
                component: 'lampa_expressive',
                param: {
                    name: 'rezka_comment_proxy',
                    type: 'input',
                    placeholder: DEFAULT_REZKA_PROXY,
                    values: getStorage('rezka_comment_proxy', DEFAULT_REZKA_PROXY),
                    default: DEFAULT_REZKA_PROXY
                },
                field: {
                    name: 'HDRezka: CORS прокси',
                    description: 'Cloudflare Worker со слешем на конце'
                },
                onChange: function (v) { setStorage('rezka_comment_proxy', v); }
            });
        } catch (e) {}
    }

    /* ==========================================================================
       2. MATERIAL 3 EXPRESSIVE STYLES (GPU-only animations, no heavy blur)
       ========================================================================== */
    function injectStyles() {
        if (document.getElementById('lexp-styles')) return;
        var css = `
:root {
    --lexp-bg: #0f0f14;
    --lexp-surface: #181820;
    --lexp-surface-hi: #22222d;
    --lexp-surface-top: #2c2c3a;
    --lexp-primary: #c9bdff;
    --lexp-primary-ink: #1e1640;
    --lexp-primary-container: #39305c;
    --lexp-on-container: #ece6ff;
    --lexp-ink: #f4f2f8;
    --lexp-ink-dim: #a9a4b8;
    --lexp-border: rgba(255, 255, 255, 0.08);
    --lexp-radius-xl: 28px;
    --lexp-radius-lg: 20px;
    --lexp-radius-pill: 999px;
    --lexp-ease: cubic-bezier(0.22, 1, 0.36, 1);
}

/* Global dark background to eliminate legacy beige/brown Lampa backdrop */
html,
body.lexp-enabled,
body.lexp-enabled .app,
body.lexp-enabled .wrap,
body.lexp-enabled .wrap__content,
body.lexp-enabled .activity,
body.lexp-enabled .activity__body,
body.lexp-enabled .scroll,
body.lexp-enabled .scroll__content,
body.lexp-enabled .scroll__body {
    background: var(--lexp-bg) !important;
    background-image: none !important;
    background-color: var(--lexp-bg) !important;
}
body.lexp-enabled .background,
body.lexp-enabled .background__one,
body.lexp-enabled .background__two,
body.lexp-enabled .background__mask {
    display: none !important;
    opacity: 0 !important;
    background: var(--lexp-bg) !important;
}

/* Hide TV/desktop chrome & legacy mobile navigation bar */
body.lexp-enabled .navigation-bar,
body.lexp-enabled .full-start__background,
body.lexp-enabled .view--torrent,
body.lexp-enabled .full-start__button.view--torrent,
body.lexp-enabled .full-descr,
body.lexp-enabled .full-persons {
    display: none !important;
}
body.lexp-enabled .full-start-new,
body.lexp-enabled .full-start {
    padding: 0 !important;
    margin: 0 !important;
    width: 100% !important;
    max-width: none !important;
    background: var(--lexp-bg) !important;
}
body.lexp-enabled .head__actions .open--search,
body.lexp-enabled .head__actions .open--settings {
    opacity: 0.9;
}
body.lexp-enabled .activity__body .scroll__body {
    padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px)) !important;
}

/* Floating Bottom Dock: separate Back island + Navigation Pill */
#lexp-dock {
    position: fixed;
    left: 50%;
    bottom: calc(12px + env(safe-area-inset-bottom, 0px));
    transform: translate3d(-50%, 0, 0);
    z-index: 90;
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: calc(100vw - 20px);
    will-change: transform;
    transition: transform 0.28s var(--lexp-ease), opacity 0.22s ease;
}
#lexp-dock.lexp-nav--hidden {
    transform: translate3d(-50%, 140%, 0);
    opacity: 0;
    pointer-events: none;
}
#lexp-back {
    width: 56px;
    height: 58px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background: #1c1b24;
    border: 1px solid rgba(255, 255, 255, 0.1);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.48);
    color: var(--lexp-ink);
    cursor: pointer;
    padding: 0;
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.18s var(--lexp-ease), background-color 0.2s ease;
}
#lexp-back:active {
    transform: scale(0.92);
    background: var(--lexp-surface-hi);
}
#lexp-back svg {
    width: 22px;
    height: 22px;
    display: block;
}
#lexp-nav {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 7px;
    border-radius: var(--lexp-radius-pill);
    background: #1c1b24;
    border: 1px solid rgba(255, 255, 255, 0.1);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.48);
}
.lexp-nav__item {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 44px;
    min-width: 48px;
    padding: 0 14px;
    border-radius: var(--lexp-radius-pill);
    color: var(--lexp-ink-dim);
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0.01em;
    border: none;
    background: transparent;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: background-color 0.22s var(--lexp-ease), color 0.22s var(--lexp-ease), transform 0.18s var(--lexp-ease);
}
.lexp-nav__item svg {
    width: 22px;
    height: 22px;
    flex-shrink: 0;
}
.lexp-nav__item:active {
    transform: scale(0.93);
}
.lexp-nav__label {
    display: none;
    white-space: nowrap;
}
.lexp-nav__item.is-active {
    background: var(--lexp-primary-container);
    color: var(--lexp-on-container);
    padding: 0 18px;
}
.lexp-nav__item.is-active .lexp-nav__label {
    display: inline;
}

/* Expressive Full Card Overlay (edge-to-edge mobile layout) */
.lexp-card {
    background: var(--lexp-bg);
    color: var(--lexp-ink);
    padding: 8px 16px 24px;
    box-sizing: border-box;
    width: 100%;
    max-width: none;
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
.lexp-hero {
    position: relative;
    width: 100%;
    max-width: none;
    margin: 0 0 16px;
    border-radius: var(--lexp-radius-xl);
    overflow: hidden;
    aspect-ratio: 2 / 3;
    background: var(--lexp-surface);
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.5);
}
.lexp-hero__img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}
.lexp-hero__scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(15,15,20,0.05) 35%, rgba(15,15,20,0.72) 74%, rgba(15,15,20,0.97) 100%);
    pointer-events: none;
}
.lexp-hero__content {
    position: absolute;
    left: 16px;
    right: 16px;
    bottom: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
}
.lexp-logo {
    max-width: 82%;
    max-height: 84px;
    width: auto;
    height: auto;
    object-fit: contain;
    object-position: left bottom;
    display: block;
    filter: drop-shadow(0 4px 14px rgba(0, 0, 0, 0.65));
}
.lexp-title {
    font-size: 26px;
    line-height: 1.12;
    font-weight: 800;
    color: #fff;
    margin: 0;
    letter-spacing: -0.02em;
}
.lexp-title--sub {
    font-size: 14px;
    font-weight: 600;
    color: var(--lexp-ink-dim);
    margin: -4px 0 0;
}
.lexp-meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
}
.lexp-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 5px 10px;
    border-radius: var(--lexp-radius-pill);
    background: rgba(255, 255, 255, 0.12);
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    line-height: 1;
}
.lexp-chip--rate {
    background: var(--lexp-primary-container);
    color: var(--lexp-on-container);
}
.lexp-chip--kp {
    background: #3d2a1b;
    color: #ffb87a;
}
.lexp-chip--imdb {
    background: #383016;
    color: #ffe072;
}

/* Primary & Secondary Action Buttons */
.lexp-actions {
    max-width: 460px;
    margin: 0 auto 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
}
.lexp-btn-primary {
    display: flex !important;
    flex-direction: row !important;
    align-items: center !important;
    justify-content: center !important;
    gap: 10px !important;
    width: 100%;
    height: 54px;
    padding: 0 24px !important;
    border: none;
    border-radius: var(--lexp-radius-pill);
    background: var(--lexp-primary);
    color: var(--lexp-primary-ink);
    font-size: 16px;
    font-weight: 700;
    line-height: 1 !important;
    white-space: nowrap !important;
    cursor: pointer;
    box-sizing: border-box;
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.16s var(--lexp-ease), opacity 0.16s ease;
}
.lexp-btn-primary svg {
    width: 20px !important;
    height: 20px !important;
    flex: 0 0 20px !important;
    display: block !important;
    margin: 0 !important;
}
.lexp-btn-primary span {
    display: inline-block !important;
    line-height: 1 !important;
    margin: 0 !important;
}
.lexp-btn-primary:active {
    transform: scale(0.97);
    opacity: 0.9;
}
.lexp-btn-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
}
.lexp-btn-sec {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 60px;
    border: 1px solid var(--lexp-border);
    border-radius: var(--lexp-radius-lg);
    background: var(--lexp-surface-hi);
    color: var(--lexp-ink);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.16s var(--lexp-ease), background-color 0.18s ease;
}
.lexp-btn-sec svg {
    width: 20px;
    height: 20px;
}
.lexp-btn-sec:active {
    transform: scale(0.95);
    background: var(--lexp-surface-top);
}
.lexp-btn-sec.is-active {
    background: var(--lexp-primary-container);
    color: var(--lexp-on-container);
    border-color: transparent;
}

/* Description Block */
.lexp-desc-box {
    max-width: 460px;
    margin: 0 auto 16px;
    padding: 14px 16px;
    border-radius: var(--lexp-radius-lg);
    background: var(--lexp-surface);
    border: 1px solid var(--lexp-border);
}
.lexp-desc-text {
    font-size: 14px;
    line-height: 1.5;
    color: #d7d3e2;
    margin: 0;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
}
.lexp-desc-text.is-expanded {
    display: block;
    -webkit-line-clamp: unset;
}
.lexp-desc-toggle {
    margin-top: 8px;
    background: none;
    border: none;
    color: var(--lexp-primary);
    font-size: 13px;
    font-weight: 700;
    padding: 0;
    cursor: pointer;
}

/* Bottom Sheet (Favorites & Comments) */
.lexp-sheet-backdrop {
    position: fixed;
    inset: 0;
    z-index: 120;
    background: rgba(0, 0, 0, 0.68);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    opacity: 0;
    transition: opacity 0.22s ease;
}
.lexp-sheet-backdrop.is-open {
    opacity: 1;
}
.lexp-sheet {
    width: 100%;
    max-width: 520px;
    max-height: 82vh;
    background: var(--lexp-surface);
    color: var(--lexp-ink);
    border-radius: 28px 28px 0 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transform: translate3d(0, 100%, 0);
    transition: transform 0.28s var(--lexp-ease);
    padding-bottom: env(safe-area-inset-bottom, 12px);
}
.lexp-sheet-backdrop.is-open .lexp-sheet {
    transform: translate3d(0, 0, 0);
}
.lexp-sheet__handle {
    width: 40px;
    height: 4px;
    border-radius: 99px;
    background: rgba(255, 255, 255, 0.24);
    margin: 10px auto 6px;
    flex-shrink: 0;
}
.lexp-sheet__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 18px 12px;
    border-bottom: 1px solid var(--lexp-border);
    flex-shrink: 0;
}
.lexp-sheet__title {
    font-size: 18px;
    font-weight: 700;
    margin: 0;
}
.lexp-sheet__close {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: none;
    background: var(--lexp-surface-hi);
    color: var(--lexp-ink);
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
}
.lexp-sheet__body {
    padding: 14px 16px 20px;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    flex: 1;
}

/* Custom Favorite Folders */
.lexp-folder-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    margin-bottom: 8px;
    border-radius: var(--lexp-radius-lg);
    background: var(--lexp-surface-hi);
    border: 1px solid var(--lexp-border);
    cursor: pointer;
    transition: transform 0.15s var(--lexp-ease), background-color 0.15s ease;
}
.lexp-folder-item:active {
    transform: scale(0.98);
}
.lexp-folder-item.is-selected {
    background: var(--lexp-primary-container);
    border-color: transparent;
}
.lexp-folder-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.lexp-folder-name {
    font-size: 15px;
    font-weight: 700;
}
.lexp-folder-count {
    font-size: 12px;
    color: var(--lexp-ink-dim);
}
.lexp-folder-actions {
    display: flex;
    gap: 8px;
    margin-top: 12px;
}
.lexp-input {
    flex: 1;
    height: 44px;
    border-radius: var(--lexp-radius-pill);
    border: 1px solid var(--lexp-border);
    background: var(--lexp-bg);
    color: var(--lexp-ink);
    padding: 0 16px;
    font-size: 14px;
    outline: none;
}
.lexp-btn-small {
    height: 44px;
    padding: 0 18px;
    border-radius: var(--lexp-radius-pill);
    border: none;
    background: var(--lexp-primary);
    color: var(--lexp-primary-ink);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
}
.lexp-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
}
.lexp-grid-card {
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 5px;
}
.lexp-grid-card__poster {
    width: 100%;
    aspect-ratio: 2 / 3;
    border-radius: 14px;
    object-fit: cover;
    background: var(--lexp-surface-hi);
}
.lexp-grid-card__title {
    font-size: 12px;
    font-weight: 600;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

/* HDRezka Comments & Working Blur Spoiler */
.lexp-comment {
    display: flex;
    gap: 10px;
    padding: 12px;
    margin-bottom: 10px;
    border-radius: var(--lexp-radius-lg);
    background: var(--lexp-surface-hi);
    border: 1px solid var(--lexp-border);
}
.lexp-comment--reply {
    margin-left: 20px;
    background: #1d1d26;
}
.lexp-comment__ava {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    object-fit: cover;
    background: var(--lexp-surface-top);
    flex-shrink: 0;
}
.lexp-comment__body {
    flex: 1;
    min-width: 0;
}
.lexp-comment__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 5px;
}
.lexp-comment__user {
    font-size: 13px;
    font-weight: 700;
    color: #fff;
}
.lexp-comment__date {
    font-size: 11px;
    color: var(--lexp-ink-dim);
    flex-shrink: 0;
}
.lexp-comment__text {
    font-size: 13.5px;
    line-height: 1.48;
    color: #e0dce8;
    word-break: break-word;
}
.lexp-spoiler {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    margin: 2px 0;
    border-radius: 10px;
    background: rgba(201, 189, 255, 0.08);
    border: 1px dashed rgba(201, 189, 255, 0.35);
    vertical-align: middle;
}
.lexp-spoiler__content {
    filter: blur(6px);
    opacity: 0.55;
    user-select: none;
    transition: filter 0.25s var(--lexp-ease), opacity 0.25s ease;
}
.lexp-spoiler.is-revealed .lexp-spoiler__content {
    filter: blur(0);
    opacity: 1;
    user-select: text;
}
.lexp-spoiler__btn {
    padding: 3px 9px;
    border-radius: 99px;
    border: none;
    background: var(--lexp-primary-container);
    color: var(--lexp-on-container);
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
}
.lexp-spoiler.is-revealed .lexp-spoiler__btn {
    display: none;
}
.lexp-state-msg {
    text-align: center;
    padding: 28px 14px;
    color: var(--lexp-ink-dim);
    font-size: 14px;
}

/* Expressive Sections: Details, Genres, Studios, Cast & Crew */
.lexp-section {
    max-width: 460px;
    margin: 0 auto 14px;
    padding: 14px 16px;
    border-radius: var(--lexp-radius-lg);
    background: var(--lexp-surface);
    border: 1px solid var(--lexp-border);
    box-sizing: border-box;
}
.lexp-section__title {
    font-size: 14px;
    font-weight: 700;
    color: var(--lexp-ink);
    margin: 0 0 10px;
    letter-spacing: 0.01em;
}
.lexp-info-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
}
.lexp-info-cell {
    background: var(--lexp-surface-hi);
    border-radius: 14px;
    padding: 10px 12px;
}
.lexp-info-cell__label {
    font-size: 11px;
    color: var(--lexp-ink-dim);
    margin-bottom: 3px;
}
.lexp-info-cell__value {
    font-size: 13px;
    font-weight: 600;
    color: var(--lexp-ink);
    line-height: 1.3;
}
.lexp-chips-wrap {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}
.lexp-tag-btn {
    padding: 7px 12px;
    border-radius: var(--lexp-radius-pill);
    border: 1px solid var(--lexp-border);
    background: var(--lexp-surface-hi);
    color: var(--lexp-ink);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.14s var(--lexp-ease), background-color 0.16s ease;
}
.lexp-tag-btn:active {
    transform: scale(0.95);
    background: var(--lexp-primary-container);
}
.lexp-persons-row {
    display: flex;
    gap: 10px;
    overflow-x: auto;
    padding-bottom: 4px;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
}
.lexp-persons-row::-webkit-scrollbar {
    display: none;
}
.lexp-person-card {
    flex: 0 0 92px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    background: var(--lexp-surface-hi);
    border: 1px solid var(--lexp-border);
    border-radius: 16px;
    padding: 8px 6px 10px;
    cursor: pointer;
    box-sizing: border-box;
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.15s var(--lexp-ease);
}
.lexp-person-card:active {
    transform: scale(0.95);
}
.lexp-person-card__photo {
    width: 60px;
    height: 60px;
    border-radius: 50%;
    object-fit: cover;
    background: var(--lexp-surface-top);
    margin-bottom: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--lexp-ink-dim);
    font-size: 18px;
    font-weight: 700;
}
.lexp-person-card__name {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--lexp-ink);
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
}
.lexp-person-card__role {
    font-size: 10.5px;
    color: var(--lexp-ink-dim);
    margin-top: 2px;
    line-height: 1.2;
    display: -webkit-box;
    -webkit-line-clamp: 1;
    -webkit-box-orient: vertical;
    overflow: hidden;
}

/* Material 3 Expressive Settings (grouped containers) */
body.lexp-enabled .settings__layer {
    background: rgba(0, 0, 0, 0.72) !important;
    backdrop-filter: none !important;
}
body.lexp-enabled .settings__content {
    background: var(--lexp-bg) !important;
    border-radius: 28px 28px 0 0 !important;
    border-top: 1px solid var(--lexp-border) !important;
    padding-bottom: calc(88px + env(safe-area-inset-bottom, 0px)) !important;
}
body.lexp-enabled .settings__head {
    padding: 18px 20px 10px !important;
}
body.lexp-enabled .settings__title {
    font-size: 22px !important;
    font-weight: 700 !important;
    color: var(--lexp-ink) !important;
}
body.lexp-enabled .settings__body .scroll__body {
    padding: 6px 14px 18px !important;
}
body.lexp-enabled .settings-folder,
body.lexp-enabled .settings-param {
    background: var(--lexp-surface) !important;
    border: 1px solid var(--lexp-border) !important;
    border-radius: 18px !important;
    margin-bottom: 8px !important;
    padding: 14px 16px !important;
    transition: transform 0.14s var(--lexp-ease), background-color 0.16s ease !important;
}
body.lexp-enabled .settings-folder {
    align-items: center !important;
}
body.lexp-enabled .settings-folder__icon {
    width: 38px !important;
    height: 38px !important;
    border-radius: 12px !important;
    background: var(--lexp-surface-hi) !important;
    display: flex !important;
    align-items: center !important;
    justify-content: center !important;
    margin-right: 14px !important;
    padding: 8px !important;
    box-sizing: border-box !important;
}
body.lexp-enabled .settings-folder__icon > svg,
body.lexp-enabled .settings-folder__icon > img {
    width: 22px !important;
    height: 22px !important;
}
body.lexp-enabled .settings-folder__name {
    font-size: 15px !important;
    font-weight: 600 !important;
    color: var(--lexp-ink) !important;
}
body.lexp-enabled .settings-param__name {
    font-size: 14.5px !important;
    font-weight: 600 !important;
    color: var(--lexp-ink) !important;
}
body.lexp-enabled .settings-param__value {
    font-size: 13px !important;
    color: var(--lexp-primary) !important;
    font-weight: 600 !important;
}
body.lexp-enabled .settings-param__descr {
    font-size: 12px !important;
    color: var(--lexp-ink-dim) !important;
    opacity: 1 !important;
    margin-top: 4px !important;
}
body.lexp-enabled .settings-folder.focus,
body.lexp-enabled .settings-param.focus {
    background: var(--lexp-primary-container) !important;
    border-color: transparent !important;
}
body.lexp-enabled .settings-param-title {
    padding: 12px 6px 6px !important;
}
body.lexp-enabled .settings-param-title > span {
    font-size: 12px !important;
    font-weight: 700 !important;
    color: var(--lexp-primary) !important;
    text-transform: uppercase !important;
    letter-spacing: 0.05em !important;
}
body.lexp-enabled .settings-input__content {
    background: var(--lexp-bg) !important;
}

/* Light styling for remaining Lampa rows (Main, Recommendations, Similar, Episodes) */
body.lexp-enabled .items-line {
    padding-top: 8px !important;
    padding-bottom: 12px !important;
}
body.lexp-enabled .items-line__head {
    padding-left: 16px !important;
    padding-right: 16px !important;
    margin-bottom: 10px !important;
}
body.lexp-enabled .items-line__title {
    font-size: 18px !important;
    font-weight: 700 !important;
    color: var(--lexp-ink) !important;
    letter-spacing: -0.01em !important;
}
body.lexp-enabled .items-line__more {
    background: var(--lexp-surface-hi) !important;
    border: 1px solid var(--lexp-border) !important;
    border-radius: var(--lexp-radius-pill) !important;
    color: var(--lexp-ink-dim) !important;
    padding: 5px 12px !important;
    font-size: 12px !important;
    font-weight: 600 !important;
}
body.lexp-enabled .card__img {
    border-radius: 18px !important;
}
body.lexp-enabled .card__view {
    border-radius: 18px !important;
    overflow: hidden !important;
    background: var(--lexp-surface) !important;
}
body.lexp-enabled .card__vote {
    border-radius: 99px !important;
    padding: 3px 8px !important;
    font-weight: 700 !important;
    background: rgba(15, 15, 20, 0.85) !important;
    border: 1px solid var(--lexp-border) !important;
    color: var(--lexp-ink) !important;
}
body.lexp-enabled .card__type,
body.lexp-enabled .card__quality {
    border-radius: 8px !important;
    font-weight: 700 !important;
    font-size: 10px !important;
}
body.lexp-enabled .card__title {
    font-size: 13px !important;
    font-weight: 600 !important;
    color: var(--lexp-ink) !important;
}
body.lexp-enabled .card__age {
    color: var(--lexp-ink-dim) !important;
}

/* Online Mod / Balancer & Extensions (M3 Expressive dark surface) */
body.lexp-enabled .online-prestige,
body.lexp-enabled .online-prestige__body,
body.lexp-enabled .online-prestige-folder,
body.lexp-enabled .online-prestige-watched {
    background: var(--lexp-surface) !important;
    border: 1px solid var(--lexp-border) !important;
    border-radius: 18px !important;
    color: var(--lexp-ink) !important;
}
body.lexp-enabled .online-prestige.focus,
body.lexp-enabled .online-prestige-folder.focus {
    background: var(--lexp-primary-container) !important;
    border-color: transparent !important;
}
body.lexp-enabled .online-prestige__title {
    color: var(--lexp-ink) !important;
    font-weight: 600 !important;
}
body.lexp-enabled .online-prestige__info {
    color: var(--lexp-ink-dim) !important;
}
body.lexp-enabled .explorer-card,
body.lexp-enabled .selector,
body.lexp-enabled .simple-button {
    background: var(--lexp-surface) !important;
    border: 1px solid var(--lexp-border) !important;
    border-radius: 16px !important;
    color: var(--lexp-ink) !important;
}
body.lexp-enabled .simple-button.focus,
body.lexp-enabled .selector.focus {
    background: var(--lexp-primary-container) !important;
    border-color: transparent !important;
}
body.lexp-enabled .extensions__block-add,
body.lexp-enabled .extensions__item {
    background: var(--lexp-surface) !important;
    border: 1px solid var(--lexp-border) !important;
    border-radius: 20px !important;
    color: var(--lexp-ink) !important;
}
body.lexp-enabled .extensions__item-name {
    color: var(--lexp-ink) !important;
    font-weight: 700 !important;
}
body.lexp-enabled .extensions__item-descr,
body.lexp-enabled .extensions__item-author {
    color: var(--lexp-ink-dim) !important;
}
body.lexp-enabled .extensions__item-proto {
    border-radius: 99px !important;
}
body.lexp-enabled .full-episode {
    background: var(--lexp-surface) !important;
    border: 1px solid var(--lexp-border) !important;
    border-radius: 18px !important;
    overflow: hidden !important;
}
body.lexp-enabled .full-episode__name {
    color: var(--lexp-ink) !important;
    font-weight: 600 !important;
}
body.lexp-enabled .full-episode__date {
    color: var(--lexp-ink-dim) !important;
}
body.lexp-enabled .head__title {
    color: var(--lexp-ink) !important;
    font-weight: 700 !important;
}
body.lexp-enabled .modal__content {
    background: var(--lexp-bg) !important;
    border-radius: 24px !important;
    border: 1px solid var(--lexp-border) !important;
}
body.lexp-enabled .selectbox__content {
    background: var(--lexp-bg) !important;
    border-radius: 24px 24px 0 0 !important;
    border-top: 1px solid var(--lexp-border) !important;
}
body.lexp-enabled .selectbox-item {
    background: var(--lexp-surface) !important;
    border-radius: 14px !important;
    margin: 4px 10px !important;
    color: var(--lexp-ink) !important;
}
body.lexp-enabled .selectbox-item.focus {
    background: var(--lexp-primary-container) !important;
}
body.lexp-enabled .full-review-add,
body.lexp-enabled .full-review {
    background: var(--lexp-surface) !important;
    border: 1px solid var(--lexp-border) !important;
    border-radius: 18px !important;
    color: var(--lexp-ink) !important;
}
`;
        var style = document.createElement('style');
        style.id = 'lexp-styles';
        style.textContent = css;
        document.head.appendChild(style);
    }

    /* ==========================================================================
       3. BOTTOM SHEET HELPER
       ========================================================================== */
    var activeSheet = null;

    function closeSheet() {
        if (!activeSheet) return;
        var el = activeSheet;
        activeSheet = null;
        el.classList.remove('is-open');
        setTimeout(function () {
            if (el.parentNode) el.parentNode.removeChild(el);
        }, 260);
    }

    function openSheet(title, renderBody) {
        closeSheet();
        var backdrop = document.createElement('div');
        backdrop.className = 'lexp-sheet-backdrop';
        backdrop.innerHTML =
            '<div class="lexp-sheet">' +
                '<div class="lexp-sheet__handle"></div>' +
                '<div class="lexp-sheet__head">' +
                    '<h3 class="lexp-sheet__title">' + escapeHtml(title) + '</h3>' +
                    '<button type="button" class="lexp-sheet__close" aria-label="Закрыть">&times;</button>' +
                '</div>' +
                '<div class="lexp-sheet__body"></div>' +
            '</div>';

        var body = backdrop.querySelector('.lexp-sheet__body');
        backdrop.querySelector('.lexp-sheet__close').addEventListener('click', closeSheet);
        backdrop.addEventListener('click', function (e) {
            if (e.target === backdrop) closeSheet();
        });

        renderBody(body, closeSheet);
        document.body.appendChild(backdrop);
        activeSheet = backdrop;

        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                backdrop.classList.add('is-open');
            });
        });
    }

    /* ==========================================================================
       4. FLOATING BOTTOM NAVIGATION PILL
       ========================================================================== */
    function initBottomNav() {
        if (document.getElementById('lexp-dock')) return;

        var dock = document.createElement('div');
        dock.id = 'lexp-dock';

        var backBtn = document.createElement('button');
        backBtn.id = 'lexp-back';
        backBtn.type = 'button';
        backBtn.setAttribute('aria-label', 'Назад');
        backBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';
        backBtn.addEventListener('click', function () {
            closeSheet();
            try {
                if (Lampa.Controller && typeof Lampa.Controller.back === 'function') {
                    Lampa.Controller.back();
                } else if (Lampa.Activity && typeof Lampa.Activity.backward === 'function') {
                    Lampa.Activity.backward();
                }
            } catch (e) {}
        });

        var nav = document.createElement('nav');
        nav.id = 'lexp-nav';
        nav.setAttribute('aria-label', 'Навигация');

        var items = [
            {
                id: 'home',
                label: 'Главная',
                icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 10v10a1 1 0 001 1h12a1 1 0 001-1V10"/></svg>'
            },
            {
                id: 'search',
                label: 'Поиск',
                icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>'
            },
            {
                id: 'fav',
                label: 'Избранное',
                icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg>'
            },
            {
                id: 'settings',
                label: 'Настройки',
                icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>'
            }
        ];

        function setActive(id) {
            nav.querySelectorAll('.lexp-nav__item').forEach(function (btn) {
                btn.classList.toggle('is-active', btn.dataset.id === id);
            });
        }

        items.forEach(function (it) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'lexp-nav__item' + (it.id === 'home' ? ' is-active' : '');
            btn.dataset.id = it.id;
            btn.innerHTML = it.icon + '<span class="lexp-nav__label">' + it.label + '</span>';
            btn.addEventListener('click', function () {
                setActive(it.id);
                if (it.id === 'home') {
                    closeSheet();
                    try {
                        Lampa.Activity.push({
                            url: '',
                            title: 'Главная',
                            component: 'main',
                            source: Lampa.Storage.field('source') || 'tmdb',
                            page: 1
                        });
                    } catch (e) {}
                } else if (it.id === 'search') {
                    closeSheet();
                    try {
                        if (Lampa.Search && typeof Lampa.Search.open === 'function') {
                            Lampa.Search.open();
                        } else {
                            Lampa.Controller.toggle('search');
                        }
                    } catch (e) {}
                } else if (it.id === 'fav') {
                    openFavoritesManager();
                } else if (it.id === 'settings') {
                    closeSheet();
                    try {
                        Lampa.Controller.toggle('settings');
                    } catch (e) {}
                }
            });
            nav.appendChild(btn);
        });

        dock.appendChild(backBtn);
        dock.appendChild(nav);
        document.body.appendChild(dock);

        // Auto-hide dock on swipe/scroll down, show on swipe/scroll up
        var touchStartY = null;
        var dockHidden = false;
        var inExtensions = false;

        function setDockHidden(hidden) {
            if (inExtensions) hidden = true;
            if (dockHidden === hidden) return;
            dockHidden = hidden;
            dock.classList.toggle('lexp-nav--hidden', hidden);
        }

        document.addEventListener('touchstart', function (e) {
            if (e.touches && e.touches.length === 1) {
                touchStartY = e.touches[0].clientY;
            }
        }, { passive: true });

        document.addEventListener('touchmove', function (e) {
            if (touchStartY === null || !e.touches || !e.touches.length) return;
            if (activeSheet || inExtensions) return;
            var dy = e.touches[0].clientY - touchStartY;
            if (dy < -42) {
                setDockHidden(true);
                touchStartY = e.touches[0].clientY;
            } else if (dy > 32) {
                setDockHidden(false);
                touchStartY = e.touches[0].clientY;
            }
        }, { passive: true });

        document.addEventListener('touchend', function () {
            touchStartY = null;
        }, { passive: true });

        // Hide bottom dock while inside Extensions/Plugins screen
        function syncDockForScreen() {
            var extOpen = !!document.querySelector('.extensions');
            if (extOpen !== inExtensions) {
                inExtensions = extOpen;
                setDockHidden(inExtensions);
            }
        }
        try {
            if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') {
                Lampa.Listener.follow('activity', function () {
                    setTimeout(syncDockForScreen, 120);
                });
            }
            if (Lampa.Controller && Lampa.Controller.listener && typeof Lampa.Controller.listener.follow === 'function') {
                Lampa.Controller.listener.follow('toggle', function () {
                    setTimeout(syncDockForScreen, 120);
                });
            }
        } catch (err) {}
    }

    /* ==========================================================================
       5. CUSTOM FAVORITES (FOLDERS & PICKER SHEET)
       ========================================================================== */
    function openFavoritesManager() {
        openSheet('Мои папки', function (body) {
            function renderList() {
                var folders = getFolders();
                body.innerHTML = '';

                folders.forEach(function (folder, idx) {
                    var row = document.createElement('div');
                    row.className = 'lexp-folder-item';
                    row.innerHTML =
                        '<div class="lexp-folder-meta">' +
                            '<div class="lexp-folder-name">' + escapeHtml(folder.name) + '</div>' +
                            '<div class="lexp-folder-count">' + folder.items.length + ' шт.</div>' +
                        '</div>' +
                        '<button type="button" class="lexp-sheet__close" data-del="' + idx + '" aria-label="Удалить">&times;</button>';

                    row.addEventListener('click', function (e) {
                        if (e.target && e.target.dataset && e.target.dataset.del !== undefined) {
                            e.stopPropagation();
                            var list = getFolders();
                            list.splice(idx, 1);
                            saveFolders(list);
                            renderList();
                            return;
                        }
                        openFolderContents(folder);
                    });

                    body.appendChild(row);
                });

                var addRow = document.createElement('div');
                addRow.className = 'lexp-folder-actions';
                addRow.innerHTML =
                    '<input type="text" class="lexp-input" placeholder="Новая папка..." />' +
                    '<button type="button" class="lexp-btn-small">Создать</button>';

                var input = addRow.querySelector('input');
                addRow.querySelector('button').addEventListener('click', function () {
                    var name = input.value.trim();
                    if (!name) return;
                    var list = getFolders();
                    list.push({ id: 'f_' + Date.now(), name: name, items: [] });
                    saveFolders(list);
                    renderList();
                });

                body.appendChild(addRow);
            }
            renderList();
        });
    }

    function openFolderContents(folder) {
        openSheet(folder.name, function (body) {
            if (!folder.items || !folder.items.length) {
                body.innerHTML = '<div class="lexp-state-msg">В этой папке пока пусто</div>';
                return;
            }
            var grid = document.createElement('div');
            grid.className = 'lexp-grid';

            folder.items.forEach(function (card) {
                var item = document.createElement('div');
                item.className = 'lexp-grid-card';
                item.innerHTML =
                    '<img class="lexp-grid-card__poster" loading="lazy" decoding="async" src="' + escapeHtml(tmdbPoster(card.poster_path, 'w342')) + '" alt="" />' +
                    '<div class="lexp-grid-card__title">' + escapeHtml(card.title) + '</div>';
                item.addEventListener('click', function () {
                    closeSheet();
                    try {
                        Lampa.Activity.push({
                            url: '',
                            component: 'full',
                            id: card.id,
                            method: card.media_type === 'tv' ? 'tv' : 'movie',
                            card: card,
                            source: 'tmdb'
                        });
                    } catch (e) {}
                });
                grid.appendChild(item);
            });

            body.appendChild(grid);
        });
    }

    function openFolderPicker(movie) {
        var card = normalizeCard(movie);
        openSheet('Добавить в папку', function (body) {
            function render() {
                var folders = getFolders();
                body.innerHTML = '';

                folders.forEach(function (folder) {
                    var exists = folder.items.some(function (x) { return String(x.id) === String(card.id); });
                    var row = document.createElement('div');
                    row.className = 'lexp-folder-item' + (exists ? ' is-selected' : '');
                    row.innerHTML =
                        '<div class="lexp-folder-meta">' +
                            '<div class="lexp-folder-name">' + escapeHtml(folder.name) + '</div>' +
                            '<div class="lexp-folder-count">' + folder.items.length + ' шт.</div>' +
                        '</div>' +
                        '<div>' + (exists ? '&#10003;' : '+') + '</div>';

                    row.addEventListener('click', function () {
                        var list = getFolders();
                        var target = list.find(function (f) { return f.id === folder.id; });
                        if (!target) return;
                        var pos = target.items.findIndex(function (x) { return String(x.id) === String(card.id); });
                        if (pos >= 0) target.items.splice(pos, 1);
                        else target.items.unshift(card);
                        saveFolders(list);
                        render();
                    });

                    body.appendChild(row);
                });
            }
            render();
        });
    }

    /* ==========================================================================
       6. TMDB LOGOS LOADER (ru -> en fallback, cached)
       ========================================================================== */
    function fetchLogo(movie, onDone) {
        var mediaType = movie.name ? 'tv' : 'movie';
        var lang = getStorage('language', 'ru') || 'ru';
        var key = mediaType + '_' + movie.id + '_' + lang;
        if (logoCache[key] !== undefined) {
            onDone(logoCache[key]);
            return;
        }

        function request(targetLang, cb) {
            var url = Lampa.TMDB.api(mediaType + '/' + movie.id + '/images?api_key=' + Lampa.TMDB.key() + '&language=' + targetLang);
            fetch(url)
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    var path = data && data.logos && data.logos[0] ? data.logos[0].file_path : null;
                    cb(path);
                })
                .catch(function () { cb(null); });
        }

        request(lang, function (path) {
            if (path) {
                logoCache[key] = tmdbPoster(path, 'w500');
                onDone(logoCache[key]);
            } else if (lang !== 'en') {
                request('en', function (enPath) {
                    logoCache[key] = enPath ? tmdbPoster(enPath, 'w500') : null;
                    onDone(logoCache[key]);
                });
            } else {
                logoCache[key] = null;
                onDone(null);
            }
        });
    }

    /* ==========================================================================
       7. HDREZKA COMMENTS + WORKING ANIMATED BLUR SPOILERS
       ========================================================================== */
    function sanitizeAndWrapSpoilers(rawHtml) {
        var box = document.createElement('div');
        box.innerHTML = rawHtml || '';

        // Remove noisy junk icons
        box.querySelectorAll('.actions, .share-link, script, style').forEach(function (n) { n.remove(); });

        // Fix Rezka spoiler pattern: .title_spoiler followed by hidden sibling #text-spoiler-...
        box.querySelectorAll('.title_spoiler').forEach(function (trigger) {
            var target = trigger.nextElementSibling;
            var spoilerHtml = '';
            if (target) {
                spoilerHtml = target.innerHTML || target.textContent || '';
                target.remove();
            }
            var wrap = document.createElement('span');
            wrap.className = 'lexp-spoiler';
            wrap.innerHTML =
                '<span class="lexp-spoiler__content">' + spoilerHtml + '</span>' +
                '<button type="button" class="lexp-spoiler__btn">Спойлер</button>';
            trigger.replaceWith(wrap);
        });

        // Also handle any remaining hidden spoiler divs/spans
        box.querySelectorAll('.text_spoiler, [id^="text-spoiler"], .b-spoiler').forEach(function (el) {
            if (el.closest('.lexp-spoiler')) return;
            var wrap = document.createElement('span');
            wrap.className = 'lexp-spoiler';
            wrap.innerHTML =
                '<span class="lexp-spoiler__content">' + el.innerHTML + '</span>' +
                '<button type="button" class="lexp-spoiler__btn">Спойлер</button>';
            el.replaceWith(wrap);
        });

        return box.innerHTML;
    }

    function openRezkaComments(movie, method) {
        var cacheKey = (method || 'movie') + '_' + movie.id;

        openSheet('Комментарии HDRezka', function (body) {
            function bindSpoilers(container) {
                container.querySelectorAll('.lexp-spoiler').forEach(function (sp) {
                    sp.addEventListener('click', function () {
                        sp.classList.add('is-revealed');
                    });
                });
            }

            function renderComments(items) {
                body.innerHTML = '';
                if (!items.length) {
                    body.innerHTML = '<div class="lexp-state-msg">Комментариев пока нет</div>';
                    return;
                }
                var frag = document.createDocumentFragment();
                items.forEach(function (c) {
                    var el = document.createElement('div');
                    el.className = 'lexp-comment' + (c.indent > 0 ? ' lexp-comment--reply' : '');
                    el.innerHTML =
                        (c.avatar ? '<img class="lexp-comment__ava" loading="lazy" decoding="async" src="' + escapeHtml(c.avatar) + '" alt="" />' : '<div class="lexp-comment__ava"></div>') +
                        '<div class="lexp-comment__body">' +
                            '<div class="lexp-comment__head">' +
                                '<span class="lexp-comment__user">' + escapeHtml(c.user) + '</span>' +
                                '<span class="lexp-comment__date">' + escapeHtml(c.date) + '</span>' +
                            '</div>' +
                            '<div class="lexp-comment__text">' + sanitizeAndWrapSpoilers(c.html) + '</div>' +
                        '</div>';
                    frag.appendChild(el);
                });
                body.appendChild(frag);
                bindSpoilers(body);
            }

            if (commentsCache[cacheKey]) {
                renderComments(commentsCache[cacheKey]);
                return;
            }

            body.innerHTML = '<div class="lexp-state-msg">Загружаю комментарии...</div>';

            var cfg = getRezkaSettings();
            var year = (movie.release_date || movie.first_air_date || '').slice(0, 4);
            var query = (movie.original_title || movie.original_name || movie.title || movie.name || '').trim();
            if (!query) {
                body.innerHTML = '<div class="lexp-state-msg">Не удалось определить название для поиска</div>';
                return;
            }

            var searchPath = cfg.host + '/search/?do=search&subaction=search&q=' + encodeURIComponent(query + (year ? ' ' + year : ''));
            var searchUrl = cfg.proxy + (cfg.cookie ? 'param/Cookie=' + encodeURIComponent(cfg.cookie) + '/' : '') + searchPath;

            fetch(searchUrl)
                .then(function (r) {
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    return r.text();
                })
                .then(function (html) {
                    if (html.indexOf('Проверяем, что вы не бот') !== -1 || html.indexOf('Anubis') !== -1) {
                        throw new Error('Нужна свежая Cookie в настройках (Expressive Mobile)');
                    }
                    var dom = new DOMParser().parseFromString(html, 'text/html');
                    var item = dom.querySelector('.b-content__inline_item');
                    if (!item) throw new Error('Тайтл не найден на HDRezka');

                    var newsId = item.dataset.id;
                    var link = item.querySelector('.b-content__inline_item-link');
                    var pageUrl = link ? link.getAttribute('href') : '';
                    var ajaxPath = cfg.host + '/ajax/get_comments/?t=' + Date.now() + '&news_id=' + encodeURIComponent(newsId) + '&cstart=1&type=0&comment_id=0&skin=hdrezka';
                    var commentsUrl = cfg.proxy +
                        (cfg.cookie ? 'param/Cookie=' + encodeURIComponent(cfg.cookie) + '/' : '') +
                        (pageUrl ? 'param/Referer=' + encodeURIComponent(pageUrl) + '/' : '') +
                        ajaxPath;

                    return fetch(commentsUrl).then(function (r) {
                        if (!r.ok) throw new Error('HTTP ' + r.status);
                        return r.text();
                    });
                })
                .then(function (text) {
                    if (text.indexOf('Проверяем, что вы не бот') !== -1 || text.indexOf('Anubis') !== -1) {
                        throw new Error('Нужна свежая Cookie в настройках');
                    }
                    var json = JSON.parse(text);
                    if (!json || !json.comments) throw new Error('Пустой ответ сервера');

                    var dom = new DOMParser().parseFromString(json.comments, 'text/html');
                    var flat = [];
                    dom.querySelectorAll('li.comments-tree-item, .comments-tree-list > li').forEach(function (li) {
                        var user = li.querySelector('.name, .b-comment__user');
                        var date = li.querySelector('.date, .b-comment__time');
                        var ava = li.querySelector('.ava img');
                        var msg = li.querySelector('.message .text, .text');
                        if (!msg) return;
                        flat.push({
                            user: user ? user.innerText.trim() : 'Аноним',
                            date: date ? date.innerText.trim() : '',
                            avatar: ava ? (ava.dataset.src || ava.src || '') : '',
                            html: msg.innerHTML || '',
                            indent: parseInt(li.dataset.indent || '0', 10) || 0
                        });
                    });

                    commentsCache[cacheKey] = flat;
                    renderComments(flat);
                })
                .catch(function (err) {
                    body.innerHTML = '<div class="lexp-state-msg">Ошибка: ' + escapeHtml(err.message) + '</div>';
                });
        });
    }

    /* ==========================================================================
       8. REDESIGNED FULL MOVIE / SERIES CARD
       ========================================================================== */
    function launchOnlineMod(root, movie) {
        var existingBtn = root.find('.view--online_mod');
        if (existingBtn.length) {
            existingBtn.trigger('hover:enter');
            existingBtn.trigger('click');
            return;
        }
        try {
            Lampa.Activity.push({
                url: '',
                title: 'Онлайн',
                component: 'online_mod',
                search: movie.title || movie.name,
                search_one: movie.title || movie.name,
                search_two: movie.original_title || movie.original_name || '',
                movie: movie,
                page: 1
            });
        } catch (e) {
            Lampa.Noty.show('Плагин Online Mod не найден');
        }
    }

    function enhanceFullCard(e) {
        if (!getStorage(PREFIX + 'enabled', true)) return;
        var root = e.object.activity.render();
        var movie = e.data.movie;
        if (!movie || root.find('.lexp-card').length) return;

        var startEl = root.find('.full-start-new, .full-start').eq(0);
        if (!startEl.length) return;

        var title = movie.title || movie.name || 'Без названия';
        var year = (movie.release_date || movie.first_air_date || '').slice(0, 4);
        var rating = movie.vote_average ? Number(movie.vote_average).toFixed(1) : '';
        var posterUrl = tmdbPoster(movie.poster_path, 'w780');
        var desc = (movie.overview || '').trim();
        var runtime = movie.runtime ? movie.runtime + ' мин' : (movie.number_of_seasons ? movie.number_of_seasons + ' сез.' : '');
        var genres = Array.isArray(movie.genres)
            ? movie.genres.slice(0, 3).map(function (g) { return g.name; }).join(', ')
            : '';

        var card = document.createElement('div');
        card.className = 'lexp-card';
        card.innerHTML =
            '<div class="lexp-hero">' +
                (posterUrl ? '<img class="lexp-hero__img" src="' + escapeHtml(posterUrl) + '" decoding="async" alt="" />' : '') +
                '<div class="lexp-hero__scrim"></div>' +
                '<div class="lexp-hero__content">' +
                    '<div class="lexp-title-slot"><h1 class="lexp-title">' + escapeHtml(title) + '</h1></div>' +
                    '<div class="lexp-meta-row">' +
                        (rating ? '<span class="lexp-chip lexp-chip--rate">TMDB ' + escapeHtml(rating) + '</span>' : '') +
                        (year ? '<span class="lexp-chip">' + escapeHtml(year) + '</span>' : '') +
                        (runtime ? '<span class="lexp-chip">' + escapeHtml(runtime) + '</span>' : '') +
                        (genres ? '<span class="lexp-chip">' + escapeHtml(genres) + '</span>' : '') +
                    '</div>' +
                '</div>' +
            '</div>' +
            '<div class="lexp-actions">' +
                '<button type="button" class="lexp-btn-primary" data-act="play">' +
                    '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>' +
                    '<span>Смотреть онлайн</span>' +
                '</button>' +
                '<div class="lexp-btn-row">' +
                    '<button type="button" class="lexp-btn-sec" data-act="folder">' +
                        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>' +
                        '<span>В папку</span>' +
                    '</button>' +
                    '<button type="button" class="lexp-btn-sec" data-act="comments">' +
                        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>' +
                        '<span>Отзывы</span>' +
                    '</button>' +
                    '<button type="button" class="lexp-btn-sec" data-act="trailer">' +
                        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="3"/><polygon points="10 9 15 12 10 15 10 9" fill="currentColor" stroke="none"/></svg>' +
                        '<span>Трейлер</span>' +
                    '</button>' +
                '</div>' +
            '</div>' +
            (desc
                ? '<div class="lexp-desc-box">' +
                    '<p class="lexp-desc-text">' + escapeHtml(desc) + '</p>' +
                    (desc.length > 140 ? '<button type="button" class="lexp-desc-toggle">Читать полностью</button>' : '') +
                  '</div>'
                : '');

        // Build Material 3 Expressive Info, Genres, Studios, Directors & Actors
        var mediaType = movie.name ? 'tv' : 'movie';
        var countries = Array.isArray(movie.production_countries)
            ? movie.production_countries.map(function (c) { return c.name || c.iso_3166_1; }).filter(Boolean).join(', ')
            : '';
        var budget = movie.budget ? '$ ' + Number(movie.budget).toLocaleString('ru-RU') : '';
        var origTitle = movie.original_title || movie.original_name || '';
        var releaseDate = movie.release_date || movie.first_air_date || '';

        var infoCells = [];
        if (releaseDate) infoCells.push({ label: 'Дата релиза', value: releaseDate });
        if (countries) infoCells.push({ label: 'Страны', value: countries });
        if (budget) infoCells.push({ label: 'Бюджет', value: budget });
        if (origTitle && origTitle !== title) infoCells.push({ label: 'Оригинал', value: origTitle });

        if (infoCells.length) {
            var infoSec = document.createElement('div');
            infoSec.className = 'lexp-section';
            infoSec.innerHTML =
                '<h3 class="lexp-section__title">Информация</h3>' +
                '<div class="lexp-info-grid">' +
                infoCells.map(function (c) {
                    return '<div class="lexp-info-cell">' +
                        '<div class="lexp-info-cell__label">' + escapeHtml(c.label) + '</div>' +
                        '<div class="lexp-info-cell__value">' + escapeHtml(c.value) + '</div>' +
                    '</div>';
                }).join('') +
                '</div>';
            card.appendChild(infoSec);
        }

        if (Array.isArray(movie.genres) && movie.genres.length) {
            var genreSec = document.createElement('div');
            genreSec.className = 'lexp-section';
            genreSec.innerHTML = '<h3 class="lexp-section__title">Жанры</h3><div class="lexp-chips-wrap"></div>';
            var gWrap = genreSec.querySelector('.lexp-chips-wrap');
            movie.genres.forEach(function (g) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'lexp-tag-btn';
                btn.textContent = g.name;
                btn.addEventListener('click', function () {
                    try {
                        Lampa.Activity.push({
                            url: g.url || mediaType,
                            title: g.name,
                            component: movie.source === 'cub' ? 'category' : 'category_full',
                            genres: g.id,
                            source: movie.source || 'tmdb',
                            page: 1
                        });
                    } catch (err) {}
                });
                gWrap.appendChild(btn);
            });
            card.appendChild(genreSec);
        }

        if (Array.isArray(movie.production_companies) && movie.production_companies.length) {
            var studioSec = document.createElement('div');
            studioSec.className = 'lexp-section';
            studioSec.innerHTML = '<h3 class="lexp-section__title">Студии</h3><div class="lexp-chips-wrap"></div>';
            var sWrap = studioSec.querySelector('.lexp-chips-wrap');
            movie.production_companies.slice(0, 10).forEach(function (comp) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'lexp-tag-btn';
                btn.textContent = comp.name;
                btn.addEventListener('click', function () {
                    try {
                        if (Lampa.Router && typeof Lampa.Router.call === 'function') {
                            Lampa.Router.call('company', Object.assign({}, comp, { card: movie }));
                        }
                    } catch (err) {}
                });
                sWrap.appendChild(btn);
            });
            card.appendChild(studioSec);
        }

        function appendPersonsSection(secTitle, list, roleFallback) {
            if (!Array.isArray(list) || !list.length) return;
            var sec = document.createElement('div');
            sec.className = 'lexp-section';
            sec.innerHTML = '<h3 class="lexp-section__title">' + escapeHtml(secTitle) + '</h3><div class="lexp-persons-row"></div>';
            var row = sec.querySelector('.lexp-persons-row');
            list.slice(0, 18).forEach(function (person) {
                var pCard = document.createElement('div');
                pCard.className = 'lexp-person-card';
                var name = person.name || '—';
                var role = person.character || person.job || roleFallback || '';
                var photo = person.profile_path ? tmdbPoster(person.profile_path, 'w185') : '';
                var initials = name.split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase();
                pCard.innerHTML =
                    (photo
                        ? '<img class="lexp-person-card__photo" loading="lazy" decoding="async" src="' + escapeHtml(photo) + '" alt="" />'
                        : '<div class="lexp-person-card__photo">' + escapeHtml(initials) + '</div>') +
                    '<div class="lexp-person-card__name">' + escapeHtml(name) + '</div>' +
                    (role ? '<div class="lexp-person-card__role">' + escapeHtml(role) + '</div>' : '');
                pCard.addEventListener('click', function () {
                    try {
                        if (Lampa.Router && typeof Lampa.Router.call === 'function') {
                            Lampa.Router.call('actor', person);
                        }
                    } catch (err) {}
                });
                row.appendChild(pCard);
            });
            card.appendChild(sec);
        }

        var personsData = (e.data && e.data.persons) ? e.data.persons : null;
        if (personsData) {
            var directors = Array.isArray(personsData.crew)
                ? personsData.crew.filter(function (m) { return m.job === 'Director'; })
                : [];
            appendPersonsSection('Режиссёры', directors, 'Режиссёр');
            appendPersonsSection('Актёры', personsData.cast || [], '');
        }

        // Hide original TV card header, keep its hidden buttons for Online Mod / Trailer compatibility
        startEl.find('.full-start-new__body, .full-start__body').hide();
        startEl.prepend(card);

        // Actions
        card.querySelector('[data-act="play"]').addEventListener('click', function () {
            launchOnlineMod(root, movie);
        });
        card.querySelector('[data-act="folder"]').addEventListener('click', function () {
            openFolderPicker(movie);
        });
        card.querySelector('[data-act="comments"]').addEventListener('click', function () {
            openRezkaComments(movie, e.object.method);
        });
        card.querySelector('[data-act="trailer"]').addEventListener('click', function () {
            var trBtn = root.find('.view--trailer');
            if (trBtn.length) {
                trBtn.trigger('hover:enter');
                trBtn.trigger('click');
            } else {
                Lampa.Noty.show('Трейлер не найден');
            }
        });

        var toggleBtn = card.querySelector('.lexp-desc-toggle');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', function () {
                var p = card.querySelector('.lexp-desc-text');
                var expanded = p.classList.toggle('is-expanded');
                toggleBtn.textContent = expanded ? 'Свернуть' : 'Читать полностью';
            });
        }

        // Load TMDB Logo
        var logoMode = getStorage(PREFIX + 'logo_mode', 'logo_only');
        fetchLogo(movie, function (logoUrl) {
            if (!logoUrl) return;
            var slot = card.querySelector('.lexp-title-slot');
            if (!slot) return;
            slot.innerHTML =
                '<img class="lexp-logo" src="' + escapeHtml(logoUrl) + '" decoding="async" alt="' + escapeHtml(title) + '" />' +
                (logoMode === 'logo_and_text' ? '<div class="lexp-title--sub">' + escapeHtml(title) + '</div>' : '');
        });
    }

    /* ==========================================================================
       9. BOOTSTRAP
       ========================================================================== */
    function start() {
        registerSettings();
        injectStyles();

        if (getStorage(PREFIX + 'enabled', true)) {
            document.body.classList.add('lexp-enabled');
        }

        initBottomNav();

        Lampa.Listener.follow('full', function (e) {
            if (e.type === 'complite') {
                enhanceFullCard(e);
            }
        });
    }

    if (window.appready) {
        start();
    } else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') start();
        });
    }
})();
