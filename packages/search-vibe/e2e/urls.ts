/** The app with `VITE_SEARCH_VIBE=true`: the search of this package */
export const vibeUrl = process.env.E2E_URL ?? 'http://localhost:5173';

/** The app without the flag: the current search of `@globalise/search`, to compare with */
export const baselineUrl = process.env.E2E_BASELINE_URL ?? 'http://localhost:5174';
