import { AlertTriangle, Calculator, CheckCircle2, Flame, Receipt, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  FLAVOR_PRESETS,
  OPTIONAL_BAKERY_EXTRAS,
} from '../../lib/bakeryCatalog';
import { resolveRecipeIngredientStock, type ExecuteProductionInput } from '../../lib/dataService';
import { formatMoney, formatQty } from '../../lib/format';
import { convertQuantity, formatPounds, resolveTierPricing } from '../../lib/units';
import { roundAmount, roundQty, todayISO } from '../../lib/validation';
import {
  FIELD_LIMITS,
  PAYMENT_METHOD_LABELS,
  type CurrencyCode,
  type IngredientPrice,
  type InventoryItem,
  type PaymentMethod,
  type ProductionPaymentStatus,
  type Recipe,
  type TransactionStatus,
} from '../../types';

export interface BakePrefill {
  quoteId?: string;
  pounds: number;
  flavor: string;
  customerName: string;
  productionCost: number;
  profit: number;
  notes: string;
}

interface BakeModalProps {
  open: boolean;
  recipe: Recipe | null;
  inventoryItems: InventoryItem[];
  ingredientPrices: IngredientPrice[];
  currency: CurrencyCode;
  prefill?: BakePrefill | null;
  onClose: () => void;
  onExecute: (input: ExecuteProductionInput) => Promise<void>;
}

const POUND_PRESETS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5];

export function BakeModal({
  open,
  recipe,
  inventoryItems,
  ingredientPrices,
  currency,
  prefill,
  onClose,
  onExecute,
}: BakeModalProps) {
  const [pounds, setPounds] = useState('1');
  const [flavor, setFlavor] = useState('');
  const [productionDate, setProductionDate] = useState(todayISO());
  const [customerOrOrder, setCustomerOrOrder] = useState('');
  const [notes, setNotes] = useState('');

  // Toggleable ingredients / extras
  const [disabledSkus, setDisabledSkus] = useState<Set<string>>(new Set());
  const [selectedExtraIds, setSelectedExtraIds] = useState<Set<string>>(new Set());

  // Explicit Production Price + Profit inputs
  const [productionCostInput, setProductionCostInput] = useState('');
  const [profitInput, setProfitInput] = useState('');
  const [logExpense, setLogExpense] = useState(true);
  const [expenseMethod, setExpenseMethod] = useState<PaymentMethod>('efectivo');
  const [expenseStatus, setExpenseStatus] = useState<TransactionStatus>('pagado');

  // Billing / direct accounting option
  const [billingMode, setBillingMode] = useState<ProductionPaymentStatus>('pagado');
  const [saleMethod, setSaleMethod] = useState<PaymentMethod>('transferencia');

  const [tierNote, setTierNote] = useState<string>('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const poundsNum = useMemo(() => {
    const n = Number(pounds);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [pounds]);

  const resolvedRows = useMemo(() => {
    if (!recipe) return [];
    const baseRows = recipe.ingredients.map((ing) => {
      const check = resolveRecipeIngredientStock(ing, poundsNum || 1, recipe.basePounds, inventoryItems);
      return {
        key: `base-${ing.sku}-${ing.name}`,
        sku: ing.sku,
        name: ing.name,
        recipeUnit: ing.unit,
        isExtra: false,
        enabled: !disabledSkus.has(ing.sku),
        ...check,
      };
    });

    const extraRows = OPTIONAL_BAKERY_EXTRAS.filter((ex) => selectedExtraIds.has(ex.id)).map((ex) => {
      const fakeIng = {
        sku: ex.sku,
        name: ex.name,
        quantityPerBase: ex.quantityPerLb,
        unit: ex.unit,
      };
      const check = resolveRecipeIngredientStock(fakeIng, poundsNum || 1, 1, inventoryItems);
      return {
        key: `extra-${ex.id}`,
        sku: ex.sku,
        name: ex.name,
        recipeUnit: ex.unit,
        isExtra: true,
        enabled: true,
        ...check,
      };
    });

    return [...baseRows, ...extraRows];
  }, [recipe, poundsNum, inventoryItems, disabledSkus, selectedExtraIds]);

  // Estimate cost from user's own saved supermarket prices (lowest price per SKU)
  const savedPricesEstimatedCost = useMemo(() => {
    const bestBySku = new Map<string, IngredientPrice>();
    for (const p of ingredientPrices) {
      if (p.unitPrice <= 0 || p.conversionFactor <= 0) continue;
      const k = p.sku.toLowerCase().trim();
      const prev = bestBySku.get(k);
      if (!prev || p.unitPrice / p.conversionFactor < prev.unitPrice / prev.conversionFactor) {
        bestBySku.set(k, p);
      }
    }
    let sum = 0;
    for (const row of resolvedRows) {
      if (!row.enabled) continue;
      const best = bestBySku.get(row.sku.toLowerCase().trim());
      if (!best || best.conversionFactor <= 0) continue;
      const invUnit = row.item ? row.item.unit : row.recipeUnit;
      const qtyInInvUnit = convertQuantity(row.requiredInRecipeUnit, row.recipeUnit, invUnit);
      sum += qtyInInvUnit * (best.unitPrice / best.conversionFactor);
    }
    return roundAmount(sum);
  }, [resolvedRows, ingredientPrices]);

  // Reset form when modal opens for a recipe (respecting quote prefill when present)
  useEffect(() => {
    if (!open || !recipe) return;
    setProductionDate(todayISO());
    setDisabledSkus(new Set());
    setSelectedExtraIds(new Set());
    setExpenseMethod('efectivo');
    setExpenseStatus('pagado');
    setSaleMethod('transferencia');
    setBillingMode('pagado');
    setLogExpense(true);
    setError('');

    if (prefill) {
      setPounds(String(prefill.pounds));
      setFlavor(prefill.flavor || recipe.flavor);
      setCustomerOrOrder(prefill.customerName || '');
      setNotes(prefill.notes || '');
      setProductionCostInput(prefill.productionCost > 0 ? String(prefill.productionCost) : '');
      setProfitInput(prefill.profit > 0 ? String(prefill.profit) : '');
      setTierNote('Valores traídos desde la cotización seleccionada');
      return;
    }

    setPounds('1');
    setFlavor(recipe.flavor);
    setCustomerOrOrder('');
    setNotes('');

    const resolved = resolveTierPricing(recipe.priceTiers, 1);
    if (resolved.cost > 0 || resolved.price > 0) {
      setProductionCostInput(resolved.cost > 0 ? String(resolved.cost) : '');
      const initialProfit = resolved.price > resolved.cost ? roundAmount(resolved.price - resolved.cost) : 0;
      setProfitInput(initialProfit > 0 ? String(initialProfit) : '');
      setTierNote(
        resolved.exact
          ? 'Precios cargados de tu tabla (1 lb)'
          : 'Precios escalados desde tu tabla'
      );
    } else {
      setProductionCostInput('');
      setProfitInput('');
      setTierNote('');
    }
  }, [open, recipe, prefill]);

  // Re-apply established price tier whenever user changes pounds manually
  useEffect(() => {
    if (!open || !recipe || poundsNum <= 0) return;
    if (prefill && Math.abs(poundsNum - prefill.pounds) < 0.005) return;
    const resolved = resolveTierPricing(recipe.priceTiers, poundsNum);
    if (resolved.cost > 0 || resolved.price > 0) {
      setProductionCostInput(resolved.cost > 0 ? String(resolved.cost) : '');
      const computedProfit = resolved.price > resolved.cost ? roundAmount(resolved.price - resolved.cost) : 0;
      setProfitInput(computedProfit > 0 ? String(computedProfit) : '');
      setTierNote(
        resolved.exact
          ? `Tarifa exacta para ${formatPounds(poundsNum)}`
          : `Escalado proporcional (${formatPounds(poundsNum)})`
      );
    } else {
      setTierNote('');
    }
  }, [open, recipe, poundsNum, prefill]);

  const activeShortages = useMemo(() => {
    const needByItem = new Map<string, { name: string; unit: string; available: number; needed: number }>();
    const missingFromCatalog: string[] = [];

    for (const row of resolvedRows) {
      if (!row.enabled) continue;
      if (!row.item) {
        missingFromCatalog.push(row.name);
        continue;
      }
      const prev = needByItem.get(row.item.id);
      if (prev) {
        prev.needed = roundQty(prev.needed + row.requiredInItemUnit);
      } else {
        needByItem.set(row.item.id, {
          name: row.item.name,
          unit: row.item.unit,
          available: row.available,
          needed: row.requiredInItemUnit,
        });
      }
    }

    const shortages: string[] = [];
    for (const info of needByItem.values()) {
      if (info.needed > info.available + 0.0001) {
        const diff = roundQty(info.needed - info.available);
        shortages.push(`${info.name} (faltan ${formatQty(diff)} ${info.unit})`);
      }
    }
    return { shortages, missingFromCatalog };
  }, [resolvedRows]);

  if (!open || !recipe) return null;

  const toggleBaseIngredient = (sku: string) => {
    setDisabledSkus((prev) => {
      const next = new Set(prev);
      if (next.has(sku)) next.delete(sku);
      else next.add(sku);
      return next;
    });
  };

  const toggleExtra = (id: string) => {
    setSelectedExtraIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const prodCostNum =
    Number(productionCostInput) > 0 && Number.isFinite(Number(productionCostInput))
      ? roundAmount(Number(productionCostInput))
      : 0;
  const profitNum =
    Number(profitInput) > 0 && Number.isFinite(Number(profitInput))
      ? roundAmount(Number(profitInput))
      : 0;
  const totalSaleNum = roundAmount(prodCostNum + profitNum);
  const computedCostPerLb = prodCostNum > 0 && poundsNum > 0 ? roundAmount(prodCostNum / poundsNum) : 0;
  const marginPct = totalSaleNum > 0 && profitNum > 0 ? Math.round((profitNum / totalSaleNum) * 100) : 0;

  const handleUseSavedEstimate = () => {
    if (savedPricesEstimatedCost <= 0) return;
    setProductionCostInput(String(savedPricesEstimatedCost));
    setLogExpense(true);
    setTierNote('Costo calculado con tus precios guardados por supermercado');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (poundsNum <= 0) {
      setError('Ingresa una cantidad válida de libras mayor a 0.');
      return;
    }

    const activeRows = resolvedRows.filter((r) => r.enabled);
    if (activeRows.length === 0) {
      setError('Marca al menos un ingrediente para descontar.');
      return;
    }
    if (activeShortages.missingFromCatalog.length > 0) {
      setError(
        `No se encontraron en tu inventario: ${activeShortages.missingFromCatalog.slice(0, 3).join(', ')}. Desmárcalos o agrégalos en Reposición / Ingredientes.`
      );
      return;
    }
    if (activeShortages.shortages.length > 0) {
      setError(
        `Stock insuficiente para producir ${formatPounds(poundsNum)}: ${activeShortages.shortages.slice(0, 3).join(', ')}.`
      );
      return;
    }

    if (billingMode !== 'no_facturado' && totalSaleNum <= 0) {
      setError('Ingresa el precio de producción y/o la ganancia para calcular el total a facturar.');
      return;
    }

    const lines = activeRows
      .filter((r) => r.item !== null)
      .map((r) => ({
        itemId: r.item!.id,
        sku: r.item!.sku,
        name: r.item!.name,
        deductQty: convertQuantity(r.requiredInRecipeUnit, r.recipeUnit, r.item!.unit),
        inventoryUnit: r.item!.unit,
      }));

    setSaving(true);
    try {
      await onExecute({
        recipe,
        pounds: poundsNum,
        flavor: flavor.trim() || recipe.flavor,
        productionDate,
        customerOrOrder: customerOrOrder.trim(),
        notes: notes.trim(),
        lines,
        logExpense: logExpense && prodCostNum > 0,
        totalCost: logExpense ? prodCostNum : 0,
        costPerLb: logExpense ? computedCostPerLb : 0,
        profit: billingMode !== 'no_facturado' ? profitNum : 0,
        expensePaymentMethod: expenseMethod,
        expenseStatus,
        billingMode,
        saleTotal: billingMode !== 'no_facturado' ? totalSaleNum : 0,
        salePaymentMethod: saleMethod,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la producción.');
    } finally {
      setSaving(false);
    }
  };

  const hasIssues = activeShortages.shortages.length > 0 || activeShortages.missingFromCatalog.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bake-modal-title"
    >
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[94vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="bake-modal-title" className="text-lg font-semibold text-slate-900 truncate flex items-center gap-2">
              <Flame className="w-5 h-5 text-[#0F5132] shrink-0" aria-hidden="true" />
              <span>Hornear y facturar: {recipe.name}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Fórmula base {formatPounds(recipe.basePounds)} · Define tu precio de producción, ganancia y factura en {currency}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {error && (
            <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          {/* Pounds + Flavor + Date */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="bake-lb" className="block text-sm font-medium text-slate-700">
                Peso a producir (desde 1/4 lb)
              </label>
              <input
                id="bake-lb"
                type="number"
                step="any"
                min="0.1"
                max="500"
                required
                value={pounds}
                onChange={(e) => setPounds(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-base font-mono font-semibold tabular-nums border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {POUND_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPounds(String(p))}
                    className={`px-2 py-1 text-xs font-mono rounded-md border transition-colors ${
                      Math.abs(poundsNum - p) < 0.005
                        ? 'bg-[#0F5132] text-white border-[#0F5132]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {formatPounds(p)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="bake-flavor" className="block text-sm font-medium text-slate-700">
                Sabor / Variante
              </label>
              <input
                id="bake-flavor"
                list="flavor-presets-list"
                maxLength={FIELD_LIMITS.flavor}
                value={flavor}
                onChange={(e) => setFlavor(e.target.value)}
                placeholder="Ej. Red Velvet, Vainilla, Limón"
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
              <datalist id="flavor-presets-list">
                {FLAVOR_PRESETS.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="bake-date" className="block text-sm font-medium text-slate-700">
                Fecha de producción
              </label>
              <input
                id="bake-date"
                type="date"
                required
                value={productionDate}
                onChange={(e) => setProductionDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
          </div>

          {/* Production Cost + Profit + Direct Accounting Section */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#0F5132]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Precio de producción, ganancia y factura ({formatPounds(poundsNum || 0)})
                </h3>
              </div>
              {savedPricesEstimatedCost > 0 && (
                <button
                  type="button"
                  onClick={handleUseSavedEstimate}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors whitespace-nowrap"
                >
                  <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                  Usar costo guardado ({formatMoney(savedPricesEstimatedCost, currency)})
                </button>
              )}
            </div>

            {tierNote && <p className="text-xs text-[#0F5132] font-medium -mt-2">{tierNote}</p>}

            {/* Production Price + Profit + Total Sale */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="bake-prod-cost" className="block text-xs font-medium text-slate-700">
                  Precio de producción ({currency})
                </label>
                <input
                  id="bake-prod-cost"
                  type="number"
                  step="any"
                  min="0"
                  value={productionCostInput}
                  onChange={(e) => setProductionCostInput(e.target.value)}
                  placeholder="0.00"
                  className="mt-1 w-full px-3 py-2 text-sm font-mono font-semibold tabular-nums bg-white border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
                />
                {computedCostPerLb > 0 && (
                  <p className="mt-1 text-[11px] font-mono text-slate-500">
                    {formatMoney(computedCostPerLb, currency)} por lb
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="bake-profit" className="block text-xs font-medium text-slate-700">
                  Ganancia ({currency})
                </label>
                <input
                  id="bake-profit"
                  type="number"
                  step="any"
                  min="0"
                  value={profitInput}
                  onChange={(e) => setProfitInput(e.target.value)}
                  placeholder="0.00"
                  className="mt-1 w-full px-3 py-2 text-sm font-mono font-semibold tabular-nums bg-white border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
                />
                <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-slate-500">
                  {prodCostNum > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setProfitInput(String(roundAmount(prodCostNum * 0.5)))}
                        className="hover:text-[#0F5132] underline"
                      >
                        +50%
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfitInput(String(roundAmount(prodCostNum)))}
                        className="hover:text-[#0F5132] underline"
                      >
                        +100%
                      </button>
                    </>
                  )}
                  {marginPct > 0 && <span className="text-[#0F5132]">Margen {marginPct}%</span>}
                </div>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-lg flex flex-col justify-center">
                <span className="text-[11px] font-medium text-slate-500">Total a facturar al cliente</span>
                <span className="mt-0.5 text-lg font-bold font-mono tabular-nums text-[#0F5132]">
                  {formatMoney(totalSaleNum, currency)}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  Producción + Ganancia
                </span>
              </div>
            </div>

            {/* Segmented Billing Mode */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {(
                [
                  {
                    id: 'pagado' as const,
                    title: 'Pagado directo',
                    desc: 'Entra cobrado en Contabilidad y genera comprobante.',
                  },
                  {
                    id: 'pendiente' as const,
                    title: 'Emitir factura (por cobrar)',
                    desc: 'Crea factura pendiente en Contabilidad.',
                  },
                  {
                    id: 'no_facturado' as const,
                    title: 'Solo descontar inventario',
                    desc: 'Registra producción sin venta ni factura.',
                  },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBillingMode(opt.id)}
                  className={`p-3 text-left border rounded-lg transition-colors ${
                    billingMode === opt.id
                      ? 'bg-white border-[#0F5132] ring-1 ring-[#0F5132]'
                      : 'bg-white/60 border-slate-200 hover:bg-white'
                  }`}
                >
                  <p
                    className={`text-xs font-semibold ${
                      billingMode === opt.id ? 'text-[#0F5132]' : 'text-slate-800'
                    }`}
                  >
                    {opt.title}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{opt.desc}</p>
                </button>
              ))}
            </div>

            {/* Payment method + Expense registration */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80 items-end">
              {billingMode !== 'no_facturado' && (
                <div>
                  <label htmlFor="bake-sale-method" className="block text-xs font-medium text-slate-600">
                    Medio de pago (cliente)
                  </label>
                  <select
                    id="bake-sale-method"
                    value={saleMethod}
                    onChange={(e) => setSaleMethod(e.target.value as PaymentMethod)}
                    className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                      <option key={pm} value={pm}>
                        {PAYMENT_METHOD_LABELS[pm]}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={billingMode !== 'no_facturado' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                <label className="flex items-start gap-2.5 cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={logExpense}
                    onChange={(e) => setLogExpense(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#0F5132]"
                  />
                  <span className="text-xs text-slate-800 font-medium">
                    Registrar el precio de producción como gasto en Contabilidad
                    <span className="block font-normal text-slate-500">
                      Permite cuadrar tu ganancia real ({formatMoney(profitNum, currency)}) frente al ingreso total.
                    </span>
                  </span>
                </label>

                {logExpense && prodCostNum > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-2 pl-6 max-w-sm">
                    <select
                      value={expenseMethod}
                      onChange={(e) => setExpenseMethod(e.target.value as PaymentMethod)}
                      aria-label="Medio de pago del gasto"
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
                      aria-label="Estado del gasto"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="pagado">Pagado</option>
                      <option value="pendiente">Pendiente</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Toggleable flavor/filling extras */}
          <div>
            <p className="text-sm font-medium text-slate-700">
              Rellenos, coberturas y sabores adicionales (opcional · escalados por libra)
            </p>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {OPTIONAL_BAKERY_EXTRAS.map((extra) => {
                const checked = selectedExtraIds.has(extra.id);
                return (
                  <label
                    key={extra.id}
                    className={`flex items-start gap-2 p-2.5 text-xs border rounded-lg cursor-pointer transition-colors ${
                      checked
                        ? 'bg-emerald-50/70 border-[#0F5132] text-emerald-950'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleExtra(extra.id)}
                      className="mt-0.5 rounded border-slate-300 text-[#0F5132]"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium leading-snug">{extra.label}</span>
                      <span className="block text-slate-500 font-mono mt-0.5">
                        {formatQty(roundQty(extra.quantityPerLb * (poundsNum || 1)))} {extra.unit}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Live deduction breakdown */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-sm font-semibold text-slate-900">
                Descuento automático del inventario ({formatPounds(poundsNum || 0)})
              </p>
              {hasIssues ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  Faltan existencias en algunos ingredientes
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5132]">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Stock suficiente para toda la tanda
                </span>
              )}
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500 font-medium">
                      <th className="py-2.5 px-3 w-10">Usar</th>
                      <th className="py-2.5 px-3">Ingrediente</th>
                      <th className="py-2.5 px-3 text-right">A descontar</th>
                      <th className="py-2.5 px-3 text-right">Disponible</th>
                      <th className="py-2.5 px-3 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resolvedRows.map((row) => {
                      const ok = row.item !== null && row.enough;
                      return (
                        <tr
                          key={row.key}
                          className={!row.enabled ? 'opacity-45 bg-slate-50/40' : ''}
                        >
                          <td className="py-2 px-3">
                            {row.isExtra ? (
                              <span className="text-[11px] font-medium text-[#0F5132]">Extra</span>
                            ) : (
                              <input
                                type="checkbox"
                                checked={row.enabled}
                                onChange={() => toggleBaseIngredient(row.sku)}
                                aria-label={`Incluir ${row.name}`}
                                className="rounded border-slate-300 text-[#0F5132]"
                              />
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <p className="font-medium text-slate-900">{row.name}</p>
                            <p className="font-mono text-[11px] text-slate-400">{row.sku}</p>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                            {formatQty(row.requiredInItemUnit)} {row.item ? row.item.unit : row.recipeUnit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {row.item ? `${formatQty(row.available)} ${row.item.unit}` : 'No creado'}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap font-medium">
                            {!row.enabled ? (
                              <span className="text-slate-400">Omitido</span>
                            ) : row.item === null ? (
                              <span className="text-red-700">Sin ficha</span>
                            ) : ok ? (
                              <span className="text-[#0F5132]">Suficiente</span>
                            ) : (
                              <span className="text-red-700 font-mono tabular-nums">
                                Falta {formatQty(roundQty(row.requiredInItemUnit - row.available))}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Order info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bake-order" className="block text-sm font-medium text-slate-700">
                Cliente o pedido (opcional)
              </label>
              <input
                id="bake-order"
                type="text"
                maxLength={FIELD_LIMITS.assignedTo}
                value={customerOrOrder}
                onChange={(e) => setCustomerOrOrder(e.target.value)}
                placeholder="Ej. María Gómez / Vitrina"
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
            <div>
              <label htmlFor="bake-notes" className="block text-sm font-medium text-slate-700">
                Notas de decoración / sabor (opcional)
              </label>
              <input
                id="bake-notes"
                type="text"
                maxLength={FIELD_LIMITS.notes}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Molde cuadrado, poca azúcar..."
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
          </div>

          <div className="pt-4 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || hasIssues}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving
                ? 'Procesando...'
                : billingMode === 'pagado'
                  ? `Confirmar y cobrar ${formatMoney(totalSaleNum, currency)}`
                  : billingMode === 'pendiente'
                    ? `Emitir factura ${formatMoney(totalSaleNum, currency)}`
                    : `Confirmar y descontar (${formatPounds(poundsNum || 0)})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
