/**
 * Link de importação de dívidas (debtImport.test.ts).
 * Formato: #/dividas/importar.<base64url de JSON>. O app mostra a lista e só grava se a pessoa confirmar.
 */
import type { DebtKind } from '../types';
import { round2 } from './format';

export interface ImportDebt { creditor: string; kind: DebtKind; category: string; notes?: string | null; installments: Array<{ amount: number; dueDate: string }> }
export interface ImportFixed { description: string; amount: number; dueDay: number; category: string }
export interface ImportPayload { debts: ImportDebt[]; fixed: ImportFixed[] }

export const IMPORT_PREFIX = 'importar.';
const KINDS: DebtKind[] = ['acordo', 'faculdade', 'cartao', 'emprestimo', 'financiamento', 'contas', 'pessoal', 'outro'];

const toB64url = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/** Compacta: d = dívidas [credor, tipo, categoria, nota, [[valor, data], …]]; f = fixas [descrição, valor, dia, categoria]. */
export function encodeImport(p: ImportPayload) {
  return IMPORT_PREFIX + toB64url(JSON.stringify({ v: 1, d: p.debts.map((d) => [d.creditor, d.kind, d.category, d.notes ?? '', d.installments.map((i) => [i.amount, i.dueDate])]), f: p.fixed.map((f) => [f.description, f.amount, f.dueDay, f.category]) }));
}

const isDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (s: unknown, max: number) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

/** Lê e valida o link. Ignora o que estiver malformado; devolve null se nada servir. */
export function decodeImport(param: string): ImportPayload | null {
  if (!param.startsWith(IMPORT_PREFIX)) return null;
  let raw: any;
  try { raw = JSON.parse(fromB64url(param.slice(IMPORT_PREFIX.length))); } catch { return null; }
  if (!raw || raw.v !== 1) return null;
  const debts: ImportDebt[] = (Array.isArray(raw.d) ? raw.d : []).slice(0, 50).flatMap((d: any) => {
    if (!Array.isArray(d)) return [];
    const creditor = str(d[0], 60);
    const installments = (Array.isArray(d[4]) ? d[4] : []).slice(0, 360).filter((i: any) => Array.isArray(i) && Number(i[0]) > 0 && isDate(i[1])).map((i: any) => ({ amount: round2(Number(i[0])), dueDate: i[1] }));
    if (!creditor || !installments.length) return [];
    return [{ creditor, kind: (KINDS as string[]).includes(d[1]) ? d[1] : 'outro', category: str(d[2], 40) || 'Outros', notes: str(d[3], 200) || null, installments }];
  });
  const fixed: ImportFixed[] = (Array.isArray(raw.f) ? raw.f : []).slice(0, 50).flatMap((f: any) => {
    if (!Array.isArray(f)) return [];
    const description = str(f[0], 60); const amount = Number(f[1]); const dueDay = Math.round(Number(f[2]));
    return description && amount > 0 && dueDay >= 1 && dueDay <= 31 ? [{ description, amount: round2(amount), dueDay, category: str(f[3], 40) || 'Outros' }] : [];
  });
  return debts.length || fixed.length ? { debts, fixed } : null;
}

/** Parcelas mensais a partir de uma data (mesmo dia; ajusta fim de mês). */
export function monthly(amount: number, first: string, count: number) {
  const [y, m, d] = first.split('-').map(Number);
  return Array.from({ length: count }, (_, k) => {
    const dt = new Date(y, m - 1 + k, 1);
    const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
    return { amount, dueDate: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}` };
  });
}
