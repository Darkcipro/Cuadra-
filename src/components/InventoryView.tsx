import {
  Database,
  Download,
  FileSpreadsheet,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { exportInventoryToExcel } from '../lib/excel';
import { formatMoney, formatQty, getStockStatus, getStockStatusLabel } from '../lib/format';
import { buildPriceIndex, resolveBestPrice } from '../lib/priceMatch';
import { formatWeightHint } from '../lib/units';
import type { CurrencyCode, IngredientPrice, InventoryItem, MovementType } from '../types';

interface InventoryViewProps {
  items: InventoryItem[];
  ingredientPrices: IngredientPrice[];
  currency: CurrencyCode;
  loading: boolean;
  onAddNew: () => void;
  onEdit: (item: InventoryItem) => void;
  onDelete: (item: InventoryItem) => void;
  onAdjust: (item: InventoryItem, mode: MovementType) => void;
  onGoToExcel: () => void;
  onSeedBakery: () => Promise<void>;
}

type StockFilter = 'todos' | 'normal' | 'bajo' | 'sin_stock';

interface InventoryRowProps {
  item: InventoryItem;
  savedPrice?: IngredientPrice;
  currency: CurrencyCode;
  onEdit: (item: InventoryItem) => void;
  onDelete: (item: InventoryItem) => void;
  onAdjust: (item: InventoryItem, mode: MovementType) => void;
}

const InventoryRow = memo(function InventoryRow({
  item,
  savedPrice,
  currency,
  onEdit,
  onDelete,
  onAdjust,
}: InventoryRowProps) {
  const status = getStockStatus(item);
  const eqHint = formatWeightHint(item.quantity, item.unit);
  return (
    <tr className="hover:bg-slate-50/80 transition-colors">
      <td className="py-3 px-5 font-mono text-xs text-slate-500 whitespace-nowrap">
        {item.sku}
      </td>
      <td className="py-3 px-4 min-w-[200px]">
        <p className="font-medium text-slate-900">{item.name}</p>
        {savedPrice ? (
          <p className="text-[11px] font-mono text-[#0F5132] truncate max-w-xs">
            {formatMoney(savedPrice.unitPrice, currency)} / {savedPrice.purchaseUnitLabel} · {savedPrice.supermarketName}
          </p>
        ) : item.notes ? (
          <p className="text-xs text-slate-400 truncate max-w-xs" title={item.notes}>
            {item.notes}
          </p>
        ) : null}
      </td>
      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
        {item.category}
      </td>
      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
        {item.location || '—'}
      </td>
      <td className="py-3 px-4 text-right whitespace-nowrap">
        <span className="font-mono font-semibold tabular-nums text-slate-900">
          {formatQty(item.quantity)}
        </span>{' '}
        <span className="text-xs text-slate-500">{item.unit}</span>
        {eqHint && (
          <span className="block text-[11px] font-mono text-slate-400 tabular-nums">
            ≈ {eqHint}
          </span>
        )}
      </td>
      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
        {formatQty(item.minStock)}
      </td>
      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
        <span
          className={
            status === 'sin_stock'
              ? 'text-red-700'
              : status === 'bajo'
              ? 'text-amber-700'
              : 'text-[#0F5132]'
          }
        >
          {item.quantity <= 0 ? 'En 0' : getStockStatusLabel(status)}
        </span>
      </td>
      <td className="py-3 px-5 text-right whitespace-nowrap">
        <div className="inline-flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => onAdjust(item, 'entrada')}
            title="Sumar cantidad"
            aria-label={`Sumar stock a ${item.name}`}
            className="inline-flex items-center justify-center w-8 h-8 text-[#0F5132] border border-slate-200 hover:bg-emerald-50 rounded-md transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAdjust(item, 'salida')}
            disabled={item.quantity <= 0}
            title="Restar o asignar cantidad"
            aria-label={`Restar stock a ${item.name}`}
            className="inline-flex items-center justify-center w-8 h-8 text-red-700 border border-slate-200 hover:bg-red-50 disabled:opacity-35 rounded-md transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(item)}
            title="Editar artículo"
            aria-label={`Editar ${item.name}`}
            className="inline-flex items-center justify-center w-8 h-8 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(item)}
            title="Quitar del inventario"
            aria-label={`Eliminar ${item.name}`}
            className="inline-flex items-center justify-center w-8 h-8 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
});

export function InventoryView({
  items,
  ingredientPrices,
  currency,
  loading,
  onAddNew,
  onEdit,
  onDelete,
  onAdjust,
  onGoToExcel,
  onSeedBakery,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [categoryFilter, setCategoryFilter] = useState('todas');
  const [statusFilter, setStatusFilter] = useState<StockFilter>('todos');
  const [seeding, setSeeding] = useState(false);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedBakery();
    } finally {
      setSeeding(false);
    }
  };

  const priceIndex = useMemo(() => buildPriceIndex(ingredientPrices), [ingredientPrices]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) => set.add(it.category));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [items]);

  const filtered = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'todas' && item.category !== categoryFilter) return false;
      const st = getStockStatus(item);
      if (statusFilter !== 'todos' && st !== statusFilter) return false;
      if (!term) return true;
      return (
        item.name.toLowerCase().includes(term) ||
        item.sku.toLowerCase().includes(term) ||
        item.category.toLowerCase().includes(term) ||
        (item.location || '').toLowerCase().includes(term)
      );
    });
  }, [items, deferredSearch, categoryFilter, statusFilter]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 animate-pulse">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-11 bg-slate-100 rounded-md" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar ingrediente, código o ubicación..."
              aria-label="Buscar en inventario"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrar por categoría"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
          >
            <option value="todas">Todas las familias</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                ['todos', 'Todos'],
                ['normal', 'Disponible'],
                ['bajo', 'Stock bajo'],
                ['sin_stock', 'En 0'],
              ] as [StockFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportInventoryToExcel(filtered)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Exportar
          </button>
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Nuevo insumo
          </button>
        </div>
      </div>

      {/* Table or Empty State */}
      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900">Tu despensa de repostería está vacía</h3>
          <p className="mt-2 text-sm text-slate-500 max-w-lg mx-auto">
            Carga en un clic los 39 componentes esenciales de una repostería pequeña (harinas, azúcares, lácteos, grasas, huevos, saborizantes, rellenos y empaques), todos iniciados en 0, junto con 6 recetas tradicionales de 1 lb.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              {seeding ? 'Cargando base...' : 'Cargar base de repostería (en 0)'}
            </button>
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Agregar manual
            </button>
            <button
              type="button"
              onClick={onGoToExcel}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              Importar Excel
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-700">Sin coincidencias con los filtros actuales</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('todas');
              setStatusFilter('todos');
            }}
            className="mt-3 text-sm font-medium text-[#0F5132] hover:underline"
          >
            Limpiar filtros
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>
              Mostrando <strong className="font-mono text-slate-800">{filtered.length}</strong> ingredientes e insumos
            </span>
            <span className="text-slate-400">
              Referencia: 1 lb = 454 g · 1 L = 1000 ml
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 whitespace-nowrap">Código</th>
                  <th className="py-3 px-4">Ingrediente / Insumo</th>
                  <th className="py-3 px-4 whitespace-nowrap">Familia</th>
                  <th className="py-3 px-4 whitespace-nowrap">Ubicación</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Stock</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Mín.</th>
                  <th className="py-3 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <InventoryRow
                    key={item.id}
                    item={item}
                    savedPrice={resolveBestPrice(priceIndex, item.sku, item.name)}
                    currency={currency}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onAdjust={onAdjust}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

