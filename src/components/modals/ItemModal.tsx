import { X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BAKERY_PURCHASE_CATALOG } from '../../lib/bakeryCatalog';
import type { IngredientPriceInput, ItemFormInput } from '../../lib/dataService';
import { buildPriceIndex, resolveBestPrice } from '../../lib/priceMatch';
import { generateSku } from '../../lib/validation';
import {
  FIELD_LIMITS,
  INVENTORY_CATEGORIES,
  UNIT_SUGGESTIONS,
  type CurrencyCode,
  type IngredientPrice,
  type InventoryItem,
  type Supermarket,
} from '../../types';

interface ItemModalProps {
  open: boolean;
  editingItem: InventoryItem | null;
  defaultMinStock: number;
  existingCount: number;
  supermarkets: Supermarket[];
  ingredientPrices: IngredientPrice[];
  currency: CurrencyCode;
  onClose: () => void;
  onSave: (input: ItemFormInput, priceInput?: IngredientPriceInput) => Promise<void>;
}

function inferDefaultPack(sku: string, name: string, unit: string): { label: string; factor: number } {
  const sk = sku.toLowerCase().trim();
  const nm = name.toLowerCase().trim();
  const ref = BAKERY_PURCHASE_CATALOG.find(
    (r) =>
      (sk && r.sku.toLowerCase().trim() === sk) ||
      (nm && r.name.toLowerCase().trim() === nm)
  );
  if (ref && ref.inventoryUnit.toLowerCase().trim() === unit.toLowerCase().trim()) {
    return { label: ref.purchaseUnitLabel, factor: ref.conversionFactor };
  }
  const u = unit.toLowerCase().trim();
  if (u === 'g' || u === 'gr' || u === 'gramo' || u === 'gramos') return { label: 'lb', factor: 454 };
  if (u === 'ml' || u === 'cc') return { label: 'L', factor: 1000 };
  if (u === 'kg') return { label: 'kg', factor: 1 };
  if (u === 'lb' || u === 'lbs') return { label: 'lb', factor: 1 };
  if (u === 'l' || u === 'litro') return { label: 'L', factor: 1 };
  if (u === 'oz') return { label: 'oz', factor: 1 };
  return { label: unit.trim() || 'unidad', factor: 1 };
}

export function ItemModal({
  open,
  editingItem,
  defaultMinStock,
  existingCount,
  supermarkets,
  ingredientPrices,
  currency,
  onClose,
  onSave,
}: ItemModalProps) {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState(INVENTORY_CATEGORIES[0]);
  const [unit, setUnit] = useState('unidad');
  const [quantity, setQuantity] = useState('0');
  const [minStock, setMinStock] = useState(String(defaultMinStock));
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [skuTouched, setSkuTouched] = useState(false);

  // Optional purchase price synced with Reposición y stock + Cotizaciones
  const [purchasePrice, setPurchasePrice] = useState('');
  const [packLabel, setPackLabel] = useState('unidad');
  const [packFactor, setPackFactor] = useState('1');
  const [packTouched, setPackTouched] = useState(false);
  const [storeName, setStoreName] = useState('');

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const priceIndex = useMemo(() => buildPriceIndex(ingredientPrices), [ingredientPrices]);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name);
      setSku(editingItem.sku);
      setCategory(editingItem.category);
      setUnit(editingItem.unit);
      setQuantity(String(editingItem.quantity));
      setMinStock(String(editingItem.minStock));
      setLocation(editingItem.location || '');
      setNotes(editingItem.notes || '');
      setSkuTouched(true);

      const saved = resolveBestPrice(priceIndex, editingItem.sku, editingItem.name);
      if (saved) {
        setPurchasePrice(String(saved.unitPrice));
        setPackLabel(saved.purchaseUnitLabel);
        setPackFactor(String(saved.conversionFactor));
        setStoreName(saved.supermarketName);
        setPackTouched(true);
      } else {
        const inferred = inferDefaultPack(editingItem.sku, editingItem.name, editingItem.unit);
        setPurchasePrice('');
        setPackLabel(inferred.label);
        setPackFactor(String(inferred.factor));
        setStoreName(supermarkets[0]?.name || 'General');
        setPackTouched(false);
      }
    } else {
      setName('');
      setSku('');
      setCategory(INVENTORY_CATEGORIES[0]);
      setUnit('unidad');
      setQuantity('0');
      setMinStock(String(defaultMinStock));
      setLocation('');
      setNotes('');
      setSkuTouched(false);
      setPurchasePrice('');
      setPackLabel('unidad');
      setPackFactor('1');
      setStoreName(supermarkets[0]?.name || 'General');
      setPackTouched(false);
    }
    setError('');
  }, [open, editingItem, defaultMinStock, priceIndex, supermarkets]);

  if (!open) return null;

  const handleNameChange = (val: string) => {
    setName(val);
    if (!editingItem && !skuTouched && val.trim().length >= 2) {
      setSku(generateSku(val, existingCount + 1));
    }
    if (!packTouched) {
      const inferred = inferDefaultPack(sku, val, unit);
      setPackLabel(inferred.label);
      setPackFactor(String(inferred.factor));
    }
  };

  const handleUnitChange = (val: string) => {
    setUnit(val);
    if (!packTouched) {
      const inferred = inferDefaultPack(sku, name, val);
      setPackLabel(inferred.label);
      setPackFactor(String(inferred.factor));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const qtyNum = Number(quantity);
    const minNum = Number(minStock);
    if (!name.trim()) {
      setError('Escribe el nombre del artículo.');
      return;
    }
    if (!sku.trim()) {
      setError('Escribe un código o SKU para identificar el artículo.');
      return;
    }
    if (Number.isNaN(qtyNum) || qtyNum < 0) {
      setError('La cantidad debe ser un número igual o mayor a 0.');
      return;
    }
    if (Number.isNaN(minNum) || minNum < 0) {
      setError('El stock mínimo debe ser un número igual o mayor a 0.');
      return;
    }

    const priceNum = Number(purchasePrice);
    const factorNum = Number(packFactor);
    let priceInput: IngredientPriceInput | undefined;
    if (purchasePrice.trim() !== '') {
      if (!Number.isFinite(priceNum) || priceNum < 0) {
        setError('El precio de compra debe ser un número válido.');
        return;
      }
      if (priceNum > 0) {
        const safeFactor = Number.isFinite(factorNum) && factorNum > 0 ? factorNum : 1;
        priceInput = {
          sku: sku.trim(),
          itemName: name.trim(),
          supermarketName: storeName.trim() || supermarkets[0]?.name || 'General',
          purchaseUnitLabel: packLabel.trim() || unit.trim() || 'unidad',
          conversionFactor: safeFactor,
          unitPrice: priceNum,
        };
      }
    }

    setSaving(true);
    try {
      await onSave(
        {
          sku: sku.trim(),
          name: name.trim(),
          category: category.trim() || INVENTORY_CATEGORIES[0],
          unit: unit.trim() || 'unidad',
          quantity: qtyNum,
          minStock: minNum,
          location: location.trim(),
          notes: notes.trim(),
        },
        priceInput
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el artículo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="item-modal-title" className="text-lg font-semibold text-slate-900">
              {editingItem ? 'Editar artículo' : 'Nuevo artículo'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Existencias de inventario y precio opcional sincronizado con Cotizaciones.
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="item-name" className="block text-sm font-medium text-slate-700">
                Nombre del artículo
              </label>
              <input
                id="item-name"
                type="text"
                required
                maxLength={FIELD_LIMITS.name}
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ej. Esencia de vainilla"
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>

            <div>
              <label htmlFor="item-sku" className="block text-sm font-medium text-slate-700">
                Código / SKU
              </label>
              <input
                id="item-sku"
                type="text"
                required
                maxLength={FIELD_LIMITS.sku}
                value={sku}
                onChange={(e) => {
                  setSkuTouched(true);
                  setSku(e.target.value);
                }}
                placeholder="SAB-001"
                className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="item-category" className="block text-sm font-medium text-slate-700">
                Categoría
              </label>
              <select
                id="item-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
              >
                {editingItem &&
                  editingItem.category &&
                  !INVENTORY_CATEGORIES.includes(editingItem.category) && (
                    <option value={editingItem.category}>{editingItem.category}</option>
                  )}
                {INVENTORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="item-unit" className="block text-sm font-medium text-slate-700">
                Unidad de medida
              </label>
              <input
                id="item-unit"
                list="cuadra-units"
                maxLength={FIELD_LIMITS.unit}
                value={unit}
                onChange={(e) => handleUnitChange(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
              <datalist id="cuadra-units">
                {UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="item-qty" className="block text-sm font-medium text-slate-700">
                {editingItem ? 'Cantidad actual' : 'Cantidad inicial'}
              </label>
              <input
                id="item-qty"
                type="number"
                step="any"
                min="0"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>

            <div>
              <label htmlFor="item-min" className="block text-sm font-medium text-slate-700">
                Stock mínimo (alerta)
              </label>
              <input
                id="item-min"
                type="number"
                step="any"
                min="0"
                required
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
          </div>

          {/* Optional purchase price directly synced with Reposición y Cotizaciones */}
          <div className="p-3.5 bg-emerald-50/50 border border-emerald-200 rounded-lg space-y-2.5">
            <div>
              <p className="text-xs font-semibold text-[#0F5132]">
                Precio de compra actual (opcional · se sincroniza con Cotizaciones)
              </p>
              <p className="text-[11px] text-slate-600">
                Si colocas el precio aquí, también aparecerá en Reposición y stock y calculará el costo en tus cotizaciones.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="item-price" className="block text-[11px] font-medium text-slate-700">
                  Precio ({currency})
                </label>
                <input
                  id="item-price"
                  type="number"
                  step="any"
                  min="0"
                  placeholder="0.00"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:border-[#0F5132] outline-none"
                />
              </div>
              <div>
                <label htmlFor="item-pack-factor" className="block text-[11px] font-medium text-slate-700">
                  Equivale a ({unit || 'und'})
                </label>
                <input
                  id="item-pack-factor"
                  type="number"
                  step="any"
                  min="0.01"
                  value={packFactor}
                  onChange={(e) => {
                    setPackTouched(true);
                    setPackFactor(e.target.value);
                  }}
                  title="Ejemplo: 454 para 1 lb en g, 473 para botella de 16 oz en ml, 1000 para 1 L/kg, 1 para unidad"
                  className="mt-1 w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:border-[#0F5132] outline-none"
                />
              </div>
              <div>
                <label htmlFor="item-store" className="block text-[11px] font-medium text-slate-700">
                  Supermercado
                </label>
                <input
                  id="item-store"
                  list="cuadra-item-stores"
                  maxLength={FIELD_LIMITS.supermarketName}
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Ej. Bravo, Nacional"
                  className="mt-1 w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:border-[#0F5132] outline-none"
                />
                <datalist id="cuadra-item-stores">
                  {supermarkets.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>
              </div>
            </div>
            {Number(purchasePrice) > 0 && Number(packFactor) > 0 && (
              <p className="text-[11px] font-mono text-[#0F5132]">
                Presentación: 1 {packLabel || 'empaque'} = {packFactor} {unit || 'und'} · Costo unitario:{' '}
                {(Number(purchasePrice) / Number(packFactor)).toFixed(4)} / {unit || 'und'}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="item-location" className="block text-sm font-medium text-slate-700">
              Ubicación en bodega (opcional)
            </label>
            <input
              id="item-location"
              type="text"
              maxLength={FIELD_LIMITS.location}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ej. Estante A2, Caja 4"
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>

          <div>
            <label htmlFor="item-notes" className="block text-sm font-medium text-slate-700">
              Notas (opcional)
            </label>
            <textarea
              id="item-notes"
              rows={2}
              maxLength={FIELD_LIMITS.notes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalles de presentación, proveedor habitual o color..."
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none resize-none"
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
              {saving ? 'Guardando...' : editingItem ? 'Guardar cambios' : 'Agregar artículo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

