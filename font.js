(function () {
    'use strict';

    function startPlugin() {
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=Google+Sans+Flex:wdth,wght,ROND@110,400..900,100&display=swap';
        document.head.appendChild(link);

        var style = document.createElement('style');
        style.innerHTML = 'body, button, input, textarea, .card__title, .full-start-new__title, .full-descr__text { font-family: "Google Sans Flex", sans-serif !important; font-variation-settings: "ROND" 100, "wdth" 110 !important; }';
        document.head.appendChild(style);
    }

    if (window.appready) startPlugin();
    else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') startPlugin();
        });
    }
})();
