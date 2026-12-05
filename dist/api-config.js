// Backend connection for MOTO BRAWL. The browser talks to this site's own /api/mb function, which signs each request on the server.
// No key is kept here: the app id and secret live in the hosting platform's environment variables (see TECHNICAL.md).
self.MOTO_API = { proxy: '/api/mb' };
