/* 浏览器可能禁用本地存储，读写失败时照常使用 */
export function readPref(key: string): string | null {
  try { return localStorage.getItem('trgame:' + key); } catch { return null; }
}
export function writePref(key: string, value: string) {
  try { localStorage.setItem('trgame:' + key, value); } catch { /* 不影响游戏 */ }
}
