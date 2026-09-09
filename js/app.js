/* Load immediately. Discovery is optional; reading the portfolio never waits for a boot animation. */
(() => {
    'use strict';
    Panels.init();
    Router.init();
    Stack.init();
    Terminal.init();
    Eggs.init();
})();
