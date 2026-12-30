import {
  Calculator,
  Download,
  FileDown,
  FileSpreadsheet,
  Flame,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  FLAVOR_PRESETS,
  QUOTE_RECIPE_TEMPLATES,
  type QuoteRecipeTemplate,
} from '../lib/bakeryCatalog';
import type { QuoteFormInput } from '../lib/dataService';
import { exportQuotesToExcel } from '../lib/excel';
import { formatDateShort, formatMoney } from '../lib/format';
import { downloadQuotePdf } from '../lib/pdf';
import {
  buildPriceIndex,
  normalizeIngredientName,
  resolveBestPrice,
} from '../lib/priceMatch';
import { formatPounds } from '../lib/units';
import { roundAmount, roundQty, todayISO } from '../lib/validation';
import {
  FIELD_LIMITS,
  QUOTE_STATUS_LABELS,
  type CurrencyCode,
  type IngredientPrice,
  type InventoryItem,
  type Quote,
  type QuoteLineItem,
  type QuoteStatus,
  type Recipe,
} from '../types';

interface QuotesViewProps {
  recipes: Recipe[];
  inventoryItems: InventoryItem[];
  quotes: Quote[];
  ingredientPrices: IngredientPrice[];
  businessName: string;
  businessLogo?: string;
  currency: CurrencyCode;
  loading: boolean;
  initialRecipeId?: string | null;
  savedSourceKey?: string;
  onChangeSourceKey?: (key: string) => void;
  onConsumeInitialRecipe?: () => void;
  onCreateQuote: (
    input: QuoteFormInput,
    openPrint: boolean,
    mode?: 'hoja' | 'cliente'
  ) => Promise<void>;
  onUpdateStatus: (quote: Quote, status: QuoteStatus) => Promise<void>;
  onDeleteQuote: (quote: Quote) => void;
  onPrintQuote: (quote: Quote, mode?: 'hoja' | 'cliente') => void;
  onConvertToBake: (quote: Quote) => void;
  onGoToExcel: () => void;
}

interface DraftLine {
  id: string;
  code: string;
  name: string;
  unit: string; // Etiqueta: g, ml, und, oz
  packageSize: string; // Columna Unidad (divisor: 454 para 1 lb, 1000 para 1 L/kg, 1 para unidad/oz)
  quantity: string; // Cantidad usada en la receta
  packagePrice: string; // Precio x lb / precio de compra por Unidad
  priceManual?: boolean; // True si el usuario editó este precio manualmente en esta cotización
  priceSource?: string; // Nombre del supermercado sincronizado (si aplica)
}

const QUOTE_STATUS_OPTIONS = (Object.keys(QUOTE_STATUS_LABELS) as QuoteStatus[]).map((st) => (
  <option key={st} value={st}>
    {QUOTE_STATUS_LABELS[st]}
  </option>
));

interface QuoteLineRowProps {
  row: DraftLine;
  rawUnitCost: number;
  lineTotal: number;
  currency: CurrencyCode;
  onUpdate: (id: string, patch: Partial<DraftLine>) => void;
  onRemove: (id: string) => void;
}

const QuoteLineRow = memo(function QuoteLineRow({
  row,
  rawUnitCost,
  lineTotal,
  currency,
  onUpdate,
  onRemove,
}: QuoteLineRowProps) {
  const exactFormulaTip = `${row.packagePrice || '0'} ÷ ${row.packageSize || '1'} = ${(
    rawUnitCost || 0
  ).toFixed(4)}`;

  return (
    <tr className="border-b border-slate-300 hover:bg-slate-50/70">
      <td className="border-r border-slate-300 p-0">
        <input
          type="text"
          value={row.code}
          onChange={(e) => onUpdate(row.id, { code: e.target.value })}
          placeholder="PER-004"
          aria-label="Código"
          className="w-full px-2 py-1.5 text-xs font-mono text-slate-800 bg-transparent outline-none focus:bg-emerald-50/60"
        />
      </td>
      <td className="border-r border-slate-300 p-0">
        <input
          type="text"
          value={row.name}
          onChange={(e) => onUpdate(row.id, { name: e.target.value })}
          placeholder="Nombre del ingrediente"
          aria-label="Ingrediente"
          className="w-full px-2.5 py-1.5 text-xs sm:text-sm text-slate-900 bg-transparent outline-none focus:bg-emerald-50/60"
        />
      </td>
      <td className="border-r border-slate-300 p-0">
        <div className="flex items-center">
          <input
            type="number"
            step="any"
            min="0.0001"
            value={row.packageSize}
            onChange={(e) =>
              onUpdate(row.id, {
                packageSize: e.target.value,
                priceManual: true,
                priceSource: '',
              })
            }
            placeholder="454"
            aria-label="Unidad base (454 lb, 1000 L/kg, 1 und)"
            className="w-full px-1.5 py-1.5 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 bg-transparent outline-none focus:bg-emerald-50/60"
          />
          <select
            value={['g', 'ml', 'und', 'oz'].includes(row.unit) ? row.unit : 'g'}
            onChange={(e) => {
              const nextUnit = e.target.value;
              const nextSize =
                nextUnit === 'und' || nextUnit === 'oz'
                  ? '1'
                  : row.packageSize === '1'
                    ? '454'
                    : row.packageSize;
              onUpdate(row.id, {
                unit: nextUnit,
                packageSize: nextSize,
                priceManual: true,
                priceSource: '',
              });
            }}
            aria-label="Tipo de medida"
            className="pr-1 py-1 text-[10px] font-mono text-slate-500 bg-transparent outline-none cursor-pointer"
          >
            <option value="g">g</option>
            <option value="ml">ml</option>
            <option value="und">und</option>
            <option value="oz">oz</option>
          </select>
        </div>
      </td>
      <td className="border-r border-slate-300 p-0">
        <input
          type="number"
          step="any"
          min="0"
          value={row.quantity}
          onChange={(e) => onUpdate(row.id, { quantity: e.target.value })}
          placeholder="0"
          aria-label="Cantidad"
          className="w-full px-2 py-1.5 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 bg-transparent outline-none focus:bg-emerald-50/60"
        />
      </td>
      <td className="border-r border-slate-300 p-0 align-top">
        <input
          type="number"
          step="any"
          min="0"
          value={row.packagePrice}
          onChange={(e) =>
            onUpdate(row.id, {
              packagePrice: e.target.value,
              priceManual: true,
              priceSource: '',
            })
          }
          placeholder="0.00"
          aria-label="Precio x lb"
          className="w-full px-2 py-1.5 text-xs sm:text-sm font-mono tabular-nums text-right text-slate-900 bg-transparent outline-none focus:bg-emerald-50/60"
        />
        {(row.priceSource || row.priceManual) && (
          <span
            className={`block px-2 pb-1 text-[9px] text-right truncate ${
              row.priceManual ? 'text-amber-700' : 'text-[#0F5132]'
            }`}
          >
            {row.priceManual ? 'Editado' : row.priceSource}
          </span>
        )}
      </td>
      <td
        title={exactFormulaTip}
        className="border-r border-slate-300 px-2 py-1.5 font-mono tabular-nums text-right text-slate-700 whitespace-nowrap bg-slate-50/40"
      >
        {rawUnitCost.toFixed(2)}
      </td>
      <td className="border-r border-slate-300 px-3 py-1.5 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap bg-slate-50/40">
        {formatMoney(lineTotal, currency)}
      </td>
      <td className="px-1 py-1 text-center">
        <button
          type="button"
          onClick={() => onRemove(row.id)}
          title="Quitar línea"
          aria-label={`Quitar ${row.name || 'ingrediente'}`}
          className="p-1 text-slate-400 hover:text-red-700 rounded"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </td>
    </tr>
  );
});

interface QuoteHistoryRowProps {
  q: Quote;
  currency: CurrencyCode;
  onUpdateStatus: (quote: Quote, status: QuoteStatus) => Promise<void>;
  onPrintQuote: (quote: Quote, mode?: 'hoja' | 'cliente') => void;
  onDownloadInternal: (quote: Quote) => void;
  onConvertToBake: (quote: Quote) => void;
  onDeleteQuote: (quote: Quote) => void;
}

const QuoteHistoryRow = memo(function QuoteHistoryRow({
  q,
  currency,
  onUpdateStatus,
  onPrintQuote,
  onDownloadInternal,
  onConvertToBake,
  onDeleteQuote,
}: QuoteHistoryRowProps) {
  return (
    <tr className="hover:bg-slate-50/80 transition-colors">
      <td className="py-3 px-5 font-mono text-xs text-slate-700 whitespace-nowrap">
        {q.quoteNumber}
        <span className="block text-[10px] text-slate-400">
          Vence {formatDateShort(q.validUntil)}
        </span>
      </td>
      <td className="py-3 px-4">
        <p className="font-medium text-slate-900">{q.customerName}</p>
        {q.eventDate && (
          <p className="text-xs text-slate-500">Entrega: {formatDateShort(q.eventDate)}</p>
        )}
      </td>
      <td className="py-3 px-4 min-w-[160px]">
        <p className="font-medium text-slate-900">{q.recipeName}</p>
        <p className="text-xs text-slate-500">
          {q.flavor}
          {q.quoteLines && q.quoteLines.length > 0 ? ` · ${q.quoteLines.length} ingr.` : ''}
          {q.recipeId && q.status !== 'convertida' && q.status !== 'rechazada' ? (
            <span className="ml-1.5 text-[10px] font-medium text-[#0F5132] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
              Vinculada
            </span>
          ) : null}
        </p>
      </td>
      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 whitespace-nowrap">
        {formatPounds(q.pounds)}
      </td>
      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
        {formatMoney(q.productionCost + q.extrasCost, currency)}
      </td>
      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums font-medium text-[#0F5132] whitespace-nowrap">
        {formatMoney(q.profit, currency)}
      </td>
      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
        {formatMoney(q.totalPrice, currency)}
      </td>
      <td className="py-3 px-4 whitespace-nowrap">
        <select
          value={q.status}
          disabled={q.status === 'convertida'}
          title={q.status === 'convertida' ? 'Cotización convertida a producción (bloqueada)' : undefined}
          onChange={(e) => void onUpdateStatus(q, e.target.value as QuoteStatus)}
          aria-label={`Estado de ${q.quoteNumber}`}
          className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-700 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
        >
          {QUOTE_STATUS_OPTIONS}
        </select>
      </td>
      <td className="py-3 px-5 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPrintQuote(q, 'cliente')}
            title="Abrir cotización para el cliente (sin costos ni margen)"
            aria-label={`Cotización para cliente ${q.quoteNumber}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors whitespace-nowrap"
          >
            <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
            Cotización cliente
          </button>
          <button
            type="button"
            onClick={() => onDownloadInternal(q)}
            title="Descargar cotización interna PDF (con costos y margen)"
            aria-label={`Descargar cotización interna ${q.quoteNumber}`}
            className="inline-flex items-center justify-center w-8 h-8 text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onPrintQuote(q, 'hoja')}
            title="Vista previa / imprimir cotización interna (con costos y margen)"
            aria-label={`Imprimir cotización interna ${q.quoteNumber}`}
            className="inline-flex items-center justify-center w-8 h-8 text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
          {q.recipeId && q.status !== 'convertida' && (
            <button
              type="button"
              onClick={() => onConvertToBake(q)}
              title="Pasar a hornear y facturar"
              aria-label={`Hornear cotización ${q.quoteNumber}`}
              className="inline-flex items-center justify-center w-8 h-8 text-[#0F5132] hover:bg-emerald-50 rounded-md transition-colors"
            >
              <Flame className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeleteQuote(q)}
            title="Eliminar cotización"
            aria-label={`Eliminar ${q.quoteNumber}`}
            className="inline-flex items-center justify-center w-8 h-8 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
});

const POUND_PRESETS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5];

function defaultPackageSizeForUnit(unit: string): number {
  const u = unit.toLowerCase().trim();
  if (u === 'und' || u === 'unidad' || u === 'oz' || u === 'hoja') return 1;
  if (u === 'l' || u === 'litro' || u === 'kg') return 1000;
  return 454; // 1 lb = 454 g/ml
}

function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makeDraftId(): string {
  return `ln-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
}

function fmtNumInput(val: number): string {
  if (!Number.isFinite(val) || val === 0) return '';
  return String(Math.round(val * 10000) / 10000);
}

function buildTitle(baseName: string, lbs: number): string {
  const cleaned = baseName
    .replace(/\s+\d+(\.\d+)?\s*(lb|lbs|libra|libras)$/i, '')
    .trim();
  return `${cleaned || 'Cotización'} ${formatPounds(lbs)}`;
}

export function QuotesView({
  recipes,
  inventoryItems,
  quotes,
  ingredientPrices,
  businessName,
  businessLogo,
  currency,
  loading,
  initialRecipeId,
  savedSourceKey,
  onChangeSourceKey,
  onConsumeInitialRecipe,
  onCreateQuote,
  onUpdateStatus,
  onDeleteQuote,
  onPrintQuote,
  onConvertToBake,
  onGoToExcel,
}: QuotesViewProps) {
  const [customerName, setCustomerName] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [validUntil, setValidUntil] = useState(() => addDaysISO(7));

  // Source key: "rec:<id>" (preferred live recipe), "tpl:<id>", or "custom"
  const [sourceKey, setSourceKey] = useState<string>('');
  const [sheetTitle, setSheetTitle] = useState('');
  const [flavor, setFlavor] = useState('Vainilla clásica');
  const [pounds, setPounds] = useState('1');
  const [basePoundsForScale, setBasePoundsForScale] = useState(1);

  const [lines, setLines] = useState<DraftLine[]>([]);
  const [indirectRateInput, setIndirectRateInput] = useState('20');
  const [marginRateInput, setMarginRateInput] = useState('40');
  const [yieldUnitsInput, setYieldUnitsInput] = useState('30');
  const [deliveryCostInput, setDeliveryCostInput] = useState('');
  const [notes, setNotes] = useState('');
  const [inventoryPickId, setInventoryPickId] = useState('');
  const [sourceNote, setSourceNote] = useState('');

  const [statusFilter, setStatusFilter] = useState<'todas' | QuoteStatus>('todas');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const poundsNum = useMemo(() => {
    const n = Number(pounds);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [pounds]);

  // Smart index prioritizing the most recently updated price across SKU, normalized name, and bakery aliases
  const priceIndex = useMemo(() => buildPriceIndex(ingredientPrices), [ingredientPrices]);

  const lookupPackageInfo = useCallback(
    (
      sku: string,
      name: string,
      fallbackSize: number,
      fallbackPrice: number
    ): { packageSize: number; packagePrice: number; supermarketName: string } => {
      const latest = resolveBestPrice(priceIndex, sku, name);
      if (latest && latest.conversionFactor > 0) {
        return {
          packageSize: latest.conversionFactor,
          packagePrice: latest.unitPrice,
          supermarketName: latest.supermarketName,
        };
      }
      return { packageSize: fallbackSize, packagePrice: fallbackPrice, supermarketName: '' };
    },
    [priceIndex]
  );

  const inventoryOptions = useMemo(
    () =>
      inventoryItems.map((it) => (
        <option key={it.id} value={it.id}>
          {it.sku} · {it.name} ({it.unit})
        </option>
      )),
    [inventoryItems]
  );

  const applyTemplate = (tpl: QuoteRecipeTemplate, lbs: number) => {
    const ratio = tpl.basePounds > 0 ? lbs / tpl.basePounds : 1;
    setSheetTitle(tpl.defaultYieldUnits ? tpl.name.toUpperCase() : buildTitle(tpl.name, lbs));
    setFlavor(tpl.flavor);
    setBasePoundsForScale(lbs);
    setIndirectRateInput(String(tpl.defaultIndirectRate));
    setMarginRateInput(String(tpl.defaultMarginRate));
    setYieldUnitsInput(
      tpl.defaultYieldUnits && tpl.defaultYieldUnits > 0
        ? String(Math.round(tpl.defaultYieldUnits * ratio * 100) / 100)
        : ''
    );
    setLines(
      tpl.lines.map((l) => {
        const scaledQty = roundQty(l.quantity * ratio);
        const saved = lookupPackageInfo(l.code, l.name, l.packageSize, 0);
        const useSaved = saved.packagePrice > 0;
        return {
          id: makeDraftId(),
          code: l.code,
          name: l.name,
          unit: l.unit,
          packageSize: String(useSaved ? saved.packageSize : l.packageSize),
          quantity: fmtNumInput(scaledQty),
          packagePrice: fmtNumInput(useSaved ? saved.packagePrice : l.packagePrice),
          priceManual: false,
          priceSource: useSaved ? saved.supermarketName : '',
        };
      })
    );
    setSourceNote(
      `${tpl.note} · Plantilla de referencia (no se vincula a tus recetas guardadas)`
    );
  };

  const applySavedRecipe = (rec: Recipe, lbs: number, preserveLines?: DraftLine[]) => {
    const ratio = rec.basePounds > 0 ? lbs / rec.basePounds : 1;
    setSheetTitle(buildTitle(rec.name, lbs));
    setFlavor(rec.flavor);
    setBasePoundsForScale(lbs);
    if (!preserveLines) setYieldUnitsInput('');

    const prevBySku = new Map<string, DraftLine>();
    const prevByName = new Map<string, DraftLine>();
    if (preserveLines) {
      for (const old of preserveLines) {
        if (old.code.trim()) prevBySku.set(old.code.toLowerCase().trim(), old);
        if (old.name.trim()) prevByName.set(normalizeIngredientName(old.name), old);
      }
    }

    setLines(
      rec.ingredients.map((ing) => {
        const scaledQty = roundQty(ing.quantityPerBase * ratio);
        const unitLabel = ing.unit === 'unidad' ? 'und' : ing.unit;
        const prev =
          (ing.sku.trim() && prevBySku.get(ing.sku.toLowerCase().trim())) ||
          prevByName.get(normalizeIngredientName(ing.name));
        const pkg = lookupPackageInfo(ing.sku, ing.name, defaultPackageSizeForUnit(unitLabel), 0);
        const keepManual = Boolean(prev?.priceManual);
        return {
          id: prev?.id || makeDraftId(),
          code: ing.sku,
          name: ing.name,
          unit: unitLabel,
          packageSize: keepManual
            ? prev!.packageSize
            : String(pkg.packageSize > 0 ? pkg.packageSize : defaultPackageSizeForUnit(unitLabel)),
          quantity: fmtNumInput(scaledQty),
          packagePrice: keepManual ? prev!.packagePrice : fmtNumInput(pkg.packagePrice),
          priceManual: keepManual,
          priceSource: keepManual ? '' : pkg.supermarketName,
        };
      })
    );
    setSourceNote(
      `Sincronizada con tu receta «${rec.name}» (${rec.ingredients.length} ingr.) · Si editas la receta o sus precios, se actualizan solos aquí (editables).`
    );
  };

  // Load requested recipe (from Recetas -> Cotizar), saved last source, or first real saved recipe
  useEffect(() => {
    if (initialRecipeId) {
      const rec = recipes.find((r) => r.id === initialRecipeId);
      if (rec) {
        const nextKey = `rec:${rec.id}`;
        setSourceKey(nextKey);
        onChangeSourceKey?.(nextKey);
        applySavedRecipe(rec, poundsNum || rec.basePounds || 1);
        onConsumeInitialRecipe?.();
        return;
      }
    }

    if (!sourceKey) {
      // 1. Restore last active source across view navigation
      if (savedSourceKey) {
        if (savedSourceKey.startsWith('rec:')) {
          const rec = recipes.find((r) => `rec:${r.id}` === savedSourceKey);
          if (rec) {
            setSourceKey(savedSourceKey);
            applySavedRecipe(rec, poundsNum || rec.basePounds || 1);
            return;
          }
        } else if (savedSourceKey.startsWith('tpl:')) {
          const tpl = QUOTE_RECIPE_TEMPLATES.find((t) => `tpl:${t.id}` === savedSourceKey);
          if (tpl) {
            setSourceKey(savedSourceKey);
            applyTemplate(tpl, poundsNum || 1);
            return;
          }
        } else if (savedSourceKey === 'custom') {
          setSourceKey('custom');
          setSheetTitle(`Cotización personalizada ${formatPounds(poundsNum || 1)}`);
          setSourceNote('Hoja en blanco — agrega ingredientes desde tu inventario o manualmente');
          setLines([
            {
              id: makeDraftId(),
              code: '',
              name: '',
              unit: 'g',
              packageSize: '454',
              quantity: '',
              packagePrice: '',
            },
          ]);
          return;
        }
      }

      // 2. Default directly to the user's real saved recipes (NOT a hardcoded template)
      if (recipes.length > 0) {
        const firstRec = recipes[0];
        const nextKey = `rec:${firstRec.id}`;
        setSourceKey(nextKey);
        onChangeSourceKey?.(nextKey);
        applySavedRecipe(firstRec, poundsNum || firstRec.basePounds || 1);
      } else if (QUOTE_RECIPE_TEMPLATES[0]) {
        const defaultTpl = QUOTE_RECIPE_TEMPLATES[0];
        setSourceKey(`tpl:${defaultTpl.id}`);
        applyTemplate(defaultTpl, 1);
      }
    }
  }, [initialRecipeId, recipes, savedSourceKey, sourceKey]);

  // If currently on a fallback template before recipes finished loading and user had no saved preference,
  // auto-switch to their real saved recipes only if nothing was manually chosen yet — already handled above!

  // Auto-sync live recipe ingredient edits into the active internal quote builder
  const activeLinkedRecipe = useMemo(
    () => (sourceKey.startsWith('rec:') ? recipes.find((r) => `rec:${r.id}` === sourceKey) || null : null),
    [sourceKey, recipes]
  );

  const activeRecipeSignature = useMemo(() => {
    if (!activeLinkedRecipe) return '';
    return [
      activeLinkedRecipe.id,
      activeLinkedRecipe.name,
      activeLinkedRecipe.flavor,
      activeLinkedRecipe.basePounds,
      activeLinkedRecipe.ingredients
        .map((i) => `${i.sku}|${i.name}|${i.unit}|${i.quantityPerBase}`)
        .join(';'),
    ].join('::');
  }, [activeLinkedRecipe]);

  const [lastSyncedMeta, setLastSyncedMeta] = useState<{ id: string; sig: string } | null>(null);
  useEffect(() => {
    if (!activeLinkedRecipe || !activeRecipeSignature) {
      if (lastSyncedMeta) setLastSyncedMeta(null);
      return;
    }
    if (
      lastSyncedMeta &&
      lastSyncedMeta.id === activeLinkedRecipe.id &&
      lastSyncedMeta.sig !== activeRecipeSignature
    ) {
      // Same linked recipe was edited: sync updated ingredients into internal sheet!
      applySavedRecipe(activeLinkedRecipe, poundsNum || activeLinkedRecipe.basePounds, lines);
    }
    if (!lastSyncedMeta || lastSyncedMeta.sig !== activeRecipeSignature) {
      setLastSyncedMeta({ id: activeLinkedRecipe.id, sig: activeRecipeSignature });
    }
  }, [activeLinkedRecipe, activeRecipeSignature]);

  // Live-sync latest saved prices into non-manual rows whenever ingredientPrices updates
  useEffect(() => {
    if (lines.length === 0 || ingredientPrices.length === 0) return;
    setLines((prev) => {
      let changed = false;
      const next = prev.map((row) => {
        if (row.priceManual || (!row.code.trim() && !row.name.trim())) return row;
        const found = lookupPackageInfo(
          row.code,
          row.name,
          Number(row.packageSize) || defaultPackageSizeForUnit(row.unit),
          0
        );
        if (found.packagePrice <= 0) return row;
        const nextPriceStr = fmtNumInput(found.packagePrice);
        const nextSizeStr = String(found.packageSize);
        if (
          row.packagePrice !== nextPriceStr ||
          row.packageSize !== nextSizeStr ||
          row.priceSource !== found.supermarketName
        ) {
          changed = true;
          return {
            ...row,
            packagePrice: nextPriceStr,
            packageSize: nextSizeStr,
            priceSource: found.supermarketName,
          };
        }
        return row;
      });
      return changed ? next : prev;
    });
  }, [lookupPackageInfo, ingredientPrices.length]);

  const handleSyncAllPrices = () => {
    setLines((prev) =>
      prev.map((row) => {
        if (!row.code.trim() && !row.name.trim()) return row;
        const found = lookupPackageInfo(
          row.code,
          row.name,
          Number(row.packageSize) || defaultPackageSizeForUnit(row.unit),
          0
        );
        if (found.packagePrice <= 0) return row;
        return {
          ...row,
          packageSize: String(found.packageSize),
          packagePrice: fmtNumInput(found.packagePrice),
          priceManual: false,
          priceSource: found.supermarketName,
        };
      })
    );
  };

  const handleSelectSource = (key: string) => {
    setSourceKey(key);
    onChangeSourceKey?.(key);
    const targetLbs = poundsNum || 1;
    if (key.startsWith('tpl:')) {
      const tpl = QUOTE_RECIPE_TEMPLATES.find((t) => `tpl:${t.id}` === key);
      if (tpl) applyTemplate(tpl, targetLbs);
    } else if (key.startsWith('rec:')) {
      const rec = recipes.find((r) => `rec:${r.id}` === key);
      if (rec) applySavedRecipe(rec, targetLbs);
    } else {
      setBasePoundsForScale(targetLbs);
      setSheetTitle(`Cotización personalizada ${formatPounds(targetLbs)}`);
      setYieldUnitsInput('');
      setSourceNote('Hoja en blanco — agrega ingredientes desde tu inventario o manualmente');
      setLines([
        {
          id: makeDraftId(),
          code: '',
          name: '',
          unit: 'g',
          packageSize: '454',
          quantity: '',
          packagePrice: '',
        },
      ]);
    }
  };

  const handleRestoreBase = () => {
    handleSelectSource(sourceKey);
  };

  const handleWeightChange = (newLbsStr: string) => {
    setPounds(newLbsStr);
    const nextLbs = Number(newLbsStr);
    if (!Number.isFinite(nextLbs) || nextLbs <= 0) return;
    if (basePoundsForScale > 0 && Math.abs(nextLbs - basePoundsForScale) > 0.0001) {
      const ratio = nextLbs / basePoundsForScale;
      setLines((prev) =>
        prev.map((row) => {
          const q = Number(row.quantity);
          if (!Number.isFinite(q) || q <= 0) return row;
          return { ...row, quantity: fmtNumInput(roundQty(q * ratio)) };
        })
      );
      setYieldUnitsInput((prev) => {
        const y = Number(prev);
        if (!Number.isFinite(y) || y <= 0) return prev;
        return String(Math.round(y * ratio * 100) / 100);
      });
      setSheetTitle((prev) => buildTitle(prev, nextLbs));
      setBasePoundsForScale(nextLbs);
    }
  };

  const updateLine = useCallback((id: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);

  const removeLine = useCallback((id: string) => {
    setLines((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handleDownloadInternal = useCallback(
    (q: Quote) => {
      downloadQuotePdf(q, businessName, currency, true, businessLogo, false);
    },
    [businessName, currency, businessLogo]
  );

  const addBlankLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: makeDraftId(),
        code: '',
        name: '',
        unit: 'g',
        packageSize: '454',
        quantity: '100',
        packagePrice: '',
      },
    ]);
  };

  const addFromInventory = (itemId: string) => {
    if (!itemId) return;
    const item = inventoryItems.find((it) => it.id === itemId);
    if (!item) return;
    const unitLabel = item.unit === 'unidad' ? 'und' : item.unit;
    const pkg = lookupPackageInfo(item.sku, item.name, defaultPackageSizeForUnit(unitLabel), 0);
    setLines((prev) => [
      ...prev,
      {
        id: makeDraftId(),
        code: item.sku,
        name: item.name,
        unit: unitLabel,
        packageSize: String(pkg.packageSize),
        quantity: unitLabel === 'und' ? '1' : '100',
        packagePrice: fmtNumInput(pkg.packagePrice),
        priceManual: false,
        priceSource: pkg.supermarketName,
      },
    ]);
    setInventoryPickId('');
  };

  // Unrounded live computation matching Excel precision:
  //   Costo Unitario = Precio x lb ÷ Unidad
  //   Costo en Receta = Cantidad × Costo Unitario
  const computedRows = useMemo(
    () =>
      lines.map((l) => {
        const pkgSizeNum = Number(l.packageSize);
        const safePkgSize = Number.isFinite(pkgSizeNum) && pkgSizeNum > 0 ? pkgSizeNum : 1;
        const qtyNum = Number(l.quantity);
        const safeQty = Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 0;
        const pkgPriceNum = Number(l.packagePrice);
        const safePkgPrice = Number.isFinite(pkgPriceNum) && pkgPriceNum > 0 ? pkgPriceNum : 0;

        const rawUnitCost = safePkgPrice / safePkgSize;
        const rawLineTotal = safeQty * rawUnitCost;
        const line: QuoteLineItem = {
          code: l.code.trim(),
          name: l.name.trim(),
          unit: l.unit.trim() || 'und',
          packageSize: safePkgSize,
          quantity: safeQty,
          packagePrice: safePkgPrice,
          unitCost: Math.round(rawUnitCost * 10000) / 10000,
          lineTotal: roundAmount(rawLineTotal),
        };
        return { line, rawUnitCost, rawLineTotal };
      }),
    [lines]
  );

  const computedLines = useMemo(() => computedRows.map((r) => r.line), [computedRows]);

  const ingredientsRawTotal = useMemo(
    () => computedRows.reduce((acc, r) => acc + r.rawLineTotal, 0),
    [computedRows]
  );
  const ingredientsTotal = roundAmount(ingredientsRawTotal);

  const indirectRateNum =
    Number(indirectRateInput) >= 0 && Number.isFinite(Number(indirectRateInput))
      ? Math.min(200, Number(indirectRateInput))
      : 0;
  const indirectCostRaw = ingredientsRawTotal * (indirectRateNum / 100);
  const indirectCost = roundAmount(indirectCostRaw);
  const totalProductionRaw = ingredientsRawTotal + indirectCostRaw;
  const totalProductionCost = roundAmount(totalProductionRaw);

  const marginRateNum =
    Number(marginRateInput) >= 0 && Number.isFinite(Number(marginRateInput))
      ? Math.min(1000, Number(marginRateInput))
      : 0;
  const salePriceRaw = totalProductionRaw * (1 + marginRateNum / 100);
  const salePrice = roundAmount(salePriceRaw);
  const profitNum = roundAmount(Math.max(0, salePrice - totalProductionCost));

  const yieldUnitsNum =
    Number(yieldUnitsInput) > 0 && Number.isFinite(Number(yieldUnitsInput))
      ? Math.min(100000, Number(yieldUnitsInput))
      : 0;
  const costPerYieldUnit = yieldUnitsNum > 0 ? roundAmount(salePriceRaw / yieldUnitsNum) : 0;

  const deliveryCostNum =
    Number(deliveryCostInput) > 0 && Number.isFinite(Number(deliveryCostInput))
      ? roundAmount(Number(deliveryCostInput))
      : 0;
  const finalTotalPrice = roundAmount(salePrice + deliveryCostNum);

  const stats = useMemo(() => {
    let totalQuoted = 0;
    let totalApproved = 0;
    let totalProfitProj = 0;
    quotes.forEach((q) => {
      if (q.status !== 'rechazada') {
        totalQuoted += q.totalPrice;
        totalProfitProj += q.profit;
      }
      if (q.status === 'aprobada' || q.status === 'convertida') {
        totalApproved += q.totalPrice;
      }
    });
    return {
      count: quotes.length,
      totalQuoted,
      totalApproved,
      totalProfitProj,
    };
  }, [quotes]);

  const filteredQuotes = useMemo(() => {
    if (statusFilter === 'todas') return quotes;
    return quotes.filter((q) => q.status === statusFilter);
  }, [quotes, statusFilter]);

  const linkedRecipeId = sourceKey.startsWith('rec:') ? sourceKey.slice(4) : undefined;

  const handleSave = async (
    e: FormEvent,
    openPrint: boolean,
    mode: 'hoja' | 'cliente' = 'hoja'
  ) => {
    e.preventDefault();
    setError('');

    if (!customerName.trim()) {
      setError('Ingresa el nombre del cliente para guardar la cotización.');
      return;
    }
    if (!sheetTitle.trim()) {
      setError('Escribe el nombre del producto o receta en la cotización.');
      return;
    }
    if (poundsNum <= 0) {
      setError('Ingresa un peso mayor a 0 (desde 1/4 lb).');
      return;
    }
    const validLines = computedLines.filter((l) => l.name.length > 0);
    if (validLines.length === 0) {
      setError('Agrega al menos un ingrediente a la tabla de cotización.');
      return;
    }
    if (finalTotalPrice <= 0) {
      setError('El precio de venta debe ser mayor a 0. Revisa las cantidades y costos unitarios.');
      return;
    }

    setSaving(true);
    try {
      await onCreateQuote(
        {
          customerName: customerName.trim(),
          eventDate: eventDate || '',
          validUntil: validUntil || todayISO(),
          recipeId: linkedRecipeId,
          recipeName: sheetTitle.trim(),
          flavor: flavor.trim() || 'Vainilla clásica',
          pounds: poundsNum,
          productionCost: totalProductionCost,
          extrasCost: 0,
          deliveryCost: deliveryCostNum,
          profit: profitNum,
          totalPrice: finalTotalPrice,
          status: openPrint ? 'enviada' : 'borrador',
          notes: notes.trim(),
          quoteLines: validLines,
          indirectCostRate: indirectRateNum,
          indirectCost,
          marginRate: marginRateNum,
          yieldUnits: yieldUnitsNum > 0 ? yieldUnitsNum : undefined,
        },
        openPrint,
        mode
      );
      setCustomerName('');
      setEventDate('');
      setDeliveryCostInput('');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la cotización.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Cotizaciones guardadas</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {stats.count}
          </p>
          <p className="mt-1 text-xs text-slate-500">Activas y en historial</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Valor total cotizado</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {formatMoney(stats.totalQuoted, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Excluye rechazadas</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Aprobadas / facturadas</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F5132]">
            {formatMoney(stats.totalApproved, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Pedidos confirmados</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Ganancia proyectada</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0F5132]">
            {formatMoney(stats.totalProfitProj, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Sobre costos de producción</p>
        </div>
      </div>

      {/* Live Spreadsheet-Format Quote Builder */}
      <form
        onSubmit={(e) => void handleSave(e, false)}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#0F5132]" aria-hidden="true" />
              <span>Cotizador en formato hoja de costos</span>
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Selecciona una receta predeterminada o una tuya, agrega o elimina ingredientes y ajusta los costos unitarios, indirectos y precio de venta en {currency}.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Importar Excel
          </button>
        </div>

        {error && (
          <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        {/* Customer & Dates */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="q-customer" className="block text-xs font-medium text-slate-700">
              Cliente *
            </label>
            <input
              id="q-customer"
              type="text"
              required
              maxLength={FIELD_LIMITS.assignedTo}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Ej. Ana Pérez / Cumpleaños infantil"
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>
          <div>
            <label htmlFor="q-event" className="block text-xs font-medium text-slate-700">
              Fecha de entrega (opcional)
            </label>
            <input
              id="q-event"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="q-valid" className="block text-xs font-medium text-slate-700">
              Válida hasta
            </label>
            <input
              id="q-valid"
              type="date"
              required
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {/* Recipe Selector + Title + Weight */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-4">
            <label htmlFor="q-recipe" className="block text-xs font-medium text-slate-700">
              Receta (Mis recetas sincronizadas / Plantillas)
            </label>
            <select
              id="q-recipe"
              value={sourceKey}
              onChange={(e) => handleSelectSource(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
            >
              {recipes.length > 0 && (
                <optgroup label="Mis recetas guardadas (sincronizadas)">
                  {recipes.map((r) => (
                    <option key={r.id} value={`rec:${r.id}`}>
                      {r.name} ({r.ingredients.length} ingr.)
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Plantillas de referencia — Bizcochos">
                {QUOTE_RECIPE_TEMPLATES.filter((t) => t.group === 'Bizcochos').map((t) => (
                  <option key={t.id} value={`tpl:${t.id}`}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Plantillas de referencia — Mesa de Postres">
                {QUOTE_RECIPE_TEMPLATES.filter((t) => t.group === 'Mesa de Postres').map((t) => (
                  <option key={t.id} value={`tpl:${t.id}`}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
              <option value="custom">— Hoja en blanco personalizada —</option>
            </select>
            {sourceNote && <p className="mt-1 text-[11px] text-slate-500">{sourceNote}</p>}
          </div>

          <div className="md:col-span-3">
            <label htmlFor="q-title" className="block text-xs font-medium text-slate-700">
              Título de la hoja
            </label>
            <input
              id="q-title"
              type="text"
              maxLength={FIELD_LIMITS.name}
              value={sheetTitle}
              onChange={(e) => setSheetTitle(e.target.value)}
              placeholder="Ej. Bizcocho de chocolate 1 lb"
              className="mt-1 w-full px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="q-flavor" className="block text-xs font-medium text-slate-700">
              Sabor
            </label>
            <input
              id="q-flavor"
              list="quote-flavor-list"
              maxLength={FIELD_LIMITS.flavor}
              value={flavor}
              onChange={(e) => setFlavor(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
            <datalist id="quote-flavor-list">
              {FLAVOR_PRESETS.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="q-lb" className="block text-xs font-medium text-slate-700">
              Peso (escala cantidades automáticamente)
            </label>
            <input
              id="q-lb"
              type="number"
              step="any"
              min="0.1"
              max="500"
              value={pounds}
              onChange={(e) => handleWeightChange(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm font-mono font-semibold tabular-nums border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {POUND_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleWeightChange(String(p))}
                  className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors ${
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
        </div>

        {/* EXACT FORMULA GUIDE */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              <strong className="text-slate-800">Unidad:</strong> 454 (1 lb en g/ml) · 1000 (1 kg/L) · 16 (1 lb en oz) · 1 (und/oz)
            </span>
            <span className="font-mono text-[#0F5132]">
              Costo Unitario = Precio x lb ÷ Unidad
            </span>
            <span className="font-mono text-slate-700">
              Costo en Receta = Cantidad × Costo Unitario
            </span>
          </div>
        </div>

        {/* EXACT SPREADSHEET-STYLE COSTING TABLE */}
        <div className="border-2 border-slate-900 rounded-lg overflow-hidden bg-white">
          {/* Centered bold title row matching the screenshot */}
          <div className="bg-slate-50 border-b-2 border-slate-900 px-4 py-2.5 text-center">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
              {sheetTitle || 'Hoja de costos de receta'}
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-white border-b border-slate-900 text-slate-900 font-bold">
                  <th className="border-r border-slate-300 py-2 px-2.5 text-left w-24 whitespace-nowrap">
                    Código
                  </th>
                  <th className="border-r border-slate-300 py-2 px-2.5 text-left min-w-[180px]">
                    Ingrediente
                  </th>
                  <th
                    className="border-r border-slate-300 py-2 px-2 text-right w-28 whitespace-nowrap"
                    title="Equivalencia de compra: 454 = 1 lb (g/ml), 1000 = 1 L/kg, 1 = unidad"
                  >
                    Unidad
                  </th>
                  <th className="border-r border-slate-300 py-2 px-2 text-right w-24 whitespace-nowrap">
                    Cantidad
                  </th>
                  <th
                    className="border-r border-slate-300 py-2 px-2 text-right w-28 whitespace-nowrap"
                    title="Precio pagado por la unidad de compra indicada en la columna Unidad"
                  >
                    Precio x lb
                  </th>
                  <th
                    className="border-r border-slate-300 py-2 px-2 text-right w-28 whitespace-nowrap"
                    title="Fórmula automática: Precio x lb ÷ Unidad"
                  >
                    Costo Unitario
                  </th>
                  <th
                    className="border-r border-slate-300 py-2 px-3 text-right w-32 whitespace-nowrap"
                    title="Fórmula automática: Cantidad × (Precio x lb ÷ Unidad)"
                  >
                    Costo en Receta
                  </th>
                  <th className="py-2 px-1.5 text-center w-9" aria-label="Eliminar">
                    &nbsp;
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((row, idx) => {
                  const computed = computedRows[idx];
                  return (
                    <QuoteLineRow
                      key={row.id}
                      row={row}
                      rawUnitCost={computed.rawUnitCost}
                      lineTotal={computed.line.lineTotal}
                      currency={currency}
                      onUpdate={updateLine}
                      onRemove={removeLine}
                    />
                  );
                })}

                {/* Add / Restore toolbar row inside table */}
                <tr className="border-b-2 border-slate-900 bg-slate-50">
                  <td colSpan={8} className="px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={addBlankLine}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F5132] bg-white border border-emerald-300 hover:bg-emerald-50 rounded transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          Agregar ingrediente
                        </button>

                        {inventoryItems.length > 0 && (
                          <select
                            value={inventoryPickId}
                            onChange={(e) => addFromInventory(e.target.value)}
                            aria-label="Agregar ingrediente desde inventario"
                            className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white text-slate-700 max-w-[240px]"
                          >
                            <option value="">+ Agregar desde Inventario...</option>
                            {inventoryOptions}
                          </select>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {ingredientPrices.length > 0 && (
                          <button
                            type="button"
                            onClick={handleSyncAllPrices}
                            title="Trae los últimos precios guardados en Inventario y Reposición y stock (reemplaza precios editados)"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors"
                          >
                            <RefreshCw className="w-3 h-3" aria-hidden="true" />
                            Sincronizar precios
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleRestoreBase}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          Restaurar receta base
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>

                {/* Summary Row 1: Total */}
                <tr className="border-b border-slate-300">
                  <td className="border-r border-slate-300" />
                  <td colSpan={5} className="border-r border-slate-300 px-3 py-2 text-slate-900">
                    Total
                  </td>
                  <td className="border-r border-slate-300 px-3 py-2 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {formatMoney(ingredientsTotal, currency)}
                  </td>
                  <td />
                </tr>

                {/* Summary Row 2: Costos indirectos (gas, luz, agua, desgaste, limpia) */}
                <tr className="border-b border-slate-300">
                  <td className="border-r border-slate-300" />
                  <td colSpan={5} className="border-r border-slate-300 px-3 py-2 text-slate-900">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>Costos indirectos (gas, luz, agua, desgaste, limpia)</span>
                      <label className="inline-flex items-center gap-1 text-xs text-slate-500 font-mono">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          max="200"
                          value={indirectRateInput}
                          onChange={(e) => setIndirectRateInput(e.target.value)}
                          aria-label="Porcentaje de costos indirectos"
                          className="w-14 px-1.5 py-0.5 text-right border border-slate-300 rounded bg-white text-slate-800 focus:border-[#0F5132] outline-none"
                        />
                        <span>%</span>
                      </label>
                    </div>
                  </td>
                  <td className="border-r border-slate-300 px-3 py-2 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {formatMoney(indirectCost, currency)}
                  </td>
                  <td />
                </tr>

                {/* Summary Row 3: Costo total de producción */}
                <tr className="border-b border-slate-900">
                  <td className="border-r border-slate-300" />
                  <td colSpan={5} className="border-r border-slate-300 px-3 py-2 text-slate-900">
                    Costo total de producción
                  </td>
                  <td className="border-r border-slate-300 px-3 py-2 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {formatMoney(totalProductionCost, currency)}
                  </td>
                  <td />
                </tr>

                {/* Summary Row 4: Precio de venta (bold matching screenshot) */}
                <tr className="bg-emerald-50/60 font-bold border-b border-slate-300">
                  <td className="border-r border-slate-300" />
                  <td colSpan={5} className="border-r border-slate-300 px-3 py-2.5 text-slate-900">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>Precio de venta</span>
                      <div className="flex flex-wrap items-center gap-1.5 font-normal text-xs">
                        <span className="text-slate-500">Margen:</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          max="1000"
                          value={marginRateInput}
                          onChange={(e) => setMarginRateInput(e.target.value)}
                          aria-label="Porcentaje de ganancia"
                          className="w-14 px-1.5 py-0.5 text-right font-mono border border-slate-300 rounded bg-white text-slate-900 focus:border-[#0F5132] outline-none"
                        />
                        <span className="font-mono text-slate-500">%</span>
                        {[20, 30, 40, 50, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setMarginRateInput(String(pct))}
                            className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors ${
                              Math.abs(marginRateNum - pct) < 0.01
                                ? 'bg-[#0F5132] text-white border-[#0F5132]'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            +{pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </td>
                  <td className="border-r border-slate-300 px-3 py-2.5 text-right font-mono tabular-nums text-[#0F5132] text-base whitespace-nowrap">
                    {formatMoney(salePrice, currency)}
                  </td>
                  <td />
                </tr>

                {/* Summary Row 5: Costo x UND (optional yield units matching screenshot) */}
                <tr className="bg-white">
                  <td className="border-r border-slate-300" />
                  <td colSpan={4} className="border-r border-slate-300 px-3 py-1.5 text-[11px] text-slate-500">
                    Rendimiento por tanda (opcional): Precio de venta ÷ unidades producidas
                  </td>
                  <td className="border-r border-slate-300 px-2 py-1.5 text-right font-bold text-slate-900 whitespace-nowrap">
                    <label className="inline-flex items-center justify-end gap-1 text-xs">
                      <span>Costo x</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        max="100000"
                        value={yieldUnitsInput}
                        onChange={(e) => setYieldUnitsInput(e.target.value)}
                        placeholder="0"
                        aria-label="Unidades que rinde la receta"
                        className="w-12 px-1 py-0.5 text-right font-mono border border-slate-300 rounded bg-white text-slate-900 focus:border-[#0F5132] outline-none"
                      />
                      <span>UND</span>
                    </label>
                  </td>
                  <td className="border-r border-slate-300 px-3 py-1.5 text-right font-mono tabular-nums font-bold text-red-600 whitespace-nowrap">
                    {yieldUnitsNum > 0 ? formatMoney(costPerYieldUnit, currency) : '—'}
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Optional Delivery + Notes + Save Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-2">
            <label htmlFor="q-delivery" className="block text-xs font-medium text-slate-700">
              Envío (opcional)
            </label>
            <input
              id="q-delivery"
              type="number"
              step="any"
              min="0"
              value={deliveryCostInput}
              onChange={(e) => setDeliveryCostInput(e.target.value)}
              placeholder="0.00"
              className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>
          <div className="lg:col-span-4">
            <label htmlFor="q-notes" className="block text-xs font-medium text-slate-700">
              Notas o condiciones (visibles en el PDF)
            </label>
            <input
              id="q-notes"
              type="text"
              maxLength={FIELD_LIMITS.notes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Se requiere 50% de adelanto para reservar la fecha."
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>
          <div className="lg:col-span-6 flex flex-wrap items-center justify-end gap-2">
            <div className="text-right mr-2">
              <span className="block text-[10px] text-slate-500">
                Ganancia neta: {formatMoney(profitNum, currency)}
              </span>
              <span className="block text-sm font-bold font-mono tabular-nums text-[#0F5132]">
                Final: {formatMoney(finalTotalPrice, currency)}
              </span>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-3.5 py-2.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              Guardar borrador
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => void handleSave(e, true, 'hoja')}
              title="Guarda y abre la cotización interna con todos tus costos y margen"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              Ver cotización
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => void handleSave(e, true, 'cliente')}
              title="Guarda y abre una cotización limpia para el cliente sin costos ni margen"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
              Cotización cliente
            </button>
          </div>
        </div>
      </form>

      {/* Quotes History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">Historial de cotizaciones</h2>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'todas' | QuoteStatus)}
              aria-label="Filtrar cotizaciones por estado"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="todas">Todos los estados</option>
              {(Object.keys(QUOTE_STATUS_LABELS) as QuoteStatus[]).map((st) => (
                <option key={st} value={st}>
                  {QUOTE_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => exportQuotesToExcel(quotes)}
            disabled={quotes.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Exportar Excel
          </button>
        </div>

        {filteredQuotes.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No hay cotizaciones registradas en esta vista. Usa el cotizador arriba para generar y guardar tu primer presupuesto.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 whitespace-nowrap">Código</th>
                  <th className="py-3 px-4">Cliente / Entrega</th>
                  <th className="py-3 px-4">Producto y sabor</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Peso</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Costo prod.</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Ganancia</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total</th>
                  <th className="py-3 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredQuotes.map((q) => (
                  <QuoteHistoryRow
                    key={q.id}
                    q={q}
                    currency={currency}
                    onUpdateStatus={onUpdateStatus}
                    onPrintQuote={onPrintQuote}
                    onDownloadInternal={handleDownloadInternal}
                    onConvertToBake={onConvertToBake}
                    onDeleteQuote={onDeleteQuote}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
