import type { Story } from './contract';

export type Page = 'library' | 'room' | 'table' | 'recap' | 'login';
export interface Where { page: Page; story?: Story; code?: string; watching?: boolean }

export const roomFromHash = () => /^#\/room\/([A-Za-z0-9]{6})\/?$/.exec(location.hash)?.[1]?.toUpperCase() ?? null;
export const goRoom = (code: string) => { location.hash = `#/room/${code}`; };
export const goLibrary = () => { location.hash = '#/'; };
