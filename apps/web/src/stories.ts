import type { Home } from './contract'

// This is populated only with the server's public catalogue. Never import private packs into Vite.
export const STORIES: Home['catalog'] = Object.create(null);
export function loadCatalog(home: Home) {
  Object.assign(STORIES, home.catalog);
  return home;
}
