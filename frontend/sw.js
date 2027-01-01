// Makes the site installable. Nothing is cached, so visitors always get the latest version.
self.addEventListener('install', () => self.skipWaiting());
