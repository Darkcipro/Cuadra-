import { Database, Download, Flame, Plus, Receipt, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { exportProductionsToExcel } from '../lib/excel';
import { formatDateShort, formatMoney } from '../lib/format';
import { formatPounds } from '../lib/units';
import type { CurrencyCode, ProductionBatch, Recipe } from '../types';

interface ProductionViewProps {
  recipes: Recipe[];
  productions: ProductionBatch[];
  currency: CurrencyCode;
  loading: boolean;
  onBakeRecipe: (recipe: Recipe) => void;
  onViewInvoice: (batch: ProductionBatch) => void;
  onSeedBakery: () => Promise<void>;
  onDeleteProduction: (batch: ProductionBatch) => void;
  onGoToRecipes: () => void;
}

export function ProductionView({
  recipes,
  productions,
  currency,
  loading,
  onBakeRecipe,
  onViewInvoice,
  onSeedBakery,
  onDeleteProduction,
  onGoToRecipes,
}: ProductionViewProps) {
  const [seeding, setSeeding] = useState(false);

  const stats = useMemo(() => {
    const currentMonth = new Date().toISOString().slice(0, 7);
    let totalLbsAll = 0;
    let totalLbsMonth = 0;
    let totalCostWithExpense = 0;
    let totalLbsWithExpense = 0;
    let totalBilled = 0;
    let totalProfit = 0;
    let billedPending = 0;

    productions.forEach((p) => {
      totalLbsAll += p.pounds;
      if (p.productionDate.startsWith(currentMonth)) {
        totalLbsMonth += p.pounds;
      }
      if (p.totalCost > 0) {
        totalCostWithExpense += p.totalCost;
        totalLbsWithExpense += p.pounds;
      }
      if ((p.salePrice || 0) > 0 && p.paymentStatus !== 'no_facturado') {
        totalBilled += p.salePrice || 0;
        totalProfit += p.profit || 0;
        if (p.paymentStatus === 'pendiente') {
          billedPending += p.salePrice || 0;
        }
      }
    });

    const avgCostPerLb =
      totalLbsWithExpense > 0 ? totalCostWithExpense / totalLbsWithExpense : 0;

    return {
      totalBatches: productions.length,
      totalLbsAll,
      totalLbsMonth,
      totalCostWithExpense,
      avgCostPerLb,
      totalBilled,
      totalProfit,
      billedPending,
    };
  }, [productions]);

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
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPIs focused on pounds, billed sales & cost per pound */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Libras horneadas este mes</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F5132]">
            {formatPounds(stats.totalLbsMonth)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Total acumulado: {formatPounds(stats.totalLbsAll)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Facturado (ventas)</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F5132]">
            {formatMoney(stats.totalBilled, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {stats.billedPending > 0
              ? `Por cobrar: ${formatMoney(stats.billedPending, currency)}`
              : 'Todo cobrado al día'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Ganancia acumulada</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F5132]">
            {formatMoney(stats.totalProfit, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Costo total: {formatMoney(stats.totalCostWithExpense, currency)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Tandas registradas</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {stats.totalBatches}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {recipes.length} recetas listas desde 1/4 lb
          </p>
        </div>
      </div>

      {/* Quick Bake Launchpad */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Hornear, descontar y facturar automáticamente
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Elige una receta, define el peso desde 1/4 lb hasta 5 lb y registra el pago directo o emite factura.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToRecipes}
            className="text-xs font-medium text-[#0F5132] hover:underline whitespace-nowrap"
          >
            Administrar recetas y precios
          </button>
        </div>

        {recipes.length === 0 ? (
          <div className="mt-6 p-8 border border-dashed border-slate-200 rounded-xl text-center">
            <p className="text-sm font-medium text-slate-800">
              Carga las recetas tradicionales y los 39 ingredientes base en 0
            </p>
            <p className="mt-1.5 text-xs text-slate-500 max-w-lg mx-auto">
              Con un clic tendrás harinas, azúcares, lácteos, grasas, huevos, saborizantes, rellenos y empaques listos con stock 0, más 6 recetas tradicionales calibradas para 1 lb.
            </p>
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              {seeding ? 'Cargando base...' : 'Cargar base de repostería (en 0)'}
            </button>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {recipes.map((recipe) => {
              const firstTier = recipe.priceTiers && recipe.priceTiers.length > 0 ? recipe.priceTiers[0] : null;
              return (
                <div
                  key={recipe.id}
                  className="p-4 border border-slate-200 rounded-xl flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {recipe.flavor} · Base {formatPounds(recipe.basePounds)} · {recipe.ingredients.length} ingr.
                    </p>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900">{recipe.name}</h3>
                    {firstTier && firstTier.price > 0 ? (
                      <p className="mt-1 text-xs font-mono tabular-nums text-[#0F5132] font-medium">
                        Desde {formatPounds(firstTier.pounds)}: {formatMoney(firstTier.price, currency)}
                      </p>
                    ) : recipe.yieldNote ? (
                      <p className="mt-1 text-xs text-slate-500 line-clamp-1">{recipe.yieldNote}</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => onBakeRecipe(recipe)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    Hornear / Facturar
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">
            Historial de producción y facturación
          </h2>
          <button
            type="button"
            onClick={() => exportProductionsToExcel(productions)}
            disabled={productions.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Exportar Excel
          </button>
        </div>

        {productions.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">
              Todavía no has horneado ninguna tanda. Al confirmar una receta arriba, aquí verás las libras producidas, la factura y el estado de pago.
            </p>
            {recipes.length > 0 && (
              <button
                type="button"
                onClick={() => onBakeRecipe(recipes[0])}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Registrar primera tanda
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 whitespace-nowrap">Fecha</th>
                  <th className="py-3 px-4 whitespace-nowrap">Factura</th>
                  <th className="py-3 px-4">Receta y sabor</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Peso</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Producción</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Ganancia</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total</th>
                  <th className="py-3 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productions.map((batch) => {
                  const hasInvoice = batch.paymentStatus !== 'no_facturado' && (batch.salePrice || 0) > 0;
                  return (
                    <tr key={batch.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {formatDateShort(batch.productionDate)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {batch.invoiceNumber || '—'}
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <p className="font-medium text-slate-900">{batch.recipeName}</p>
                        <p className="text-xs text-slate-500">
                          Sabor: {batch.flavor}
                          {batch.notes ? ` · ${batch.notes}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {batch.customerOrOrder || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#0F5132] whitespace-nowrap">
                        {formatPounds(batch.pounds)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {batch.totalCost > 0 ? formatMoney(batch.totalCost, currency) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#0F5132] font-medium whitespace-nowrap">
                        {(batch.profit || 0) > 0 ? formatMoney(batch.profit || 0, currency) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {hasInvoice ? formatMoney(batch.salePrice || 0, currency) : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        {batch.paymentStatus === 'pagado' ? (
                          <span className="text-[#0F5132]">Pagado</span>
                        ) : batch.paymentStatus === 'pendiente' ? (
                          <span className="text-amber-700">Pendiente</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {hasInvoice && (
                            <button
                              type="button"
                              onClick={() => onViewInvoice(batch)}
                              title="Ver / imprimir factura"
                              aria-label={`Ver factura ${batch.invoiceNumber || batch.recipeName}`}
                              className="inline-flex items-center justify-center w-8 h-8 text-[#0F5132] hover:bg-emerald-50 rounded-md transition-colors"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteProduction(batch)}
                            title="Eliminar registro de producción"
                            aria-label={`Eliminar producción ${batch.recipeName}`}
                            className="inline-flex items-center justify-center w-8 h-8 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
