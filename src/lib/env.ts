/**
 * Environment detection helper for Executioner.
 */

export const isDev =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname.includes('netlify.app') ||
    window.location.hostname.includes('pages.dev');

export const isProduction = window.location.hostname === 'executionr.app';

// Safety check: Dev bypass should only be enabled if explicitly NOT on the production domain
export const isDevBypassEnabled = !isProduction && isDev;

export const isDictationEnabled = import.meta.env.VITE_ENABLE_DICTATION === 'true';
