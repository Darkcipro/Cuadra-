import { CheckCircle2, ChevronDown, ChevronUp, Download, FileSpreadsheet, Layers, Upload, X } from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import type { MultiSheetImportPayload } from '../lib/dataService';
import {
  detectColumnMapping,
  detectCostColumnMapping,
  downloadCostProductionTemplate,
  downloadInventoryTemplate,
  exportFullReportToExcel,
  exportInventoryToExcel,
  exportMovementsToExcel,
  exportProductionsToExcel,
  exportTransactionsToExcel,
  extractMultiSheetPayload,
  mapRowsToCostTiers,
  mapRowsToInventory,
  MAX_EXCEL_BYTES,
  parseAllWorkbookSheets,
  parseWorkbookFile,
  type CostColumnMap,
  type CostTierImportRow,
  type InventoryColumnMap,
  type MultiSheetColumnMap,
  type MultiSheetRole,
  type MultiSheetSelection,
  type ParsedMultiSheet,
  type ParsedSheet,
} from '../lib/excel';
import { formatMoney, formatQty } from '../lib/format';
import { formatPounds } from '../lib/units';
import {
  INVENTORY_CATEGORIES,
  type CurrencyCode,
  type InventoryItem,
  type ProductionBatch,
  type Recipe,
  type StockMovement,
  type Supermarket,
  type Transaction,
} from '../types';

interface ExcelViewProps {
  existingItems: InventoryItem[];
  recipes: Recipe[];
  productions: ProductionBatch[];
  movements: StockMovement[];
  transactions: Transaction[];
  supermarkets: Supermarket[];
  currency: CurrencyCode;
  defaultMinStock: number;
  onImport: (
    rows: ReturnType<typeof mapRowsToInventory>,
    mode: 'sumar' | 'reemplazar'
  ) => Promise<{ created: number; updated: number }>;
  onImportCosts: (
    rows: CostTierImportRow[]
  ) => Promise<{ recipesUpdated: number; tiersApplied: number; unmatched: string[] }>;
  onImportMultiSheet: (payload: MultiSheetImportPayload) => Promise<{
    itemsCreated: number;
    itemsUpdated: number;
    pricesSaved: number;
    recipesUpdated: number;
    tiersApplied: number;
    supermarketsAdded: number;
  }>;
  onGoToInventory: () => void;
  onGoToRecipes: () => void;
  onGoToRestock: () => void;
}

const INVENTORY_FIELDS: { key: keyof InventoryColumnMap; label: string; required?: boolean }[] = [
  { key: 'name', label: 'Nombre / Producto', required: true },
  { key: 'quantity', label: 'Cantidad / Stock' },
  { key: 'sku', label: 'Código / SKU' },
  { key: 'category', label: 'Categoría' },
  { key: 'unit', label: 'Unidad de medida' },
  { key: 'minStock', label: 'Stock mínimo' },
  { key: 'location', label: 'Ubicación' },
  { key: 'notes', label: 'Notas' },
];

const COST_FIELDS: { key: keyof CostColumnMap; label: string; required?: boolean }[] = [
  { key: 'recipe', label: 'Receta / Bizcocho', required: true },
  { key: 'pounds', label: 'Peso (1/4 lb, 1/2 lb, 1 lb...)' },
  { key: 'cost', label: 'Costo de producción' },
  { key: 'price', label: 'Precio de venta / establecido' },
];

export function ExcelView({
  existingItems,
  recipes,
  productions,
  movements,
  transactions,
  supermarkets,
  currency,
  defaultMinStock,
  onImport,
  onImportCosts,
  onImportMultiSheet,
  onGoToInventory,
  onGoToRecipes,
  onGoToRestock,
}: ExcelViewProps) {
  const [activeTab, setActiveTab] = useState<'multihoja' | 'costos' | 'inventario'>('multihoja');

  // --- Multi-Sheet Workbook Importer State ---
  const multiInputRef = useRef<HTMLInputElement>(null);
  const [multiFileName, setMultiFileName] = useState('');
  const [multiSheets, setMultiSheets] = useState<ParsedMultiSheet[]>([]);
  const [multiSelections, setMultiSelections] = useState<MultiSheetSelection[]>([]);
  const [globalSupermarket, setGlobalSupermarket] = useState(supermarkets[0]?.name || '');
  const [expandedSheets, setExpandedSheets] = useState<Set<string>>(new Set());
  const [multiDragActive, setMultiDragActive] = useState(false);
  const [multiImporting, setMultiImporting] = useState(false);
  const [multiError, setMultiError] = useState('');
  const [multiResult, setMultiResult] = useState<{
    itemsCreated: number;
    itemsUpdated: number;
    pricesSaved: number;
    recipesUpdated: number;
    tiersApplied: number;
    supermarketsAdded: number;
  } | null>(null);

  const effectiveSelections = useMemo(
    () =>
      multiSelections.map((sel) => ({
        ...sel,
        defaultSupermarket: sel.defaultSupermarket || globalSupermarket,
      })),
    [multiSelections, globalSupermarket]
  );

  const multiPreview = useMemo(() => {
    if (multiSheets.length === 0) {
      return { inventoryRows: [], priceRows: [], costRows: [], supermarkets: [] };
    }
    return extractMultiSheetPayload(multiSheets, effectiveSelections, existingItems, defaultMinStock);
  }, [multiSheets, effectiveSelections, existingItems, defaultMinStock]);

  // --- Inventory Importer State ---
  const invInputRef = useRef<HTMLInputElement>(null);
  const [invBuffer, setInvBuffer] = useState<ArrayBuffer | null>(null);
  const [invParsed, setInvParsed] = useState<ParsedSheet | null>(null);
  const [invMapping, setInvMapping] = useState<InventoryColumnMap>({
    sku: '',
    name: '',
    category: '',
    unit: '',
    quantity: '',
    minStock: '',
    location: '',
    notes: '',
  });
  const [importMode, setImportMode] = useState<'sumar' | 'reemplazar'>('sumar');
  const [invDragActive, setInvDragActive] = useState(false);
  const [invImporting, setInvImporting] = useState(false);
  const [invError, setInvError] = useState('');
  const [invResult, setInvResult] = useState<{ created: number; updated: number } | null>(null);

  const invPreviewRows = useMemo(() => {
    if (!invParsed) return [];
    return mapRowsToInventory(invParsed.rows, invMapping, defaultMinStock);
  }, [invParsed, invMapping, defaultMinStock]);

  // --- Cost of Production Importer State ---
  const costInputRef = useRef<HTMLInputElement>(null);
  const [costBuffer, setCostBuffer] = useState<ArrayBuffer | null>(null);
  const [costParsed, setCostParsed] = useState<ParsedSheet | null>(null);
  const [costMapping, setCostMapping] = useState<CostColumnMap>({
    recipe: '',
    pounds: '',
    cost: '',
    price: '',
  });
  const [costDragActive, setCostDragActive] = useState(false);
  const [costImporting, setCostImporting] = useState(false);
  const [costError, setCostError] = useState('');
  const [costResult, setCostResult] = useState<{
    recipesUpdated: number;
    tiersApplied: number;
    unmatched: string[];
  } | null>(null);

  const costPreviewRows = useMemo(() => {
    if (!costParsed) return [];
    return mapRowsToCostTiers(costParsed.rows, costMapping);
  }, [costParsed, costMapping]);

  // --- Inventory Handlers ---
  const loadInvFile = async (file: File) => {
    setInvError('');
    setInvResult(null);
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.xlsx') && !ext.endsWith('.xls') && !ext.endsWith('.csv')) {
      setInvError('Selecciona un archivo .xlsx, .xls o .csv.');
      return;
    }
    if (file.size > MAX_EXCEL_BYTES) {
      setInvError('El archivo supera el límite permitido de 5 MB.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const sheet = parseWorkbookFile(buffer, file.name);
      if (sheet.headers.length === 0 || sheet.rows.length === 0) {
        setInvError('El archivo no contiene filas de datos válidas en la primera hoja.');
        return;
      }
      setInvBuffer(buffer);
      setInvParsed(sheet);
      setInvMapping(detectColumnMapping(sheet.headers));
    } catch {
      setInvError('No pudimos leer el archivo Excel. Verifica que no esté dañado ni protegido con contraseña.');
    }
  };

  const handleInvCommit = async () => {
    setInvError('');
    if (!invMapping.name) {
      setInvError('Debes asignar al menos la columna "Nombre / Producto".');
      return;
    }
    if (invPreviewRows.length === 0) {
      setInvError('No hay filas válidas para importar con el mapeo actual.');
      return;
    }
    setInvImporting(true);
    try {
      const summary = await onImport(invPreviewRows, importMode);
      setInvResult(summary);
    } catch (err) {
      setInvError(err instanceof Error ? err.message : 'No se pudo completar la importación.');
    } finally {
      setInvImporting(false);
    }
  };

  // --- Cost Handlers ---
  const loadCostFile = async (file: File) => {
    setCostError('');
    setCostResult(null);
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.xlsx') && !ext.endsWith('.xls') && !ext.endsWith('.csv')) {
      setCostError('Selecciona un archivo .xlsx, .xls o .csv.');
      return;
    }
    if (file.size > MAX_EXCEL_BYTES) {
      setCostError('El archivo supera el límite permitido de 5 MB.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const sheet = parseWorkbookFile(buffer, file.name);
      if (sheet.headers.length === 0 || sheet.rows.length === 0) {
        setCostError('El archivo no contiene filas de datos válidas en la primera hoja.');
        return;
      }
      setCostBuffer(buffer);
      setCostParsed(sheet);
      setCostMapping(detectCostColumnMapping(sheet.headers));
    } catch {
      setCostError('No pudimos leer el archivo de costo de producción. Verifica el formato.');
    }
  };

  const handleCostCommit = async () => {
    setCostError('');
    if (recipes.length === 0) {
      setCostError('Primero carga tus recetas en la sección Recetas para poder asignar los precios.');
      return;
    }
    if (!costMapping.recipe) {
      setCostError('Asigna la columna "Receta / Bizcocho".');
      return;
    }
    if (costPreviewRows.length === 0) {
      setCostError('No se detectaron filas con costo o precio mayor a 0.');
      return;
    }
    setCostImporting(true);
    try {
      const res = await onImportCosts(costPreviewRows);
      setCostResult(res);
    } catch (err) {
      setCostError(err instanceof Error ? err.message : 'No se pudieron aplicar los precios.');
    } finally {
      setCostImporting(false);
    }
  };

  // --- Multi-Sheet Handlers ---
  const loadMultiFile = async (file: File) => {
    setMultiError('');
    setMultiResult(null);
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.xlsx') && !ext.endsWith('.xls') && !ext.endsWith('.csv')) {
      setMultiError('Selecciona un archivo .xlsx, .xls o .csv.');
      return;
    }
    if (file.size > MAX_EXCEL_BYTES) {
      setMultiError('El archivo supera el límite permitido de 5 MB.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const sheets = parseAllWorkbookSheets(buffer, file.name);
      if (sheets.length === 0 || sheets.every((s) => s.rows.length === 0)) {
        setMultiError('El libro no contiene hojas con filas de datos válidas.');
        return;
      }
      setMultiFileName(file.name);
      setMultiSheets(sheets);
      setMultiSelections(
        sheets.map((s) => ({
          sheetName: s.sheetName,
          role: s.suggestedRole,
          mapping: { ...s.mapping },
          defaultSupermarket: '',
          defaultCategory: s.sheetName,
        }))
      );
      setExpandedSheets(new Set());
      setActiveTab('multihoja');
    } catch {
      setMultiError('No pudimos leer el libro Excel. Verifica que no esté dañado ni protegido con contraseña.');
    }
  };

  const updateSelection = (
    sheetName: string,
    patch: Partial<MultiSheetSelection>
  ) => {
    setMultiSelections((prev) =>
      prev.map((s) => (s.sheetName === sheetName ? { ...s, ...patch } : s))
    );
  };

  const updateSelectionMap = (
    sheetName: string,
    key: keyof MultiSheetColumnMap,
    value: string
  ) => {
    setMultiSelections((prev) =>
      prev.map((s) =>
        s.sheetName === sheetName
          ? { ...s, mapping: { ...s.mapping, [key]: value } }
          : s
      )
    );
  };

  const toggleExpandSheet = (sheetName: string) => {
    setExpandedSheets((prev) => {
      const next = new Set(prev);
      if (next.has(sheetName)) next.delete(sheetName);
      else next.add(sheetName);
      return next;
    });
  };

  const handleMultiCommit = async () => {
    setMultiError('');
    if (
      multiPreview.inventoryRows.length === 0 &&
      multiPreview.priceRows.length === 0 &&
      multiPreview.costRows.length === 0
    ) {
      setMultiError(
        'No se detectaron artículos, precios ni costos válidos en las hojas activas. Revisa las columnas asignadas.'
      );
      return;
    }
    setMultiImporting(true);
    try {
      const res = await onImportMultiSheet(multiPreview);
      setMultiResult(res);
    } catch (err) {
      setMultiError(err instanceof Error ? err.message : 'No se pudo completar la importación del libro.');
    } finally {
      setMultiImporting(false);
    }
  };

  const activeSheetsCount = multiSelections.filter((s) => s.role !== 'ignorar').length;

  return (
    <div className="space-y-6">
      {/* Segmented Switch */}
      <div className="inline-flex flex-wrap bg-white border border-slate-200 rounded-xl p-1 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('multihoja')}
          className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
            activeTab === 'multihoja'
              ? 'bg-[#0F5132] text-white'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
          Libro completo (Multi-hoja)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('costos')}
          className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'costos'
              ? 'bg-[#0F5132] text-white'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Costo de producción (1 hoja)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('inventario')}
          className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'inventario'
              ? 'bg-[#0F5132] text-white'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Inventario (solo existencias)
        </button>
      </div>

      {/* MULTI-SHEET WORKBOOK IMPORTER */}
      {activeTab === 'multihoja' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Importar libro completo con varias hojas (ej. 7 hojas «mesa de postres»)
              </h2>
              <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                Sube tu archivo <span className="font-mono text-xs">.xlsx</span> completo y lee{' '}
                <strong>todas las hojas de una sola vez</strong>. Puedes decidir qué hojas cargar como{' '}
                <em>Inventario + precios por supermercado</em>, cuáles como{' '}
                <em>Costos / recetas (1/4 lb+)</em> o cuáles omitir.
              </p>
            </div>
          </div>

          {multiError && (
            <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {multiError}
            </div>
          )}

          {multiResult && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-2.5 text-sm text-emerald-950">
                  <CheckCircle2 className="w-5 h-5 text-[#0F5132] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-medium">Libro Excel importado correctamente</p>
                    <p className="text-xs text-emerald-800 mt-0.5 font-mono tabular-nums">
                      {multiResult.itemsCreated} nuevos · {multiResult.itemsUpdated} actualizados ·{' '}
                      {multiResult.pricesSaved} precios guardados ·{' '}
                      {multiResult.supermarketsAdded} supermercados agregados ·{' '}
                      {multiResult.recipesUpdated} recetas actualizadas
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onGoToInventory}
                    className="px-3.5 py-2 text-xs font-medium text-[#0F5132] bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Ver inventario
                  </button>
                  <button
                    type="button"
                    onClick={onGoToRestock}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
                  >
                    Ver precios / supermercados
                  </button>
                </div>
              </div>
            </div>
          )}

          {multiSheets.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setMultiDragActive(true);
              }}
              onDragLeave={() => setMultiDragActive(false)}
              onDrop={(e: DragEvent<HTMLDivElement>) => {
                e.preventDefault();
                setMultiDragActive(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void loadMultiFile(file);
              }}
              onClick={() => multiInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') multiInputRef.current?.click();
              }}
              className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                multiDragActive
                  ? 'border-[#0F5132] bg-emerald-50/50'
                  : 'border-slate-300 hover:border-slate-400 bg-slate-50/60'
              }`}
            >
              <input
                ref={multiInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  const file = e.target.files?.[0];
                  if (file) void loadMultiFile(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <Upload className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-800">
                Arrastra tu archivo Excel completo aquí (ej. «mesa de postres.xlsx»)
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Detecta automáticamente todas las hojas, encabezados, productos, precios en RD$ y supermercados
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Loaded File Bar */}
              <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet className="w-5 h-5 text-[#0F5132] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{multiFileName}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {multiSheets.length} hojas detectadas · {activeSheetsCount} seleccionadas para importar
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMultiFileName('');
                    setMultiSheets([]);
                    setMultiSelections([]);
                    setMultiResult(null);
                    setMultiError('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-700"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  Cambiar archivo
                </button>
              </div>

              {/* Global fallback supermarket */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Supermercado / proveedor por defecto (para hojas sin columna de supermercado)
                  </label>
                  <input
                    type="text"
                    list="excel-supermarkets-list"
                    value={globalSupermarket}
                    onChange={(e) => setGlobalSupermarket(e.target.value)}
                    placeholder="Ej. Nacional, Jumbo, La Sirena, Suplidor local..."
                    className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white outline-none focus:border-[#0F5132]"
                  />
                  <datalist id="excel-supermarkets-list">
                    {supermarkets.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>
                <p className="text-xs text-slate-500">
                  Si una hoja incluye columna de <strong>Supermercado / Proveedor</strong>, cada fila respetará su propio establecimiento; si no, usará este nombre.
                </p>
              </div>

              {/* Per-sheet cards */}
              <div className="space-y-3">
                {multiSheets.map((sheet) => {
                  const sel = multiSelections.find((s) => s.sheetName === sheet.sheetName);
                  if (!sel) return null;
                  const isExpanded = expandedSheets.has(sheet.sheetName);
                  const role = sel.role;
                  return (
                    <div
                      key={sheet.sheetName}
                      className={`border rounded-xl overflow-hidden transition-colors ${
                        role === 'ignorar' ? 'border-slate-200 bg-slate-50/70' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {sheet.sheetName}
                            </span>
                            <span className="text-xs font-mono text-slate-500 tabular-nums">
                              {sheet.rows.length} filas · {sheet.headers.length} cols
                            </span>
                          </div>
                          {sheet.headers.length > 0 && (
                            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-xl">
                              Columnas: {sheet.headers.slice(0, 6).join(', ')}
                              {sheet.headers.length > 6 ? ` +${sheet.headers.length - 6} más` : ''}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={sel.role}
                            onChange={(e) =>
                              updateSelection(sheet.sheetName, {
                                role: e.target.value as MultiSheetRole,
                              })
                            }
                            aria-label={`Modo de importación para ${sheet.sheetName}`}
                            className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 outline-none focus:border-[#0F5132]"
                          >
                            <option value="inventario_precios">Inventario + precios</option>
                            <option value="costos_recetas">Costos / recetas (1/4 lb+)</option>
                            <option value="ignorar">Omitir esta hoja</option>
                          </select>

                          {sheet.headers.length > 0 && sel.role !== 'ignorar' && (
                            <button
                              type="button"
                              onClick={() => toggleExpandSheet(sheet.sheetName)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200"
                            >
                              {isExpanded ? (
                                <>
                                  Ocultar
                                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                </>
                              ) : (
                                <>
                                  Ajustar columnas
                                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {isExpanded && sel.role !== 'ignorar' && (
                        <div className="px-4 py-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600">
                                {sel.role === 'costos_recetas' ? 'Receta / Postre *' : 'Producto / Artículo *'}
                              </label>
                              <select
                                value={sel.mapping.name}
                                onChange={(e) => updateSelectionMap(sheet.sheetName, 'name', e.target.value)}
                                className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                              >
                                <option value="">— Seleccionar —</option>
                                {sheet.headers.map((h) => (
                                  <option key={h} value={h}>
                                    {h}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {sel.role === 'inventario_precios' ? (
                              <>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600">Precio unitario</label>
                                  <select
                                    value={sel.mapping.price}
                                    onChange={(e) => updateSelectionMap(sheet.sheetName, 'price', e.target.value)}
                                    className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                  >
                                    <option value="">— Ninguno —</option>
                                    {sheet.headers.map((h) => (
                                      <option key={h} value={h}>
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600">Cantidad / Stock</label>
                                  <select
                                    value={sel.mapping.quantity}
                                    onChange={(e) => updateSelectionMap(sheet.sheetName, 'quantity', e.target.value)}
                                    className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                  >
                                    <option value="">— Ninguno (0) —</option>
                                    {sheet.headers.map((h) => (
                                      <option key={h} value={h}>
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600">Unidad</label>
                                  <select
                                    value={sel.mapping.unit}
                                    onChange={(e) => updateSelectionMap(sheet.sheetName, 'unit', e.target.value)}
                                    className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                  >
                                    <option value="">— Ninguno (unidad) —</option>
                                    {sheet.headers.map((h) => (
                                      <option key={h} value={h}>
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600">Columna Supermercado</label>
                                  <select
                                    value={sel.mapping.supermarket}
                                    onChange={(e) => updateSelectionMap(sheet.sheetName, 'supermarket', e.target.value)}
                                    className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                  >
                                    <option value="">— Usar por defecto —</option>
                                    {sheet.headers.map((h) => (
                                      <option key={h} value={h}>
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600">Categoría por defecto</label>
                                  <select
                                    value={sel.defaultCategory}
                                    onChange={(e) => updateSelection(sheet.sheetName, { defaultCategory: e.target.value })}
                                    className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                  >
                                    <option value={sheet.sheetName}>{sheet.sheetName} (nombre hoja)</option>
                                    {INVENTORY_CATEGORIES.map((c) => (
                                      <option key={c} value={c}>
                                        {c}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600">Supermercado de esta hoja</label>
                                  <input
                                    type="text"
                                    value={sel.defaultSupermarket}
                                    onChange={(e) => updateSelection(sheet.sheetName, { defaultSupermarket: e.target.value })}
                                    placeholder={globalSupermarket || 'Usar general'}
                                    className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                  />
                                </div>
                              </>
                            ) : (
                              <>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600">Peso (lb)</label>
                                  <select
                                    value={sel.mapping.pounds}
                                    onChange={(e) => updateSelectionMap(sheet.sheetName, 'pounds', e.target.value)}
                                    className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                  >
                                    <option value="">— 1 lb por defecto —</option>
                                    {sheet.headers.map((h) => (
                                      <option key={h} value={h}>
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600">Costo producción</label>
                                  <select
                                    value={sel.mapping.cost}
                                    onChange={(e) => updateSelectionMap(sheet.sheetName, 'cost', e.target.value)}
                                    className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                  >
                                    <option value="">— Ninguno —</option>
                                    {sheet.headers.map((h) => (
                                      <option key={h} value={h}>
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600">Precio venta</label>
                                  <select
                                    value={sel.mapping.salePrice}
                                    onChange={(e) => updateSelectionMap(sheet.sheetName, 'salePrice', e.target.value)}
                                    className="mt-1 w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                  >
                                    <option value="">— Ninguno —</option>
                                    {sheet.headers.map((h) => (
                                      <option key={h} value={h}>
                                        {h}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </>
                            )}
                          </div>

                          {sheet.rows.length > 0 && (
                            <div className="overflow-x-auto border border-slate-200 rounded-md bg-white">
                              <table className="w-full text-[11px]">
                                <thead>
                                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-500">
                                    {sheet.headers.slice(0, 6).map((h) => (
                                      <th key={h} className="py-1.5 px-2.5 font-medium whitespace-nowrap">
                                        {h}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {sheet.rows.slice(0, 3).map((r, rIdx) => (
                                    <tr key={rIdx}>
                                      {sheet.headers.slice(0, 6).map((h) => (
                                        <td key={h} className="py-1.5 px-2.5 text-slate-700 whitespace-nowrap max-w-[160px] truncate">
                                          {String(r[h] ?? '')}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Totals + Commit */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200">
                <div className="text-xs text-slate-600 space-y-0.5">
                  <p>
                    <strong className="text-slate-900 font-mono tabular-nums">{multiPreview.inventoryRows.length}</strong> productos de inventario ·{' '}
                    <strong className="text-slate-900 font-mono tabular-nums">{multiPreview.priceRows.length}</strong> precios ·{' '}
                    <strong className="text-slate-900 font-mono tabular-nums">{multiPreview.costRows.length}</strong> tarifas de receta ·{' '}
                    <strong className="text-slate-900 font-mono tabular-nums">{multiPreview.supermarkets.length}</strong> supermercados
                  </p>
                  {multiPreview.inventoryRows.length > 200 && (
                    <p className="text-amber-700">
                      Se importarán hasta 200 productos y 200 precios en este lote.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleMultiCommit}
                  disabled={
                    multiImporting ||
                    (multiPreview.inventoryRows.length === 0 &&
                      multiPreview.priceRows.length === 0 &&
                      multiPreview.costRows.length === 0)
                  }
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {multiImporting ? 'Importando libro...' : `Importar ${activeSheetsCount} hojas seleccionadas`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* COST OF PRODUCTION IMPORTER */}
      {activeTab === 'costos' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Importar archivo «Costo de producción» (.xlsx / .csv)
              </h2>
              <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                Carga tu tabla de costos y precios establecidos por peso (ej. <span className="font-mono text-xs">1/4 lb</span>, <span className="font-mono text-xs">1/2 lb</span>, <span className="font-mono text-xs">1 lb</span>, <span className="font-mono text-xs">2 lb</span>). Se vinculan automáticamente a tus recetas para facturar al hornear.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadCostProductionTemplate}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F5132] border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Descargar plantilla Costo de producción
            </button>
          </div>

          {costError && (
            <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {costError}
            </div>
          )}

          {costResult && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-2.5 text-sm text-emerald-950">
                  <CheckCircle2 className="w-5 h-5 text-[#0F5132] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-medium">Precios aplicados correctamente</p>
                    <p className="text-xs text-emerald-800 mt-0.5 font-mono tabular-nums">
                      {costResult.recipesUpdated} recetas actualizadas · {costResult.tiersApplied} tarifas guardadas
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onGoToRecipes}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
                >
                  Ver recetas y precios
                </button>
              </div>
              {costResult.unmatched.length > 0 && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                  <strong>No se encontró coincidencia para:</strong> {costResult.unmatched.join(', ')}. Verifica que el nombre coincida con tus recetas.
                </p>
              )}
            </div>
          )}

          {!costParsed ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setCostDragActive(true);
              }}
              onDragLeave={() => setCostDragActive(false)}
              onDrop={(e: DragEvent<HTMLDivElement>) => {
                e.preventDefault();
                setCostDragActive(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void loadCostFile(file);
              }}
              onClick={() => costInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') costInputRef.current?.click();
              }}
              className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                costDragActive
                  ? 'border-[#0F5132] bg-emerald-50/50'
                  : 'border-slate-300 hover:border-slate-400 bg-slate-50/60'
              }`}
            >
              <input
                ref={costInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  const file = e.target.files?.[0];
                  if (file) void loadCostFile(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <Upload className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-800">
                Arrastra tu archivo «costo de produccion» aquí o haz clic para subirlo
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Acepta fracciones como 1/4 lb, 1/2 lb, 3/4 lb, 1 lb, 1 1/2 lb, 2 lb (.xlsx, .xls, .csv)
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet className="w-5 h-5 text-[#0F5132] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{costParsed.fileName}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {costParsed.rows.length} filas · {costParsed.headers.length} columnas
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {costParsed.sheetNames.length > 1 && (
                    <select
                      value={costParsed.activeSheet}
                      onChange={(e) => {
                        if (!costBuffer) return;
                        const sheet = parseWorkbookFile(costBuffer, costParsed.fileName, e.target.value);
                        setCostParsed(sheet);
                        setCostMapping(detectCostColumnMapping(sheet.headers));
                        setCostResult(null);
                      }}
                      aria-label="Seleccionar hoja del archivo de costos"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      {costParsed.sheetNames.map((n) => (
                        <option key={n} value={n}>
                          Hoja: {n}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCostParsed(null);
                      setCostBuffer(null);
                      setCostResult(null);
                      setCostError('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-700"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                    Cambiar archivo
                  </button>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">Asignación de columnas</h3>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {COST_FIELDS.map((field) => (
                    <div key={field.key}>
                      <label className="block text-xs font-medium text-slate-600">
                        {field.label}
                        {field.required ? ' *' : ''}
                      </label>
                      <select
                        value={costMapping[field.key]}
                        onChange={(e) =>
                          setCostMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white outline-none focus:border-[#0F5132]"
                      >
                        <option value="">— No usar —</option>
                        {costParsed.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200">
                <p className="text-xs text-slate-500">
                  Se detectaron <strong className="text-slate-800">{costPreviewRows.length}</strong> tarifas válidas para vincular a tus {recipes.length} recetas.
                </p>
                <button
                  type="button"
                  onClick={handleCostCommit}
                  disabled={costImporting || costPreviewRows.length === 0}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {costImporting
                    ? 'Aplicando precios...'
                    : `Aplicar ${costPreviewRows.length} tarifas a recetas`}
                </button>
              </div>

              {costPreviewRows.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    Vista previa (primeras {Math.min(costPreviewRows.length, 10)} de {costPreviewRows.length} filas)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-slate-500">
                          <th className="py-2.5 px-4">Receta en archivo</th>
                          <th className="py-2.5 px-3">Peso</th>
                          <th className="py-2.5 px-3 text-right">Costo</th>
                          <th className="py-2.5 px-4 text-right">Precio venta</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {costPreviewRows.slice(0, 10).map((row, idx) => (
                          <tr key={`${row.recipeName}-${row.pounds}-${idx}`}>
                            <td className="py-2 px-4 font-medium text-slate-900">{row.recipeName}</td>
                            <td className="py-2 px-3 font-mono text-slate-700">{formatPounds(row.pounds)}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                              {row.cost > 0 ? formatMoney(row.cost, currency) : '—'}
                            </td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-[#0F5132]">
                              {row.price > 0 ? formatMoney(row.price, currency) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* INVENTORY IMPORTER */}
      {activeTab === 'inventario' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Importar inventario desde Excel o CSV
              </h2>
              <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                Sube tu archivo <span className="font-mono text-xs">.xlsx</span>,{' '}
                <span className="font-mono text-xs">.xls</span> o{' '}
                <span className="font-mono text-xs">.csv</span>. Las columnas de precio, costo o valor se ignoran automáticamente para trabajar únicamente con existencias.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadInventoryTemplate}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F5132] border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Descargar plantilla Excel
            </button>
          </div>

          {invError && (
            <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {invError}
            </div>
          )}

          {invResult && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-2.5 text-sm text-emerald-950">
                <CheckCircle2 className="w-5 h-5 text-[#0F5132] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium">Importación completada</p>
                  <p className="text-xs text-emerald-800 mt-0.5 font-mono tabular-nums">
                    {invResult.created} artículos nuevos · {invResult.updated} actualizados por SKU
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onGoToInventory}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
              >
                Ver inventario
              </button>
            </div>
          )}

          {!invParsed ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setInvDragActive(true);
              }}
              onDragLeave={() => setInvDragActive(false)}
              onDrop={(e: DragEvent<HTMLDivElement>) => {
                e.preventDefault();
                setInvDragActive(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void loadInvFile(file);
              }}
              onClick={() => invInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') invInputRef.current?.click();
              }}
              className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                invDragActive
                  ? 'border-[#0F5132] bg-emerald-50/50'
                  : 'border-slate-300 hover:border-slate-400 bg-slate-50/60'
              }`}
            >
              <input
                ref={invInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  const file = e.target.files?.[0];
                  if (file) void loadInvFile(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <Upload className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-800">
                Arrastra tu archivo de inventario aquí o haz clic para seleccionarlo
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Compatible con .xlsx, .xls y .csv · Hasta 200 artículos por importación
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet className="w-5 h-5 text-[#0F5132] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{invParsed.fileName}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {invParsed.rows.length} filas detectadas · {invParsed.headers.length} columnas
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {invParsed.sheetNames.length > 1 && (
                    <select
                      value={invParsed.activeSheet}
                      onChange={(e) => {
                        if (!invBuffer) return;
                        const sheet = parseWorkbookFile(invBuffer, invParsed.fileName, e.target.value);
                        setInvParsed(sheet);
                        setInvMapping(detectColumnMapping(sheet.headers));
                        setInvResult(null);
                      }}
                      aria-label="Seleccionar hoja del archivo"
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      {invParsed.sheetNames.map((name) => (
                        <option key={name} value={name}>
                          Hoja: {name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setInvParsed(null);
                      setInvBuffer(null);
                      setInvResult(null);
                      setInvError('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-700"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                    Cambiar archivo
                  </button>
                </div>
              </div>

              {invParsed.ignoredPriceColumns.length > 0 && (
                <div className="px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                  <strong>Columnas de precio ignoradas automáticamente:</strong>{' '}
                  {invParsed.ignoredPriceColumns.join(', ')}. Solo se importarán las columnas de inventario.
                </div>
              )}

              <div>
                <h3 className="text-sm font-semibold text-slate-900">Asignación de columnas</h3>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {INVENTORY_FIELDS.map((field) => (
                    <div key={field.key}>
                      <label className="block text-xs font-medium text-slate-600">
                        {field.label}
                        {field.required ? ' *' : ''}
                      </label>
                      <select
                        value={invMapping[field.key]}
                        onChange={(e) =>
                          setInvMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white outline-none focus:border-[#0F5132]"
                      >
                        <option value="">— No importar —</option>
                        {invParsed.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                  <span className="font-medium">Si un código SKU ya existe:</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'sumar'}
                      onChange={() => setImportMode('sumar')}
                      className="text-[#0F5132]"
                    />
                    Sumar al stock actual
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'reemplazar'}
                      onChange={() => setImportMode('reemplazar')}
                      className="text-[#0F5132]"
                    />
                    Reemplazar cantidad
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleInvCommit}
                  disabled={invImporting || invPreviewRows.length === 0}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  {invImporting
                    ? 'Importando...'
                    : `Importar ${Math.min(invPreviewRows.length, 200)} artículos`}
                </button>
              </div>

              {invPreviewRows.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    Vista previa (primeras {Math.min(invPreviewRows.length, 8)} de {invPreviewRows.length} filas válidas)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-slate-500">
                          <th className="py-2.5 px-4">SKU</th>
                          <th className="py-2.5 px-3">Artículo</th>
                          <th className="py-2.5 px-3">Categoría</th>
                          <th className="py-2.5 px-3">Unidad</th>
                          <th className="py-2.5 px-4 text-right">Cantidad</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {invPreviewRows.slice(0, 8).map((row, idx) => (
                          <tr key={`${row.sku}-${idx}`}>
                            <td className="py-2 px-4 font-mono text-slate-500">{row.sku}</td>
                            <td className="py-2 px-3 font-medium text-slate-900">{row.name}</td>
                            <td className="py-2 px-3 text-slate-600">{row.category}</td>
                            <td className="py-2 px-3 text-slate-500">{row.unit}</td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                              {formatQty(row.quantity)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Export Center */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">Exportar respaldos en Excel</h2>
        <p className="mt-1 text-sm text-slate-600">
          Descarga tus datos en cualquier momento para compartir, archivar o abrir en Microsoft Excel o Google Sheets.
        </p>
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => exportInventoryToExcel(existingItems)}
            disabled={existingItems.length === 0}
            className="flex flex-col items-start p-4 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors text-left"
          >
            <span className="text-sm font-semibold text-slate-900">Inventario (.xlsx)</span>
            <span className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              {existingItems.length} artículos
            </span>
          </button>

          <button
            type="button"
            onClick={() => exportProductionsToExcel(productions)}
            disabled={productions.length === 0}
            className="flex flex-col items-start p-4 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors text-left"
          >
            <span className="text-sm font-semibold text-slate-900">Producción (.xlsx)</span>
            <span className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              {productions.length} tandas
            </span>
          </button>

          <button
            type="button"
            onClick={() => exportMovementsToExcel(movements)}
            disabled={movements.length === 0}
            className="flex flex-col items-start p-4 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors text-left"
          >
            <span className="text-sm font-semibold text-slate-900">Movimientos Kardex</span>
            <span className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              {movements.length} registros
            </span>
          </button>

          <button
            type="button"
            onClick={() => exportTransactionsToExcel(transactions)}
            disabled={transactions.length === 0}
            className="flex flex-col items-start p-4 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors text-left"
          >
            <span className="text-sm font-semibold text-slate-900">Contabilidad (.xlsx)</span>
            <span className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              {transactions.length} asientos
            </span>
          </button>

          <button
            type="button"
            onClick={() => exportFullReportToExcel(existingItems, movements, transactions)}
            className="flex flex-col items-start p-4 bg-[#0F5132] hover:bg-[#0B3D26] text-white rounded-lg transition-colors text-left"
          >
            <span className="text-sm font-semibold">Reporte completo</span>
            <span className="text-xs text-emerald-100 mt-1">
              3 hojas en un solo Excel
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
