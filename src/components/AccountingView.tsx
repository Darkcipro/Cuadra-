import { CheckCircle2, Clock, Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { exportTransactionsToExcel } from '../lib/excel';
import { formatDateShort, formatMoney, formatMonthLabel } from '../lib/format';
import {
  PAYMENT_METHOD_LABELS,
  type CurrencyCode,
  type Transaction,
  type TransactionStatus,
  type TransactionType,
} from '../types';

interface AccountingViewProps {
  transactions: Transaction[];
  currency: CurrencyCode;
  loading: boolean;
  onAddNew: (type: TransactionType) => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
  onToggleStatus: (tx: Transaction, nextStatus: TransactionStatus) => Promise<void>;
}

type TypeFilter = 'todos' | TransactionType;
type StatusFilter = 'todos' | TransactionStatus;

export function AccountingView({
  transactions,
  currency,
  loading,
  onAddNew,
  onEdit,
  onDelete,
  onToggleStatus,
}: AccountingViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('todos');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [monthFilter, setMonthFilter] = useState('todos');

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => set.add(t.date.slice(0, 7)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== 'todos' && t.type !== typeFilter) return false;
      if (statusFilter !== 'todos' && t.status !== statusFilter) return false;
      if (monthFilter !== 'todos' && t.date.slice(0, 7) !== monthFilter) return false;
      if (!term) return true;
      return (
        t.description.toLowerCase().includes(term) ||
        t.category.toLowerCase().includes(term) ||
        (t.reference || '').toLowerCase().includes(term) ||
        (t.notes || '').toLowerCase().includes(term)
      );
    });
  }, [transactions, search, typeFilter, statusFilter, monthFilter]);

  const summary = useMemo(() => {
    let incomePaid = 0;
    let expensePaid = 0;
    let pendingIn = 0;
    let pendingOut = 0;

    const expenseByCat = new Map<string, number>();

    filtered.forEach((t) => {
      if (t.type === 'ingreso') {
        if (t.status === 'pagado') incomePaid += t.amount;
        else pendingIn += t.amount;
      } else {
        if (t.status === 'pagado') expensePaid += t.amount;
        else pendingOut += t.amount;
        expenseByCat.set(t.category, (expenseByCat.get(t.category) || 0) + t.amount);
      }
    });

    const topExpenses = Array.from(expenseByCat.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const totalExpenseAll = expensePaid + pendingOut;

    return {
      incomePaid,
      expensePaid,
      netBalance: incomePaid - expensePaid,
      pendingIn,
      pendingOut,
      topExpenses,
      totalExpenseAll,
    };
  }, [filtered]);

  const monthlyChart = useMemo(() => {
    const now = new Date();
    const months: string[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const buckets = new Map<string, { ingreso: number; gasto: number }>();
    months.forEach((m) => buckets.set(m, { ingreso: 0, gasto: 0 }));

    transactions.forEach((tx) => {
      if (tx.status !== 'pagado') return;
      const b = buckets.get(tx.date.slice(0, 7));
      if (b) {
        if (tx.type === 'ingreso') b.ingreso += tx.amount;
        else b.gasto += tx.amount;
      }
    });

    return months.map((m) => ({
      mes: formatMonthLabel(m),
      Ingresos: Number((buckets.get(m)?.ingreso || 0).toFixed(2)),
      Gastos: Number((buckets.get(m)?.gasto || 0).toFixed(2)),
    }));
  }, [transactions]);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl" />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Financial Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Ingresos cobrados</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F5132]">
            {formatMoney(summary.incomePaid, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Por cobrar: {formatMoney(summary.pendingIn, currency)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Gastos pagados</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-red-700">
            {formatMoney(summary.expensePaid, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Por pagar: {formatMoney(summary.pendingOut, currency)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Resultado neto</p>
          <p
            className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
              summary.netBalance < 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {formatMoney(summary.netBalance, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.netBalance >= 0 ? 'Saldo positivo del periodo' : 'Déficit del periodo'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <p className="text-xs font-medium text-slate-500">Registrar movimiento</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onAddNew('ingreso')}
              className="inline-flex items-center justify-center gap-1 py-2 px-2.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Ingreso
            </button>
            <button
              type="button"
              onClick={() => onAddNew('gasto')}
              className="inline-flex items-center justify-center gap-1 py-2 px-2.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Gasto
            </button>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      {transactions.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Comparativo mensual ({currency})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ingresos y gastos liquidados durante los últimos 6 meses
            </p>
            <div className="mt-5 h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="mes" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} width={56} />
                  <Tooltip
                    formatter={(value) => formatMoney(Number(value), currency)}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Ingresos" fill="#0F5132" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="Gastos" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900">Principales gastos</h2>
            <p className="text-xs text-slate-500 mt-0.5">Distribución por categoría filtrada</p>
            {summary.topExpenses.length === 0 ? (
              <p className="mt-8 text-sm text-slate-500">Sin gastos registrados en este filtro.</p>
            ) : (
              <ul className="mt-5 space-y-4">
                {summary.topExpenses.map(([cat, total]) => {
                  const pct = summary.totalExpenseAll > 0 ? Math.round((total / summary.totalExpenseAll) * 100) : 0;
                  return (
                    <li key={cat} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 truncate">{cat}</span>
                        <span className="font-mono tabular-nums text-slate-600 shrink-0 ml-2">
                          {formatMoney(total, currency)} · {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-red-600 rounded-full"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar concepto, categoría o factura..."
              aria-label="Buscar en contabilidad"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filtrar por mes"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
          >
            <option value="todos">Todos los meses</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filtrar por estado"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
          >
            <option value="todos">Todos los estados</option>
            <option value="pagado">Pagados</option>
            <option value="pendiente">Pendientes</option>
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['todos', 'Todos'],
                ['ingreso', 'Ingresos'],
                ['gasto', 'Gastos'],
              ] as [TypeFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  typeFilter === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => exportTransactionsToExcel(filtered)}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Exportar Excel
        </button>
      </div>

      {/* Ledger Table */}
      {transactions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900">Tu libro contable está listo</h3>
          <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
            Registra tus primeros ingresos (ventas, cobros) y gastos (compras, servicios, nómina) para obtener el balance de tu negocio.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onAddNew('ingreso')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors"
            >
              Registrar primer ingreso
            </button>
            <button
              type="button"
              onClick={() => onAddNew('gasto')}
              className="px-4 py-2 text-sm font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
            >
              Registrar primer gasto
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Sin registros que coincidan con los filtros seleccionados.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 whitespace-nowrap">Fecha</th>
                  <th className="py-3 px-4">Concepto</th>
                  <th className="py-3 px-4 whitespace-nowrap">Categoría</th>
                  <th className="py-3 px-4 whitespace-nowrap">Pago</th>
                  <th className="py-3 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Monto</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatDateShort(tx.date)}
                    </td>
                    <td className="py-3 px-4 min-w-[200px]">
                      <p className="font-medium text-slate-900">{tx.description}</p>
                      {(tx.reference || tx.notes) && (
                        <p className="text-xs text-slate-400 truncate max-w-xs">
                          {[tx.reference, tx.notes].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleStatus(tx, tx.status === 'pagado' ? 'pendiente' : 'pagado')
                        }
                        title="Cambiar estado de pago"
                        className={`inline-flex items-center gap-1 text-xs font-medium hover:underline whitespace-nowrap ${
                          tx.status === 'pagado' ? 'text-[#0F5132]' : 'text-amber-700'
                        }`}
                      >
                        {tx.status === 'pagado' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {tx.status === 'pagado' ? 'Pagado' : 'Pendiente'}
                      </button>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        tx.type === 'ingreso' ? 'text-[#0F5132]' : 'text-red-700'
                      }`}
                    >
                      {tx.type === 'ingreso' ? '+' : '−'}
                      {formatMoney(tx.amount, currency)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          title="Editar movimiento"
                          aria-label={`Editar ${tx.description}`}
                          className="inline-flex items-center justify-center w-8 h-8 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(tx)}
                          title="Eliminar movimiento"
                          aria-label={`Eliminar ${tx.description}`}
                          className="inline-flex items-center justify-center w-8 h-8 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
