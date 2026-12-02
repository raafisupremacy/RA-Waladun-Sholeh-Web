import React from 'react';
import '../css/app.css';
import './bootstrap';

import { createInertiaApp } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';

Object.assign(window, { React });

const appName = import.meta.env.VITE_APP_NAME || '';

createInertiaApp({
    title: (title) => (appName ? `${title} - ${appName}` : title),
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.tsx`,
            import.meta.glob('./Pages/**/*.tsx'),
        ),
    setup({ el, App, props }) {
        const root = createRoot(el);

        root.render(React.createElement(App, props));
    },
    // Inertia's built-in progress markup uses the invalid ARIA role "bar".
    progress: false,
});
