(function () {
    'use strict';

    function startPlugin() {
        var style = document.createElement('style');
        style.innerHTML = [
            '@font-face {',
            '  font-family: "Google Sans Flex";',
            '  src: url("https://cdn.jsdelivr.net/gh/sosauce/Cinnamon@main/app/src/main/res/font/google_sans_flex.ttf") format("truetype");',
            '  font-weight: 100 900;',
            '  font-style: normal;',
            '  font-display: swap;',
            '}',
            'body, button, input, textarea, .card__title, .full-start-new__title, .full-descr__text, .settings-param__name, .menu__text, .head__title {',
            '  font-family: "Google Sans Flex", sans-serif !important;',
            '  font-variation-settings: "ROND" 100, "wdth" 110 !important;',
            '}'
        ].join('\n');
        document.head.appendChild(style);
    }

    if (window.appready) startPlugin();
    else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') startPlugin();
        });
    }
})();
