import { ArrowRight, Database, Download, FileSpreadsheet, Flame, Plus } from 'lucide-react';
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
import { exportFullReportToExcel } from '../lib/excel';
import {
  formatDateShort,
  formatMoney,
  formatMonthLabel,
  formatQty,
  getStockStatus,
  getStockStatusLabel,
} from '../lib/format';
import { formatPounds } from '../lib/units';
import {
  type AppView,
  type CurrencyCode,
  type InventoryItem,
  type ProductionBatch,
  type Recipe,
  type StockMovement,
  type Transaction,
} from '../types';

interface DashboardViewProps {
  items: InventoryItem[];
  movements: StockMovement[];
  transactions: Transaction[];
  recipes: Recipe[];
  productions: ProductionBatch[];
  currency: CurrencyCode;
  loading: boolean;
  onNavigate: (view: AppView) => void;
  onOpenNewItem: () => void;
  onOpenNewTransaction: (type: 'ingreso' | 'gasto') => void;
  onQuickAdjust: (item: InventoryItem, mode: 'entrada' | 'salida') => void;
  onBakeRecipe: (recipe: Recipe) => void;
  onSeedBakery: () => Promise<void>;
}

export function DashboardView({
  items,
  movements,
  transactions,
  recipes,
  productions,
  currency,
  loading,
  onNavigate,
  onOpenNewItem,
  onOpenNewTransaction,
  onQuickAdjust,
  onBakeRecipe,
  onSeedBakery,
}: DashboardViewProps) {
  const [seeding, setSeeding] = useState(false);

  const metrics = useMemo(() => {
    const lowOrOut = items.filter((it) => getStockStatus(it) !== 'normal');
    const outOfStockCount = items.filter((it) => it.quantity <= 0).length;
    const totalIncome = transactions
      .filter((t) => t.type === 'ingreso' && t.status === 'pagado')
      .reduce((acc, t) => acc + t.amount, 0);
    const totalExpense = transactions
      .filter((t) => t.type === 'gasto' && t.status === 'pagado')
      .reduce((acc, t) => acc + t.amount, 0);

    const currentMonth = new Date().toISOString().slice(0, 7);
    let lbsMonth = 0;
    let totalCostWithExp = 0;
    let totalLbsWithExp = 0;
    productions.forEach((p) => {
      if (p.productionDate.startsWith(currentMonth)) lbsMonth += p.pounds;
      if (p.totalCost > 0) {
        totalCostWithExp += p.totalCost;
        totalLbsWithExp += p.pounds;
      }
    });
    const avgCostPerLb = totalLbsWithExp > 0 ? totalCostWithExp / totalLbsWithExp : 0;

    return {
      totalItems: items.length,
      lowOrOut,
      outOfStockCount,
      netBalance: totalIncome - totalExpense,
      lbsMonth,
      avgCostPerLb,
    };
  }, [items, transactions, productions]);

  const chartData = useMemo(() => {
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

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedBakery();
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl" />
          ))}
        </div>
        <div className="h-80 bg-white border border-slate-200 rounded-xl" />
      </div>
    );
  }

  const isCompletelyEmpty = items.length === 0 && recipes.length === 0;

  if (isCompletelyEmpty) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-12 max-w-2xl">
        <h2 className="text-2xl font-semibold text-slate-900">
          Prepara tu base de repostería
        </h2>
        <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
          Con un solo clic creamos los <strong>39 ingredientes y empaques esenciales</strong> (todos con stock en <strong>0</strong>) y las <strong>6 recetas tradicionales calibradas para 1 lb</strong> (Vainilla, Chocolate, Marmoleado, Tres Leches, Zanahoria y Red Velvet) listas para descontar automáticamente al hornear.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Database className="w-4 h-4" aria-hidden="true" />
            {seeding ? 'Cargando base...' : 'Cargar base de repostería (en 0)'}
          </button>
          <button
            type="button"
            onClick={onOpenNewItem}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Agregar insumo manual
          </button>
          <button
            type="button"
            onClick={() => onNavigate('excel')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            Importar Excel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Libras producidas (mes)</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F5132]">
            {formatPounds(metrics.lbsMonth)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {recipes.length} recetas base de 1 lb
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Gasto promedio por libra</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {metrics.avgCostPerLb > 0 ? formatMoney(metrics.avgCostPerLb, currency) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Calculado sobre tandas con gasto
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Balance neto (cobrado)</p>
          <p
            className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
              metrics.netBalance < 0 ? 'text-red-700' : 'text-[#0F5132]'
            }`}
          >
            {formatMoney(metrics.netBalance, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Ingresos − Gastos liquidados
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Ingredientes por reponer</p>
          <p
            className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
              metrics.lowOrOut.length > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {metrics.lowOrOut.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.outOfStockCount} en 0 · de {metrics.totalItems} en despensa
          </p>
        </div>
      </div>

      {/* Main row: Cashflow chart + Quick Bake / Stock Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Ingresos y gastos ({currency})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Flujo de caja liquidado durante los últimos 6 meses
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenNewTransaction('ingreso')}
                className="px-3 py-1.5 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap"
              >
                + Venta / Ingreso
              </button>
              <button
                type="button"
                onClick={() => onOpenNewTransaction('gasto')}
                className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md transition-colors whitespace-nowrap"
              >
                − Gasto por lb / Compra
              </button>
            </div>
          </div>

          <div className="mt-6 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value) => formatMoney(Number(value), currency)}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Ingresos" fill="#0F5132" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="Gastos" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Por reponer</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventario')}
              className="text-xs font-medium text-[#0F5132] hover:underline whitespace-nowrap"
            >
              Ver despensa
            </button>
          </div>

          {metrics.lowOrOut.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm font-medium text-slate-700">Despensa completa</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Todos tus ingredientes están por encima del mínimo.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 flex-1">
              {metrics.lowOrOut.slice(0, 6).map((item) => {
                const status = getStockStatus(item);
                return (
                  <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{item.name}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {formatQty(item.quantity)} {item.unit} ·{' '}
                        <span className={status === 'sin_stock' ? 'text-red-700 font-medium' : 'text-amber-700 font-medium'}>
                          {item.quantity <= 0 ? 'En 0' : getStockStatusLabel(status)}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickAdjust(item, 'entrada')}
                      title={`Sumar ${item.name}`}
                      className="px-2.5 py-1.5 text-xs font-medium text-[#0F5132] border border-slate-200 hover:bg-emerald-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      + Sumar
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Bottom row: Recent productions + Quick bakery actions */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Últimas tandas horneadas
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('produccion')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132] hover:underline whitespace-nowrap"
            >
              Ir a Producción
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {productions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Aún no has registrado bizcochos horneados. Usa el botón de abajo para producir 1 lb y descontar automáticamente.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Fecha</th>
                    <th className="py-3 px-4">Receta</th>
                    <th className="py-3 px-4">Sabor</th>
                    <th className="py-3 px-4 text-right">Libras</th>
                    <th className="py-3 px-6 text-right">Gasto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {productions.slice(0, 6).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-6 text-xs text-slate-500 font-mono whitespace-nowrap">
                        {formatDateShort(p.productionDate)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{p.recipeName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{p.flavor}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#0F5132] whitespace-nowrap">
                        {formatPounds(p.pounds)}
                      </td>
                      <td className="py-3 px-6 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {p.totalCost > 0 ? formatMoney(p.totalCost, currency) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Acciones de repostería</h2>
            <p className="text-xs text-slate-500 mt-1">
              Atajos rápidos para tu operación diaria por libras.
            </p>
            <div className="mt-4 space-y-2.5">
              {recipes.length > 0 && (
                <button
                  type="button"
                  onClick={() => onBakeRecipe(recipes[0])}
                  className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium text-[#0F5132] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Flame className="w-4 h-4" aria-hidden="true" />
                    Hornear / descontar receta
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('recetas')}
                className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Plus className="w-4 h-4 text-[#0F5132]" aria-hidden="true" />
                  Ver o editar recetas
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleSeed}
                disabled={seeding}
                className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Database className="w-4 h-4 text-slate-600" aria-hidden="true" />
                  {seeding ? 'Sincronizando...' : 'Completar base esencial (en 0)'}
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => exportFullReportToExcel(items, movements, transactions)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Descargar reporte Excel completo
          </button>
        </div>
      </div>
    </div>
  );
}
