import { describe, expect, it } from 'vitest';
import { decodeImport, encodeImport, monthly, type ImportPayload } from './debtImport';

/** Dívidas enviadas pelo usuário em 04/12/2026. */
export const DIVIDAS_DEZEMBRO: ImportPayload = {
  debts: [
    { creditor: 'Santander', kind: 'emprestimo', category: 'Empréstimos', installments: [{ amount: 669.34, dueDate: '2026-12-05' }] },
    { creditor: 'Nubank', kind: 'cartao', category: 'Cartão de crédito', installments: [{ amount: 1190.9, dueDate: '2026-12-11' }] },
    { creditor: 'Cartão Bradesco', kind: 'cartao', category: 'Cartão de crédito', installments: [{ amount: 2013.42, dueDate: '2026-12-15' }] },
    { creditor: 'Advogado', kind: 'outro', category: 'Outros', notes: '1 parcela atrasada + 5 parcelas (todo dia 20)', installments: [{ amount: 3200, dueDate: '2026-11-20' }, ...monthly(3200, '2026-12-20', 5)] },
    { creditor: 'Banco Pan', kind: 'emprestimo', category: 'Empréstimos', notes: '4 parcelas atrasadas com juros (R$ 2.789,88) + 14 restantes (todo dia 26)', installments: [...monthly(697.47, '2026-08-26', 4), ...monthly(634.84, '2026-12-26', 14)] },
    { creditor: 'Mercado Pago (Pix)', kind: 'emprestimo', category: 'Empréstimos', notes: 'Vencida, sem data — vale negociar desconto', installments: [{ amount: 472.52, dueDate: '2026-11-30' }, { amount: 266.15, dueDate: '2026-11-30' }] },
    { creditor: 'Loft – seguro da casa', kind: 'contas', category: 'Moradia', notes: 'Vencida, sem data — vale negociar desconto', installments: [{ amount: 1222.51, dueDate: '2026-11-30' }] },
    { creditor: 'Estácio (valores atualizados)', kind: 'faculdade', category: 'Educação', notes: 'Vencida, sem data — negociar pelo portal ou Serasa', installments: [{ amount: 3627.65, dueDate: '2026-11-30' }, { amount: 3643.82, dueDate: '2026-11-30' }] },
    { creditor: 'Meu pai', kind: 'pessoal', category: 'Empréstimos', notes: 'Sem data combinada', installments: [{ amount: 215, dueDate: '2026-11-30' }] },
    { creditor: 'Conserto do Fox', kind: 'outro', category: 'Veículo', notes: 'Radiador R$ 200 + instalação R$ 200 + kit de tucho R$ 420', installments: [{ amount: 820, dueDate: '2026-12-31' }] },
  ],
  fixed: [{ description: 'Terreno', amount: 500, dueDay: 10, category: 'Moradia' }],
};

const sum = (p: ImportPayload) => Math.round(p.debts.reduce((s, d) => s + d.installments.reduce((t, i) => t + i.amount, 0), 0) * 100) / 100;

describe('link de importação de dívidas', () => {
  it('ida e volta sem perder nada (com acentos)', () => {
    const link = encodeImport(DIVIDAS_DEZEMBRO);
    expect(link).toMatch(/^importar\.[A-Za-z0-9_-]+$/);
    expect(decodeImport(link)).toEqual({ ...DIVIDAS_DEZEMBRO, debts: DIVIDAS_DEZEMBRO.debts.map((d) => ({ notes: null, ...d })) });
  });
  it('os valores batem com a conta do usuário', () => {
    expect(sum(DIVIDAS_DEZEMBRO)).toBe(45018.95);
    expect(sum(DIVIDAS_DEZEMBRO) + 500).toBe(45518.95); // + terreno de dezembro
    const dez = DIVIDAS_DEZEMBRO.debts.flatMap((d) => d.installments).filter((i) => i.dueDate.startsWith('2026-12')).reduce((s, i) => s + i.amount, 0);
    expect(Math.round((dez + 500) * 100) / 100).toBe(8208.5 + 820); // R$ 8.208,50 com data + conserto do Fox no fim do mês
    const pan = DIVIDAS_DEZEMBRO.debts.find((d) => d.creditor === 'Banco Pan')!;
    expect(pan.installments.filter((i) => i.dueDate < '2026-12-01').reduce((s, i) => s + i.amount, 0)).toBeCloseTo(2789.88, 2);
    expect(pan.installments.at(-1)!.dueDate).toBe('2028-01-26');
  });
  it('link cortado ou adulterado não importa nada', () => {
    expect(decodeImport('importar.xyz')).toBeNull();
    expect(decodeImport('outra-coisa')).toBeNull();
    const bad = encodeImport({ debts: [{ creditor: '', kind: 'outro', category: 'x', installments: [{ amount: 10, dueDate: '2026-01-01' }] }], fixed: [{ description: 'x', amount: -1, dueDay: 40, category: '' }] });
    expect(decodeImport(bad)).toBeNull();
  });
  it('parcelas mensais ajustam fim de mês', () => {
    expect(monthly(10, '2027-01-31', 3).map((i) => i.dueDate)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });
});
