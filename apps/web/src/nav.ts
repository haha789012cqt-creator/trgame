import type { Story } from './contract';

export type Page = 'library' | 'room' | 'table' | 'recap' | 'login';
export interface Where { page: Page; story?: Story; code?: string; watching?: boolean }
/** 不在房间里时的页面。房间管理只给管理员，不放进 HALLS */
export type Hall = 'library' | 'heroes' | 'archive' | 'admin';
export const HALLS: [Hall, string, string][] = [['library', '#/', '剧本库'], ['heroes', '#/heroes', '我的侠客'], ['archive', '#/archive', '冒险档案']];
export const ADMIN_HALL: [Hall, string, string] = ['admin', '#/admin', '房间管理'];

export const roomFromHash = () => /^#\/room\/([A-Za-z0-9]{6})\/?$/.exec(location.hash)?.[1]?.toUpperCase() ?? null;
/** 管理观战有自己的路由，和普通房间链接互不相干 */
export const adminWatchFromHash = () => /^#\/admin\/watch\/([A-Za-z0-9]{6})\/?$/.exec(location.hash)?.[1]?.toUpperCase() ?? null;
export const hallFromHash = (): Hall => [...HALLS, ADMIN_HALL].find(([, hash]) => location.hash.replace(/\/$/, '') === hash)?.[0] ?? 'library';
export const goRoom = (code: string) => { location.hash = `#/room/${code}`; };
export const goLibrary = () => { location.hash = '#/'; };
export const goHeroes = () => { location.hash = '#/heroes'; };
export const goArchive = () => { location.hash = '#/archive'; };
export const goAdmin = () => { location.hash = '#/admin'; };
export const goAdminWatch = (code: string) => { location.hash = `#/admin/watch/${code}`; };
