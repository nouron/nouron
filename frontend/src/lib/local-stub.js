// Replaces local.js in every build without VITE_LOCAL=1 (vite.config.ts); never called there.
export const loadTexts = () => Promise.reject(new Error('not an offline build'));
export const localApi = loadTexts;
