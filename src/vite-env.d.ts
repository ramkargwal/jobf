/// <reference types="vite/client" />

/**
 * Build-time epoch timestamp (ms) computed by vite.config.ts when REGISTRATION_OPEN is true.
 * Guarantees exact 6:00 PM IST closing in the browser without polling any server.
 */
declare const __EVENT_AUTO_CLOSE_AT__: number | null;
