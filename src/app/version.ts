// The app version (package.json), written into every backup file. Set at build time in vite.config.ts.
declare const __APP_VERSION__: string;

export const APP_VERSION: string = __APP_VERSION__;
