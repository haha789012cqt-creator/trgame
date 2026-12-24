import type { Story } from './contract';

export type Page = 'library' | 'room' | 'table' | 'recap' | 'login';
export interface Where { page: Page; story?: Story; code?: string; watching?: boolean }
/** 不在房间里时的三个页面 */
export type Hall = 'library' | 'heroes' | 'archive';
export const HALLS: [Hall, string, string][] = [['library', '#/', '剧本库'], ['heroes', '#/heroes', '我的侠客'], ['archive', '#/archive', '冒险档案']];

export const roomFromHash = () => /^#\/room\/([A-Za-z0-9]{6})\/?$/.exec(location.hash)?.[1]?.toUpperCase() ?? null;
export const hallFromHash = (): Hall => HALLS.find(([, hash]) => location.hash.replace(/\/$/, '') === hash)?.[0] ?? 'library';
export const goRoom = (code: string) => { location.hash = `#/room/${code}`; };
export const goLibrary = () => { location.hash = '#/'; };
export const goHeroes = () => { location.hash = '#/heroes'; };
export const goArchive = () => { location.hash = '#/archive'; };
