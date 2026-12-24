import type { Home, Story, StoryInfo } from './contract'

// This is populated only with the server's public catalogue. Never import private packs into Vite.
export const STORIES: Home['catalog'] = Object.create(null);
export function loadCatalog(home: Home) {
  // archived 只给存档认名字和封面用，能不能开新局只看 home.catalog
  Object.assign(STORIES, home.archived, home.catalog);
  return home;
}

const UNKNOWN: StoryInfo = { title: '未上架的剧本', genre: '', players: 1, playersLabel: '', time: '', spot: '#F2C230', clockLabel: '时间', intro: [], rules: [] };
/** 目录可能晚到，或剧本已经下架，取不到时不让页面崩掉 */
export const storyOf = (id: Story): StoryInfo => STORIES[id] ?? UNKNOWN;
export const factsOf = (s: StoryInfo) => [s.playersLabel, s.genre, s.time].filter(Boolean).join('，');

export const isFlow = (id: Story) => !!storyOf(id).continuous;
export const FLOW_TAG = '连续叙事 · 可举手';
