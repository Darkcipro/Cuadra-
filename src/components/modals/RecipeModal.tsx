import { Calculator, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { FLAVOR_PRESETS } from '../../lib/bakeryCatalog';
import type { RecipeFormInput } from '../../lib/dataService';
import {
  FIELD_LIMITS,
  RECIPE_CATEGORIES,
  STANDARD_POUND_TIERS,
  UNIT_SUGGESTIONS,
  type CurrencyCode,
  type InventoryItem,
  type PriceTier,
  type Recipe,
  type RecipeIngredient,
} from '../../types';

interface RecipeModalProps {
  open: boolean;
  editingRecipe: Recipe | null;
  inventoryItems: InventoryItem[];
  currency: CurrencyCode;
  onClose: () => void;
  onSave: (input: RecipeFormInput) => Promise<void>;
}

type TierDraft = Record<number, { cost: string; price: string }>;

function buildEmptyTierDraft(existing?: PriceTier[]): TierDraft {
  const draft: TierDraft = {};
  for (const t of STANDARD_POUND_TIERS) {
    const match = existing?.find((e) => Math.abs(e.pounds - t.pounds) < 0.01);
    draft[t.pounds] = {
      cost: match && match.cost > 0 ? String(match.cost) : '',
      price: match && match.price > 0 ? String(match.price) : '',
    };
  }
  return draft;
}

export function RecipeModal({
  open,
  editingRecipe,
  inventoryItems,
  currency,
  onClose,
  onSave,
}: RecipeModalProps) {
  const [name, setName] = useState('');
  const [flavor, setFlavor] = useState('Vainilla clásica');
  const [category, setCategory] = useState(RECIPE_CATEGORIES[0]);
  const [basePounds, setBasePounds] = useState('1');
  const [yieldNote, setYieldNote] = useState('');
  const [instructions, setInstructions] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);
  const [tierDraft, setTierDraft] = useState<TierDraft>(() => buildEmptyTierDraft());
  const [pickerSku, setPickerSku] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingRecipe) {
      setName(editingRecipe.name);
      setFlavor(editingRecipe.flavor);
      setCategory(editingRecipe.category);
      setBasePounds(String(editingRecipe.basePounds));
      setYieldNote(editingRecipe.yieldNote || '');
      setInstructions(editingRecipe.instructions || '');
      setIngredients(editingRecipe.ingredients.map((i) => ({ ...i })));
      setTierDraft(buildEmptyTierDraft(editingRecipe.priceTiers));
    } else {
      setName('');
      setFlavor('Vainilla clásica');
      setCategory(RECIPE_CATEGORIES[0]);
      setBasePounds('1');
      setYieldNote('Molde 8"–9" / 12–16 porciones');
      setInstructions('');
      setIngredients([]);
      setTierDraft(buildEmptyTierDraft());
    }
    setPickerSku('');
    setError('');
  }, [open, editingRecipe]);

  if (!open) return null;

  const handleAddFromInventory = () => {
    if (!pickerSku) return;
    const item = inventoryItems.find((it) => it.sku === pickerSku);
    if (!item) return;
    if (ingredients.length >= FIELD_LIMITS.maxIngredientsPerRecipe) {
      setError(`Máximo ${FIELD_LIMITS.maxIngredientsPerRecipe} ingredientes por receta.`);
      return;
    }
    setIngredients((prev) => [
      ...prev,
      {
        sku: item.sku,
        name: item.name,
        quantityPerBase: item.unit === 'unidad' ? 1 : item.unit === 'g' ? 100 : item.unit === 'ml' ? 50 : 1,
        unit: item.unit,
      },
    ]);
    setPickerSku('');
  };

  const updateRow = (idx: number, patch: Partial<RecipeIngredient>) => {
    setIngredients((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeRow = (idx: number) => {
    setIngredients((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateTier = (pounds: number, field: 'cost' | 'price', value: string) => {
    setTierDraft((prev) => ({
      ...prev,
      [pounds]: {
        ...(prev[pounds] || { cost: '', price: '' }),
        [field]: value,
      },
    }));
  };

  const handleAutoScaleFromOneLb = () => {
    const one = tierDraft[1];
    const baseCost = Number(one?.cost || 0);
    const basePrice = Number(one?.price || 0);
    if (baseCost <= 0 && basePrice <= 0) {
      setError('Primero ingresa el costo o precio de 1 lb para calcular los demás pesos.');
      return;
    }
    setError('');
    setTierDraft((prev) => {
      const next: TierDraft = { ...prev };
      for (const t of STANDARD_POUND_TIERS) {
        if (t.pounds === 1) continue;
        next[t.pounds] = {
          cost: baseCost > 0 ? String(Math.round(baseCost * t.pounds * 100) / 100) : '',
          price: basePrice > 0 ? String(Math.round(basePrice * t.pounds * 100) / 100) : '',
        };
      }
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const baseNum = Number(basePounds);
    if (!name.trim()) {
      setError('Escribe el nombre de la receta.');
      return;
    }
    if (Number.isNaN(baseNum) || baseNum <= 0) {
      setError('Las libras base deben ser mayores a 0 (ej. 1).');
      return;
    }
    const validIngredients = ingredients.filter((i) => i.name.trim() && i.sku.trim() && i.quantityPerBase > 0);
    if (validIngredients.length === 0) {
      setError('Agrega al menos un ingrediente con cantidad mayor a 0.');
      return;
    }

    const priceTiers: PriceTier[] = [];
    for (const t of STANDARD_POUND_TIERS) {
      const row = tierDraft[t.pounds];
      const cost = Number(row?.cost || 0);
      const price = Number(row?.price || 0);
      if (cost > 0 || price > 0) {
        priceTiers.push({
          pounds: t.pounds,
          cost: Number.isFinite(cost) && cost > 0 ? cost : 0,
          price: Number.isFinite(price) && price > 0 ? price : 0,
        });
      }
    }

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        flavor: flavor.trim() || 'Vainilla clásica',
        category: category.trim() || RECIPE_CATEGORIES[0],
        basePounds: baseNum,
        yieldNote: yieldNote.trim(),
        instructions: instructions.trim(),
        ingredients: validIngredients,
        priceTiers,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la receta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recipe-modal-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="recipe-modal-title" className="text-lg font-semibold text-slate-900">
              {editingRecipe ? 'Editar receta y precios' : 'Nueva receta por libra'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define ingredientes base y tabla de costos/precios empezando desde 1/4 lb.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="rec-name" className="block text-sm font-medium text-slate-700">
                Nombre de la receta
              </label>
              <input
                id="rec-name"
                type="text"
                required
                maxLength={FIELD_LIMITS.name}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Bizcocho Red Velvet"
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:border-[#0F5132]"
              />
            </div>

            <div>
              <label htmlFor="rec-base" className="block text-sm font-medium text-slate-700">
                Libras base (lb)
              </label>
              <input
                id="rec-base"
                type="number"
                step="any"
                min="0.1"
                required
                value={basePounds}
                onChange={(e) => setBasePounds(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rec-flavor" className="block text-sm font-medium text-slate-700">
                Sabor principal
              </label>
              <input
                id="rec-flavor"
                list="rec-flavor-list"
                maxLength={FIELD_LIMITS.flavor}
                value={flavor}
                onChange={(e) => setFlavor(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:border-[#0F5132]"
              />
              <datalist id="rec-flavor-list">
                {FLAVOR_PRESETS.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="rec-cat" className="block text-sm font-medium text-slate-700">
                Categoría
              </label>
              <input
                id="rec-cat"
                list="rec-cat-list"
                maxLength={FIELD_LIMITS.category}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:border-[#0F5132]"
              />
              <datalist id="rec-cat-list">
                {RECIPE_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Price Tiers table (from 1/4 lb) */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Costos y precios establecidos (desde 1/4 lb · {currency})
                </h3>
                <p className="text-xs text-slate-500">
                  Se autocompletan al hornear para registrar pagos o emitir facturas.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAutoScaleFromOneLb}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                Proporcionar desde 1 lb
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500 font-medium">
                    <th className="py-2 px-3">Peso</th>
                    <th className="py-2 px-3">Costo de producción ({currency})</th>
                    <th className="py-2 px-3">Precio de venta ({currency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STANDARD_POUND_TIERS.map((tier) => (
                    <tr key={tier.pounds}>
                      <td className="py-2 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {tier.label}
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="0.00"
                          value={tierDraft[tier.pounds]?.cost || ''}
                          onChange={(e) => updateTier(tier.pounds, 'cost', e.target.value)}
                          aria-label={`Costo ${tier.label}`}
                          className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F5132]"
                        />
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="0.00"
                          value={tierDraft[tier.pounds]?.price || ''}
                          onChange={(e) => updateTier(tier.pounds, 'price', e.target.value)}
                          aria-label={`Precio ${tier.label}`}
                          className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F5132]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ingredient picker */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2">
              <div className="flex-1">
                <label htmlFor="rec-picker" className="block text-sm font-medium text-slate-700">
                  Agregar ingrediente del inventario
                </label>
                <select
                  id="rec-picker"
                  value={pickerSku}
                  onChange={(e) => setPickerSku(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white outline-none focus:border-[#0F5132]"
                >
                  <option value="">Selecciona un ingrediente...</option>
                  {inventoryItems.map((it) => (
                    <option key={it.id} value={it.sku}>
                      {it.name} ({it.sku} · {it.unit})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddFromInventory}
                disabled={!pickerSku}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Añadir
              </button>
            </div>

            {ingredients.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                Aún no has agregado ingredientes. Elige insumos arriba para calibrar {basePounds || 1} lb.
              </p>
            ) : (
              <div className="space-y-2">
                {ingredients.map((ing, idx) => (
                  <div
                    key={`${ing.sku}-${idx}`}
                    className="grid grid-cols-12 gap-2 items-center p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <div className="col-span-12 sm:col-span-5 min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">{ing.name}</p>
                      <p className="text-[11px] font-mono text-slate-400">{ing.sku}</p>
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        value={ing.quantityPerBase}
                        onChange={(e) => updateRow(idx, { quantityPerBase: Number(e.target.value) })}
                        aria-label={`Cantidad de ${ing.name}`}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <input
                        list="rec-unit-list"
                        value={ing.unit}
                        onChange={(e) => updateRow(idx, { unit: e.target.value })}
                        aria-label={`Unidad de ${ing.name}`}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        aria-label={`Quitar ${ing.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <datalist id="rec-unit-list">
                  {UNIT_SUGGESTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="rec-yield" className="block text-sm font-medium text-slate-700">
              Rendimiento / Molde (opcional)
            </label>
            <input
              id="rec-yield"
              type="text"
              maxLength={FIELD_LIMITS.yieldNote}
              value={yieldNote}
              onChange={(e) => setYieldNote(e.target.value)}
              placeholder='Ej. Molde 8"–9" / 12–16 porciones'
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:border-[#0F5132]"
            />
          </div>

          <div>
            <label htmlFor="rec-inst" className="block text-sm font-medium text-slate-700">
              Notas de preparación y horno (opcional)
            </label>
            <textarea
              id="rec-inst"
              rows={2}
              maxLength={FIELD_LIMITS.instructions}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Temperatura, tiempo de horneado o tips de batido..."
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:border-[#0F5132] resize-none"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving ? 'Guardando...' : editingRecipe ? 'Guardar receta' : 'Crear receta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
