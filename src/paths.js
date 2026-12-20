/* File name and path helpers */
import { state } from './state.js';

export const sanitizeBase = (s) => (s || '無題').replace(/[\\/:*?"<>|]/g, '_').trim() || '無題';
export const baseTitle = (name) => name.replace(/\.(md|markdown|txt|pdf)$/i, '');
export const dirOf = (p) => p ? p.replace(/[\\/][^\\/]*$/, '') : null;
export const isInVault = (p) => {
  if (!state.vaultPath || !p) return false;
  const v = state.vaultPath.replace(/[\\/]+$/, '').toLowerCase();
  const t = p.toLowerCase();
  return t === v || t.startsWith(v + '\\') || t.startsWith(v + '/');
};

export function toFileUrl(p) {
  const parts = String(p).replace(/\\/g, '/').split('/');
  return 'file:///' + parts.map((s, i) => (i === 0 ? s : encodeURIComponent(s))).join('/');
}
