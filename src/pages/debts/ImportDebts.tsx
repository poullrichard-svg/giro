import { useMemo, useState } from 'react';
import { CheckCircle2, FileWarning, HandCoins, Repeat } from 'lucide-react';
import { useData } from '../../data/DataProvider';
import { useToast } from '../../data/toast';
import { newId } from '../../data/db';
import { Button, Card, Check, Empty, PageHeader } from '../../components/ui';
import { decodeImport } from '../../lib/debtImport';
import { kindLabel } from '../../lib/debts';
import { formatBRL, formatDate, localISODate } from '../../lib/format';
import { go } from '../../router';

/** Tela do link de importação: mostra tudo e só grava depois de confirmar. */
export function ImportDebts({ param }: { param: string }) {
  const { data, insert } = useData();
  const toast = useToast();
  const payload = useMemo(() => decodeImport(param), [param]);
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const dupDebt = (c: string) => data.debts.some((d) => same(d.creditor, c));
  const dupFixed = (n: string) => data.fixed.some((f) => same(f.description, n));
  const [skip, setSkip] = useState<Set<string>>(() => new Set([
    ...(payload?.debts ?? []).filter((d) => dupDebt(d.creditor)).map((d) => `d:${d.creditor}`),
    ...(payload?.fixed ?? []).filter((f) => dupFixed(f.description)).map((f) => `f:${f.description}`),
  ]));
  const [busy, setBusy] = useState(false);
  if (!payload) return <Empty icon={<FileWarning size={26} />} title="Link de importação inválido" text="O link pode ter sido cortado ao copiar. Peça um novo." action={<Button onClick={() => go('dividas')}>Voltar</Button>} />;

  const today = localISODate();
  const toggle = (k: string) => setSkip((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const debts = payload.debts.filter((d) => !skip.has(`d:${d.creditor}`));
  const fixed = payload.fixed.filter((f) => !skip.has(`f:${f.description}`));
  const total = debts.reduce((s, d) => s + d.installments.reduce((t, i) => t + i.amount, 0), 0);
  const count = debts.length + fixed.length;

  const save = async () => {
    setBusy(true);
    const okD = debts.length ? await insert('debts', debts.map((d) => ({ creditor: d.creditor, kind: d.kind, category: d.category, notes: d.notes ?? null, monthlyRate: null, originalAmount: null, installments: d.installments.map((i) => ({ id: newId(), amount: i.amount, dueDate: i.dueDate, paidAt: null, transactionId: null })) }))) : [];
    const okF = fixed.length ? await insert('fixed', fixed.map((f) => ({ description: f.description, amount: f.amount, type: 'expense' as const, category: f.category, dueDay: f.dueDay }))) : [];
    setBusy(false);
    if (okD && okF) { toast(`${count} ${count === 1 ? 'item cadastrado' : 'itens cadastrados'}`); go('dividas'); }
  };

  return (
    <div>
      <PageHeader eyebrow="Importar" title="Conferir antes de cadastrar" subtitle="Desmarque o que não quiser. Nada é gravado até você confirmar." />
      <Card title={<><HandCoins size={14} className="text-orange-400" /> Dívidas ({payload.debts.length})</>}>
        <ul className="space-y-2" data-testid="import-debts">
          {payload.debts.map((d) => {
            const k = `d:${d.creditor}`; const on = !skip.has(k);
            const sum = d.installments.reduce((t, i) => t + i.amount, 0);
            const late = d.installments.filter((i) => i.dueDate < today).length;
            const next = d.installments.find((i) => i.dueDate >= today);
            return (
              <li key={k} className="flex min-w-0 items-start gap-3 rounded-2xl bg-white/[.03] p-3 ring-1 ring-white/[.05]">
                <Check checked={on} onChange={() => toggle(k)} label={`Cadastrar ${d.creditor}`} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center justify-between gap-2"><span className="truncate font-bold text-white">{d.creditor}</span><span className="shrink-0 font-mono text-sm font-extrabold text-white">{formatBRL(sum)}</span></p>
                  <p className="text-[11px] text-slate-400">{kindLabel(d.kind)} · {d.installments.length} {d.installments.length === 1 ? 'parcela' : 'parcelas'}{late ? ` · ${late} vencida${late > 1 ? 's' : ''}` : ''}{next ? ` · próxima ${formatDate(next.dueDate).slice(0, 5)}` : ''}</p>
                  {d.notes && <p className="text-[11px] text-slate-500">{d.notes}</p>}
                  {dupDebt(d.creditor) && <p className="text-[11px] font-bold text-amber-300">Você já tem uma dívida com esse nome — desmarcada para não duplicar.</p>}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      {payload.fixed.length > 0 && (
        <Card className="mt-4" title={<><Repeat size={14} className="text-sky-400" /> Contas fixas ({payload.fixed.length})</>}>
          <ul className="space-y-2">
            {payload.fixed.map((f) => {
              const k = `f:${f.description}`;
              return (
                <li key={k} className="flex items-center gap-3 rounded-2xl bg-white/[.03] p-3 ring-1 ring-white/[.05]">
                  <Check checked={!skip.has(k)} onChange={() => toggle(k)} label={`Cadastrar ${f.description}`} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-bold text-white">{f.description}</span><span className="text-[11px] text-slate-400">todo dia {f.dueDay} · {f.category}{dupFixed(f.description) ? ' · já existe, desmarcada' : ''}</span></span>
                  <span className="font-mono text-sm font-extrabold text-white">{formatBRL(f.amount)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <div className="sticky bottom-28 z-10 mt-4 md:bottom-4">
        <Button className="w-full" disabled={busy || count === 0} onClick={save}><CheckCircle2 size={16} /> {count ? `Cadastrar ${count} ${count === 1 ? 'item' : 'itens'} · ${formatBRL(total)} em dívidas` : 'Nada marcado'}</Button>
      </div>
      <button type="button" onClick={() => go('dividas')} className="label mx-auto mt-4 block text-slate-500">Cancelar</button>
    </div>
  );
}
