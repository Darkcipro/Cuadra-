import { Plus, Save, Search, ShoppingCart, Store, Trash2, X } from 'lucide-react';
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BAKERY_PURCHASE_CATALOG } from '../lib/bakeryCatalog';
import type { IngredientPriceInput, RestockBatchLine, RestockBatchOptions } from '../lib/dataService';
import { formatMoney, formatQty, getStockStatus, getStockStatusLabel } from '../lib/format';
import { buildPriceIndex, findMatchingPrices, findStorePrice, resolveBestPrice } from '../lib/priceMatch';
import { formatWeightHint } from '../lib/units';
import { roundAmount, roundQty, todayISO } from '../lib/validation';
import {
  FIELD_LIMITS,
  INVENTORY_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  type CurrencyCode,
  type IngredientPrice,
  type InventoryItem,
  type PaymentMethod,
  type Supermarket,
  type TransactionStatus,
} from '../types';

interface RestockViewProps {
  items: InventoryItem[];
  supermarkets: Supermarket[];
  ingredientPrices: IngredientPrice[];
  currency: CurrencyCode;
  loading: boolean;
  onAddSupermarket: (name: string) => Promise<Supermarket>;
  onDeleteSupermarket: (supermarket: Supermarket) => void;
  onSavePrice: (input: IngredientPriceInput) => Promise<void>;
  onRestock: (
    lines: RestockBatchLine[],
    options: RestockBatchOptions,
    savePrices: boolean
  ) => Promise<{ updated: number; created: number; totalSpent: number }>;
  onGoToInventory: () => void;
}

interface CustomDraftLine {
  id: string;
  name: string;
  purchaseUnit: 'lb' | 'kg' | 'L' | 'unidad';
  qty: string;
  unitPrice: string;
}

interface UnifiedPurchaseEntry {
  key: string;
  sku: string;
  name: string;
  category: string;
  inventoryUnit: string;
  purchaseUnitLabel: string;
  conversionFactor: number;
  priceNote: string;
  presets: number[];
  defaultMinStock: number;
  location: string;
  inventoryItem?: InventoryItem;
}

const CUSTOM_UNIT_META: Record<'lb' | 'kg' | 'L' | 'unidad', { invUnit: string; factor: number; label: string }> = {
  lb: { invUnit: 'g', factor: 454, label: 'lb (→ 454 g)' },
  kg: { invUnit: 'g', factor: 1000, label: 'kg (→ 1,000 g)' },
  L: { invUnit: 'ml', factor: 1000, label: 'L (→ 1,000 ml)' },
  unidad: { invUnit: 'unidad', factor: 1, label: 'unidad' },
};

function inferPurchaseMeta(unit: string): {
  purchaseUnitLabel: string;
  conversionFactor: number;
  priceNote: string;
  presets: number[];
} {
  const u = unit.toLowerCase().trim();
  if (u === 'g' || u === 'gr' || u === 'gramo' || u === 'gramos') {
    return {
      purchaseUnitLabel: 'lb',
      conversionFactor: 454,
      priceNote: 'Conversión automática a gramos',
      presets: [1, 2, 5, 10],
    };
  }
  if (u === 'ml' || u === 'cc') {
    return {
      purchaseUnitLabel: 'L',
      conversionFactor: 1000,
      priceNote: 'Conversión automática a ml',
      presets: [0.5, 1, 2],
    };
  }
  if (u === 'kg' || u === 'kilo' || u === 'kilogramo') {
    return {
      purchaseUnitLabel: 'kg',
      conversionFactor: 1,
      priceNote: 'Compra directa por kg',
      presets: [1, 2, 5],
    };
  }
  if (u === 'lb' || u === 'lbs' || u === 'libra' || u === 'libras') {
    return {
      purchaseUnitLabel: 'lb',
      conversionFactor: 1,
      priceNote: 'Compra directa por libra',
      presets: [1, 2, 5],
    };
  }
  if (u === 'l' || u === 'litro' || u === 'litros') {
    return {
      purchaseUnitLabel: 'L',
      conversionFactor: 1,
      priceNote: 'Compra directa por litro',
      presets: [1, 2, 4],
    };
  }
  if (u === 'oz' || u === 'onza' || u === 'onzas') {
    return {
      purchaseUnitLabel: 'oz',
      conversionFactor: 1,
      priceNote: 'Compra directa por onza',
      presets: [1, 4, 8],
    };
  }
  return {
    purchaseUnitLabel: unit || 'unidad',
    conversionFactor: 1,
    priceNote: 'Compra directa por unidad',
    presets: [1, 6, 12],
  };
}

interface RestockRowProps {
  entry: UnifiedPurchaseEntry;
  qtyStr: string;
  priceStr: string;
  latestPrice: number;
  latestStore: string;
  savedCount: number;
  savingThis: boolean;
  currency: CurrencyCode;
  selectedStore: string;
  onPriceChange: (key: string, value: string) => void;
  onSaveSinglePrice: (entry: UnifiedPurchaseEntry) => void;
  onQtyChange: (key: string, value: string) => void;
  onAddPreset: (key: string, amount: number) => void;
}

const RestockRow = memo(function RestockRow({
  entry,
  qtyStr,
  priceStr,
  latestPrice,
  latestStore,
  savedCount,
  savingThis,
  currency,
  selectedStore,
  onPriceChange,
  onSaveSinglePrice,
  onQtyChange,
  onAddPreset,
}: RestockRowProps) {
  const inv = entry.inventoryItem;
  const status = inv ? getStockStatus(inv) : 'sin_stock';
  const qtyNum = Number(qtyStr || 0);
  const convertedAdded =
    Number.isFinite(qtyNum) && qtyNum > 0
      ? roundQty(qtyNum * entry.conversionFactor)
      : 0;
  const invHint = inv ? formatWeightHint(inv.quantity, inv.unit) : null;

  return (
    <tr className={convertedAdded > 0 ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'}>
      <td className="py-3 px-4 min-w-[210px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="font-medium text-slate-900">{entry.name}</p>
          {inv ? (
            <span className="text-[10px] font-medium text-[#0F5132] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
              Inventario
            </span>
          ) : (
            <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
              Catálogo
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500 mt-0.5">
          <span className="font-mono text-[11px] text-slate-400 mr-1.5">{entry.sku}</span>
          <span className="font-mono tabular-nums">
            {inv ? `${formatQty(inv.quantity)} ${inv.unit}` : '0 ' + entry.inventoryUnit}
            {invHint ? ` (≈ ${invHint})` : ''}
          </span>
          {' · '}
          <span
            className={
              status === 'sin_stock'
                ? 'text-red-700 font-medium'
                : status === 'bajo'
                  ? 'text-amber-700 font-medium'
                  : 'text-[#0F5132]'
            }
          >
            {inv ? getStockStatusLabel(status) : 'Se crea al sumar'}
          </span>
        </p>
        {latestPrice > 0 && (
          <p className="text-[11px] font-mono text-[#0F5132] mt-0.5">
            Actual: {formatMoney(latestPrice, currency)} ({latestStore})
            {savedCount > 1 ? ` · ${savedCount} superm.` : ''}
          </p>
        )}
      </td>

      <td className="py-3 px-3 text-xs whitespace-nowrap">
        <p className="font-mono font-semibold text-slate-700">
          1 {entry.purchaseUnitLabel} = {formatQty(entry.conversionFactor)} {entry.inventoryUnit}
        </p>
        <p className="text-[11px] text-slate-400 mt-0.5">{entry.priceNote}</p>
      </td>

      <td className="py-3 px-3 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1 justify-end">
          <input
            type="number"
            step="any"
            min="0"
            placeholder="0.00"
            value={priceStr}
            onChange={(e) => onPriceChange(entry.key, e.target.value)}
            aria-label={`Precio por ${entry.purchaseUnitLabel} de ${entry.name}`}
            className="w-24 px-2 py-1.5 text-right text-xs font-mono tabular-nums border border-slate-300 rounded-md bg-white focus:border-[#0F5132] outline-none"
          />
          <button
            type="button"
            disabled={savingThis || !Number(priceStr)}
            onClick={() => onSaveSinglePrice(entry)}
            title={
              selectedStore
                ? `Guardar precio en ${selectedStore}`
                : 'Agrega un supermercado primero'
            }
            aria-label={`Guardar precio de ${entry.name}`}
            className="inline-flex items-center justify-center w-7 h-7 text-[#0F5132] border border-slate-200 hover:bg-emerald-50 disabled:opacity-35 rounded-md transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
          </button>
        </div>
        <span className="block text-[10px] text-slate-400 mt-0.5">
          por {entry.purchaseUnitLabel}
        </span>
      </td>

      <td className="py-3 px-4 min-w-[200px]">
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            step="any"
            min="0"
            placeholder="0"
            value={qtyStr}
            onChange={(e) => onQtyChange(entry.key, e.target.value)}
            aria-label={`Cantidad en ${entry.purchaseUnitLabel} de ${entry.name}`}
            className="w-20 px-2 py-1.5 text-xs font-mono font-semibold tabular-nums border border-slate-300 rounded-md bg-white focus:border-[#0F5132] outline-none"
          />
          <span className="text-xs text-slate-500">{entry.purchaseUnitLabel}</span>
          {entry.presets.slice(0, 2).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onAddPreset(entry.key, p)}
              className="px-1.5 py-1 text-[11px] font-mono text-slate-600 bg-slate-100 hover:bg-emerald-100 hover:text-[#0F5132] rounded transition-colors"
            >
              +{p}
            </button>
          ))}
        </div>
        {convertedAdded > 0 && (
          <p className="mt-1 text-[11px] font-mono font-semibold text-[#0F5132]">
            +{formatQty(convertedAdded)} {entry.inventoryUnit} → {formatMoney(qtyNum * Number(priceStr || 0), currency)}
          </p>
        )}
      </td>
    </tr>
  );
});

export function RestockView({
  items,
  supermarkets,
  ingredientPrices,
  currency,
  loading,
  onAddSupermarket,
  onDeleteSupermarket,
  onSavePrice,
  onRestock,
  onGoToInventory,
}: RestockViewProps) {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [categoryFilter, setCategoryFilter] = useState('todas');
  const [scopeFilter, setScopeFilter] = useState<'todos' | 'inventario' | 'bajo'>('todos');

  // Supermarket selection & inline creator
  const [selectedStore, setSelectedStore] = useState<string>('');
  const [newStoreName, setNewStoreName] = useState('');
  const [addingStore, setAddingStore] = useState(false);
  const [showNewStoreForm, setShowNewStoreForm] = useState(false);

  // Map by entry key -> purchase qty & editable unit price for the active store
  const [qtyBySku, setQtyBySku] = useState<Record<string, string>>({});
  const [priceBySku, setPriceBySku] = useState<Record<string, string>>({});
  const [savingSku, setSavingSku] = useState<string | null>(null);

  // Custom extra lines (anything bought by lb/kg/L not in the standard list)
  const [customLines, setCustomLines] = useState<CustomDraftLine[]>([]);
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState<'lb' | 'kg' | 'L' | 'unidad'>('lb');
  const [customQty, setCustomQty] = useState('1');
  const [customPrice, setCustomPrice] = useState('');

  // Checkout options
  const [purchaseDate, setPurchaseDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [logExpense, setLogExpense] = useState(true);
  const [savePricesOnCommit, setSavePricesOnCommit] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [expenseStatus, setExpenseStatus] = useState<TransactionStatus>('pagado');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Auto-select first saved supermarket when list loads if none chosen
  useEffect(() => {
    if (!selectedStore && supermarkets.length > 0) {
      setSelectedStore(supermarkets[0].name);
    } else if (
      selectedStore &&
      supermarkets.length > 0 &&
      !supermarkets.some((s) => s.name === selectedStore)
    ) {
      setSelectedStore(supermarkets[0].name);
    }
  }, [supermarkets, selectedStore]);

  // Smart index of saved prices across SKU, normalized name, and aliases
  const priceIndex = useMemo(() => buildPriceIndex(ingredientPrices), [ingredientPrices]);

  // Unified list: live Inventario items FIRST (always synced), then remaining catalog suggestions
  const catalogEntries = useMemo<UnifiedPurchaseEntry[]>(() => {
    const catBySku = new Map<string, (typeof BAKERY_PURCHASE_CATALOG)[number]>();
    const catByName = new Map<string, (typeof BAKERY_PURCHASE_CATALOG)[number]>();
    for (const ref of BAKERY_PURCHASE_CATALOG) {
      catBySku.set(ref.sku.toLowerCase().trim(), ref);
      catByName.set(ref.name.toLowerCase().trim(), ref);
    }

    const matchedCatSkus = new Set<string>();
    const entries: UnifiedPurchaseEntry[] = [];

    for (const item of items) {
      const skuKey = item.sku.toLowerCase().trim();
      const nameKey = item.name.toLowerCase().trim();
      const ref = catBySku.get(skuKey) || catByName.get(nameKey);
      if (ref) {
        matchedCatSkus.add(ref.sku.toLowerCase().trim());
      }

      const sameUnit =
        ref && ref.inventoryUnit.toLowerCase().trim() === item.unit.toLowerCase().trim();
      const meta = sameUnit
        ? {
            purchaseUnitLabel: ref.purchaseUnitLabel,
            conversionFactor: ref.conversionFactor,
            priceNote: ref.priceNote,
            presets: ref.presets,
          }
        : inferPurchaseMeta(item.unit);

      entries.push({
        key: item.sku.trim() ? item.sku.trim() : `inv:${item.id}`,
        sku: item.sku.trim() || `INV-${item.id.slice(-4).toUpperCase()}`,
        name: item.name,
        category: item.category || ref?.category || INVENTORY_CATEGORIES[0],
        inventoryUnit: item.unit || ref?.inventoryUnit || 'unidad',
        purchaseUnitLabel: meta.purchaseUnitLabel,
        conversionFactor: meta.conversionFactor,
        priceNote: meta.priceNote,
        presets: meta.presets,
        defaultMinStock: item.minStock,
        location: item.location || ref?.location || 'Despensa',
        inventoryItem: item,
      });
    }

    for (const ref of BAKERY_PURCHASE_CATALOG) {
      if (matchedCatSkus.has(ref.sku.toLowerCase().trim())) continue;
      entries.push({
        key: ref.sku,
        sku: ref.sku,
        name: ref.name,
        category: ref.category,
        inventoryUnit: ref.inventoryUnit,
        purchaseUnitLabel: ref.purchaseUnitLabel,
        conversionFactor: ref.conversionFactor,
        priceNote: ref.priceNote,
        presets: ref.presets,
        defaultMinStock: ref.defaultMinStock,
        location: ref.location,
      });
    }

    return entries;
  }, [items]);

  // Populate editable prices when switching supermarket, when saved prices load, or when inventory changes
  useEffect(() => {
    setPriceBySku((prev) => {
      let changed = false;
      const next: Record<string, string> = {};
      for (const entry of catalogEntries) {
        const exactStore = selectedStore
          ? findStorePrice(ingredientPrices, entry.sku, entry.name, selectedStore)
          : undefined;
        const val = exactStore ? String(exactStore.unitPrice) : '';
        next[entry.key] = val;
        if (prev[entry.key] !== val) changed = true;
      }
      if (!changed && Object.keys(prev).length === Object.keys(next).length) {
        return prev;
      }
      return next;
    });
  }, [selectedStore, ingredientPrices, catalogEntries]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    catalogEntries.forEach((r) => set.add(r.category));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [catalogEntries]);

  const lowStockInventoryCount = useMemo(
    () =>
      catalogEntries.filter(
        (e) => e.inventoryItem && getStockStatus(e.inventoryItem) !== 'normal'
      ).length,
    [catalogEntries]
  );

  const filteredCatalog = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    return catalogEntries.filter((entry) => {
      if (scopeFilter === 'inventario' && !entry.inventoryItem) return false;
      if (
        scopeFilter === 'bajo' &&
        (!entry.inventoryItem || getStockStatus(entry.inventoryItem) === 'normal')
      ) {
        return false;
      }
      if (categoryFilter !== 'todas' && entry.category !== categoryFilter) return false;
      if (!term) return true;
      return (
        entry.name.toLowerCase().includes(term) ||
        entry.sku.toLowerCase().includes(term) ||
        entry.category.toLowerCase().includes(term)
      );
    });
  }, [catalogEntries, scopeFilter, deferredSearch, categoryFilter]);

  const activeCart = useMemo(() => {
    const list: RestockBatchLine[] = [];

    for (const ref of catalogEntries) {
      const q = Number(qtyBySku[ref.key] || 0);
      if (!Number.isFinite(q) || q <= 0) continue;
      const p = Number(priceBySku[ref.key] || 0);
      list.push({
        sku: ref.sku,
        name: ref.name,
        category: ref.category,
        inventoryUnit: ref.inventoryUnit,
        minStock: ref.defaultMinStock,
        location: ref.location,
        purchaseQty: q,
        purchaseUnitLabel: ref.purchaseUnitLabel,
        conversionFactor: ref.conversionFactor,
        unitPrice: Number.isFinite(p) && p >= 0 ? p : 0,
      });
    }

    for (const c of customLines) {
      const q = Number(c.qty || 0);
      if (!c.name.trim() || !Number.isFinite(q) || q <= 0) continue;
      const meta = CUSTOM_UNIT_META[c.purchaseUnit];
      const p = Number(c.unitPrice || 0);
      list.push({
        sku: `REP-${c.name.trim().slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X')}-${c.id.slice(-3)}`,
        name: c.name.trim(),
        category: INVENTORY_CATEGORIES[0],
        inventoryUnit: meta.invUnit,
        minStock: meta.invUnit === 'g' ? 454 : meta.invUnit === 'ml' ? 500 : 1,
        location: 'Despensa',
        purchaseQty: q,
        purchaseUnitLabel: c.purchaseUnit,
        conversionFactor: meta.factor,
        unitPrice: Number.isFinite(p) && p >= 0 ? p : 0,
      });
    }

    return list;
  }, [catalogEntries, qtyBySku, priceBySku, customLines]);

  const totalSpent = useMemo(
    () =>
      roundAmount(
        activeCart.reduce((acc, l) => acc + l.purchaseQty * Math.max(0, l.unitPrice), 0)
      ),
    [activeCart]
  );

  const handleCreateSupermarket = async () => {
    const trimmed = newStoreName.trim();
    if (!trimmed) return;
    setError('');
    setAddingStore(true);
    try {
      const created = await onAddSupermarket(trimmed);
      setSelectedStore(created.name);
      setNewStoreName('');
      setShowNewStoreForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo agregar el supermercado.');
    } finally {
      setAddingStore(false);
    }
  };

  const handlePriceChange = useCallback((key: string, value: string) => {
    setPriceBySku((prev) => ({ ...prev, [key]: value }));
  }, []);

  const priceBySkuRef = useRef(priceBySku);
  priceBySkuRef.current = priceBySku;

  const handleSaveSinglePrice = useCallback(
    async (ref: UnifiedPurchaseEntry) => {
      setError('');
      const val = Number(priceBySkuRef.current[ref.key] || 0);
      if (!selectedStore.trim()) {
        setShowNewStoreForm(true);
        setError('Primero agrega o selecciona un supermercado para guardar el precio.');
        return;
      }
      if (!Number.isFinite(val) || val <= 0) {
        setError(`Ingresa un precio mayor a 0 para "${ref.name}".`);
        return;
      }
      setSavingSku(ref.key);
      try {
        await onSavePrice({
          sku: ref.sku,
          itemName: ref.name,
          supermarketName: selectedStore.trim(),
          purchaseUnitLabel: ref.purchaseUnitLabel,
          conversionFactor: ref.conversionFactor,
          unitPrice: val,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo guardar el precio.');
      } finally {
        setSavingSku(null);
      }
    },
    [selectedStore, onSavePrice]
  );

  const handleSetQty = useCallback((sku: string, value: string) => {
    setQtyBySku((prev) => ({ ...prev, [sku]: value }));
  }, []);

  const handleAddPresetQty = useCallback((sku: string, amount: number) => {
    setQtyBySku((prev) => {
      const cur = Number(prev[sku] || 0);
      const next = roundQty((Number.isFinite(cur) && cur > 0 ? cur : 0) + amount);
      return { ...prev, [sku]: String(next) };
    });
  }, []);

  const handleAddCustom = () => {
    if (!customName.trim()) return;
    setCustomLines((prev) => [
      ...prev,
      {
        id: String(Date.now()).slice(-6),
        name: customName.trim(),
        purchaseUnit: customUnit,
        qty: Number(customQty) > 0 ? customQty : '1',
        unitPrice: customPrice,
      },
    ]);
    setCustomName('');
    setCustomQty('1');
    setCustomPrice('');
  };

  const handleCommit = async () => {
    setError('');
    if (activeCart.length === 0) {
      setError('Agrega al menos 1 ingrediente (ej. 1 lb de harina o 1 L de aceite) para reponer.');
      return;
    }
    const storeName = selectedStore.trim();
    if (savePricesOnCommit && !storeName && activeCart.some((l) => l.unitPrice > 0)) {
      setShowNewStoreForm(true);
      setError('Selecciona o agrega un supermercado para asociar los precios ingresados.');
      return;
    }

    setSaving(true);
    try {
      await onRestock(
        activeCart,
        {
          supplier: storeName || 'Proveedor general',
          purchaseDate,
          notes: notes.trim(),
          logExpense,
          paymentMethod,
          expenseStatus,
        },
        savePricesOnCommit && Boolean(storeName)
      );
      setQtyBySku({});
      setCustomLines([]);
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la reposición.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Main purchase catalog */}
      <div className="xl:col-span-8 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Reposición y precios por supermercado
              </h2>
              <p className="mt-1 text-xs text-slate-600 max-w-2xl">
                Todos los artículos de tu <strong>Inventario</strong> aparecen aquí automáticamente para reponerlos en un paso. Agrega tus <strong>supermercados</strong>, registra el precio real por <strong>lb</strong>, <strong>L</strong> o unidad y el sistema convierte las cantidades a tu despensa.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToInventory}
              className="text-xs font-medium text-[#0F5132] hover:underline whitespace-nowrap"
            >
              Ver despensa en gramos
            </button>
          </div>

          {/* Supermarket selector & creator */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Store className="w-4 h-4 text-[#0F5132]" aria-hidden="true" />
                <span>Supermercado / Proveedor activo para precios:</span>
              </div>
              <button
                type="button"
                onClick={() => setShowNewStoreForm((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Agregar supermercado
              </button>
            </div>

            {showNewStoreForm && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.supermarketName}
                  value={newStoreName}
                  onChange={(e) => setNewStoreName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCreateSupermarket();
                    }
                  }}
                  placeholder="Ej. Supermercados Nacional, La Sirena, PriceSmart, Colmado..."
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:border-[#0F5132] outline-none"
                />
                <button
                  type="button"
                  disabled={addingStore || !newStoreName.trim()}
                  onClick={() => void handleCreateSupermarket()}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-50 rounded-md whitespace-nowrap"
                >
                  {addingStore ? 'Guardando...' : 'Guardar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewStoreForm(false);
                    setNewStoreName('');
                  }}
                  aria-label="Cancelar"
                  className="p-1.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {supermarkets.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aún no tienes supermercados registrados. Haz clic en <strong>«Agregar supermercado»</strong> para crear el primero y comparar tus precios.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {supermarkets.map((store) => {
                  const active = selectedStore === store.name;
                  return (
                    <span
                      key={store.id}
                      className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-1 text-xs font-medium rounded-md border transition-colors ${
                        active
                          ? 'bg-[#0F5132] text-white border-[#0F5132]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedStore(store.name)}
                        className="whitespace-nowrap"
                      >
                        {store.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSupermarket(store)}
                        aria-label={`Quitar supermercado ${store.name}`}
                        title="Quitar supermercado"
                        className={`p-0.5 rounded ${
                          active ? 'hover:bg-white/20 text-white/80' : 'hover:bg-slate-200 text-slate-400'
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar harina, azúcar, aceite, mantequilla, huevos..."
                aria-label="Buscar ingrediente para reponer"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar categoría"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
            >
              <option value="todas">Todas las categorías</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setScopeFilter('todos')}
              className={`px-2.5 py-1 rounded-md font-medium border transition-colors ${
                scopeFilter === 'todos'
                  ? 'bg-[#0F5132] text-white border-[#0F5132]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Todos ({catalogEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('inventario')}
              className={`px-2.5 py-1 rounded-md font-medium border transition-colors ${
                scopeFilter === 'inventario'
                  ? 'bg-[#0F5132] text-white border-[#0F5132]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              En mi inventario ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('bajo')}
              className={`px-2.5 py-1 rounded-md font-medium border transition-colors ${
                scopeFilter === 'bajo'
                  ? 'bg-amber-700 text-white border-amber-700'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Stock bajo / sin stock ({lowStockInventoryCount})
            </button>
          </div>
        </div>

        {/* Table of restock items */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Ingrediente y stock actual</th>
                  <th className="py-3 px-3 whitespace-nowrap">Equivalencia</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">
                    Precio ({currency}){selectedStore ? ` · ${selectedStore}` : ''}
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">Cantidad a sumar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCatalog.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 px-4 text-center text-xs text-slate-500">
                      No hay artículos que coincidan con este filtro. Prueba cambiando la búsqueda o seleccionando <strong>Todos</strong>.
                    </td>
                  </tr>
                ) : (
                  filteredCatalog.map((ref) => {
                    const latest = resolveBestPrice(priceIndex, ref.sku, ref.name);
                    const matches = latest ? findMatchingPrices(priceIndex, ref.sku, ref.name) : [];
                    return (
                      <RestockRow
                        key={ref.key}
                        entry={ref}
                        qtyStr={qtyBySku[ref.key] || ''}
                        priceStr={priceBySku[ref.key] ?? ''}
                        latestPrice={latest ? latest.unitPrice : 0}
                        latestStore={latest ? latest.supermarketName : ''}
                        savedCount={matches.length}
                        savingThis={savingSku === ref.key}
                        currency={currency}
                        selectedStore={selectedStore}
                        onPriceChange={handlePriceChange}
                        onSaveSinglePrice={handleSaveSinglePrice}
                        onQtyChange={handleSetQty}
                        onAddPreset={handleAddPresetQty}
                      />
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Custom restock item adder */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Agregar otro ingrediente por lb / kg / L
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-600">Nombre</label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Ej. Harina integral, Almendras..."
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-600">Unidad compra</label>
              <select
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value as 'lb' | 'kg' | 'L' | 'unidad')}
                className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="lb">lb (→ 454 g)</option>
                <option value="kg">kg (→ 1,000 g)</option>
                <option value="L">L (→ 1,000 ml)</option>
                <option value="unidad">unidad</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600">Cantidad</label>
              <input
                type="number"
                step="any"
                min="0.1"
                value={customQty}
                onChange={(e) => setCustomQty(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600">Precio ({currency})</label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0.00"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-1">
              <button
                type="button"
                onClick={handleAddCustom}
                disabled={!customName.trim()}
                aria-label="Agregar ingrediente personalizado"
                className="w-full py-2 px-2 bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-40 text-white rounded-lg inline-flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {customLines.length > 0 && (
            <ul className="divide-y divide-slate-100 pt-2">
              {customLines.map((c) => {
                const meta = CUSTOM_UNIT_META[c.purchaseUnit];
                const converted = roundQty(Number(c.qty || 0) * meta.factor);
                return (
                  <li key={c.id} className="py-2 flex items-center justify-between text-xs">
                    <span className="text-slate-800">
                      <strong>{c.name}</strong> · {c.qty} {c.purchaseUnit} →{' '}
                      <span className="font-mono text-[#0F5132] font-semibold">
                        +{converted} {meta.invUnit}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setCustomLines((prev) => prev.filter((x) => x.id !== c.id))}
                      aria-label={`Quitar ${c.name}`}
                      className="p-1 text-slate-400 hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Sticky Purchase Summary */}
      <aside className="xl:col-span-4 xl:sticky xl:top-24 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-[#0F5132]" aria-hidden="true" />
            <span>Lista de compra ({activeCart.length})</span>
          </h2>
          {activeCart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQtyBySku({});
                setCustomLines([]);
              }}
              className="text-xs text-slate-500 hover:text-red-700"
            >
              Limpiar
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        {activeCart.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            Escribe cantidades en libras, litros o unidades a la izquierda para convertirlas y sumarlas a tu inventario.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 max-h-60 overflow-y-auto pr-1">
            {activeCart.map((line) => {
              const converted = roundQty(line.purchaseQty * line.conversionFactor);
              const sub = roundAmount(line.purchaseQty * line.unitPrice);
              return (
                <li key={`${line.sku}-${line.name}`} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{line.name}</p>
                    <p className="font-mono text-[11px] text-[#0F5132]">
                      {formatQty(line.purchaseQty)} {line.purchaseUnitLabel} → +{formatQty(converted)} {line.inventoryUnit}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-medium text-slate-800 whitespace-nowrap">
                    {formatMoney(sub, currency)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <div className="pt-3 border-t border-slate-200 space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-slate-600">Total compra</span>
            <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
              {formatMoney(totalSpent, currency)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            <div>
              <label htmlFor="restock-supplier" className="block text-[11px] font-medium text-slate-600">
                Supermercado / Proveedor
              </label>
              <div className="mt-1 flex gap-1.5">
                <select
                  id="restock-supplier"
                  value={selectedStore}
                  onChange={(e) => setSelectedStore(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
                >
                  <option value="">— Seleccionar supermercado —</option>
                  {supermarkets.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowNewStoreForm(true)}
                  title="Agregar nuevo supermercado"
                  aria-label="Agregar nuevo supermercado"
                  className="px-2.5 py-1.5 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="restock-date" className="block text-[11px] font-medium text-slate-600">
                Fecha
              </label>
              <input
                id="restock-date"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={savePricesOnCommit}
              onChange={(e) => setSavePricesOnCommit(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#0F5132]"
            />
            <span className="text-xs text-slate-700">
              Guardar estos precios para <strong>{selectedStore || 'el supermercado elegido'}</strong> y usarlos en Cotizaciones y Horneo
            </span>
          </label>

          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={logExpense}
              onChange={(e) => setLogExpense(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#0F5132]"
            />
            <span className="text-xs text-slate-700">
              Registrar como gasto de <strong>Compra de ingredientes</strong> en Contabilidad
            </span>
          </label>

          {logExpense && (
            <div className="grid grid-cols-2 gap-2">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                aria-label="Medio de pago de compra"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                  <option key={pm} value={pm}>
                    {PAYMENT_METHOD_LABELS[pm]}
                  </option>
                ))}
              </select>
              <select
                value={expenseStatus}
                onChange={(e) => setExpenseStatus(e.target.value as TransactionStatus)}
                aria-label="Estado del pago"
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="pagado">Pagado</option>
                <option value="pendiente">Pendiente</option>
              </select>
            </div>
          )}

          <div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Nota opcional (ej. Factura #...)"
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="button"
            onClick={handleCommit}
            disabled={saving || activeCart.length === 0}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-50 rounded-lg transition-colors"
          >
            {saving ? 'Sumando a despensa...' : 'Sumar a despensa y registrar compra'}
          </button>
          <p className="text-[11px] text-slate-400 leading-snug">
            Todos los precios se guardan según el supermercado que elijas para comparar costos reales.
          </p>
        </div>
      </aside>
    </div>
  );
}
