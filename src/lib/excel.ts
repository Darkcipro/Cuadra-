import * as XLSX from 'xlsx';
import {
  FIELD_LIMITS,
  MOVEMENT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  type InventoryItem,
  type StockMovement,
  type Transaction,
} from '../types';
import { cleanText, generateSku, parseLocalizedNumber, roundQty } from './validation';

export const MAX_EXCEL_BYTES = 5 * 1024 * 1024;
export const MAX_EXCEL_ROWS = 1000;
export const MAX_EXCEL_COLS = 60;
const MAX_EXCEL_SHEETS = 25;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function assertSafeBuffer(buffer: ArrayBuffer): void {
  if (buffer.byteLength > MAX_EXCEL_BYTES) {
    throw new Error('El archivo supera el límite permitido de 5 MB.');
  }
}

function safeExcelCell(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
}

function sanitizeExportRows<T extends Record<string, unknown>>(rows: T[]): Record<string, unknown>[] {
  return rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      if (UNSAFE_KEYS.has(k)) continue;
      out[k] = safeExcelCell(v);
    }
    return out;
  });
}

function stripUnsafeRow(row: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  let cols = 0;
  for (const key of Object.keys(row)) {
    if (UNSAFE_KEYS.has(key)) continue;
    if (cols >= MAX_EXCEL_COLS) break;
    clean[key] = row[key];
    cols++;
  }
  return clean;
}

export interface ParsedSheet {
  fileName: string;
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  rows: Record<string, unknown>[];
  ignoredPriceColumns: string[];
}

export interface InventoryColumnMap {
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: string;
  minStock: string;
  location: string;
  notes: string;
}

export interface MappedInventoryRow {
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  minStock: number;
  location: string;
  notes: string;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const PRICE_KEYWORDS = [
  'precio',
  'costo',
  'coste',
  'valor',
  'pvp',
  'tarifa',
  'importe',
  'monto',
  'price',
  'cost',
  'total usd',
  'subtotal',
  'iva',
  'descuento',
  'ganancia',
  'margen',
  'venta unit',
  'compra unit',
];

function isPriceHeader(header: string): boolean {
  const norm = normalizeHeader(header);
  return PRICE_KEYWORDS.some((kw) => norm === kw || norm.startsWith(`${kw} `) || norm.includes(` ${kw}`));
}

export function detectColumnMapping(headers: string[]): InventoryColumnMap {
  const map: InventoryColumnMap = {
    sku: '',
    name: '',
    category: '',
    unit: '',
    quantity: '',
    minStock: '',
    location: '',
    notes: '',
  };

  const candidates = headers.filter((h) => !isPriceHeader(h));

  const pick = (patterns: string[]): string => {
    for (const p of patterns) {
      const exact = candidates.find((h) => normalizeHeader(h) === p);
      if (exact && !Object.values(map).includes(exact)) return exact;
    }
    for (const p of patterns) {
      const partial = candidates.find((h) => normalizeHeader(h).includes(p));
      if (partial && !Object.values(map).includes(partial)) return partial;
    }
    return '';
  };

  map.name = pick(['producto', 'nombre', 'articulo', 'item', 'descripcion', 'material', 'product', 'name', 'concepto']);
  map.sku = pick(['sku', 'codigo', 'cod', 'referencia', 'ref', 'clave', 'code', 'id']);
  map.quantity = pick(['cantidad', 'stock actual', 'stock', 'existencia', 'existencias', 'unidades', 'disponible', 'qty', 'quantity', 'saldo']);
  map.minStock = pick(['stock minimo', 'minimo', 'min stock', 'min', 'alerta', 'reorden', 'punto pedido']);
  map.category = pick(['categoria', 'familia', 'grupo', 'tipo', 'linea', 'rubro', 'category']);
  map.unit = pick(['unidad', 'und', 'medida', 'presentacion', 'empaque', 'unit', 'uom']);
  map.location = pick(['ubicacion', 'bodega', 'estante', 'almacen', 'pasillo', 'zona', 'location']);
  map.notes = pick(['notas', 'nota', 'observacion', 'observaciones', 'comentario', 'comentarios', 'detalle', 'notes']);

  return map;
}

export function parseWorkbookFile(
  buffer: ArrayBuffer,
  fileName: string,
  targetSheet?: string
): ParsedSheet {
  assertSafeBuffer(buffer);
  const workbook = XLSX.read(buffer, { type: 'array', cellFormula: false, cellHTML: false });
  const sheetNames = workbook.SheetNames.slice(0, MAX_EXCEL_SHEETS);
  const activeSheet =
    targetSheet && sheetNames.includes(targetSheet) ? targetSheet : sheetNames[0] || '';
  const sheet = workbook.Sheets[activeSheet];
  if (!sheet) {
    return {
      fileName,
      sheetNames,
      activeSheet,
      headers: [],
      rows: [],
      ignoredPriceColumns: [],
    };
  }

  const rawRows = XLSX.utils
    .sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: false,
    })
    .slice(0, MAX_EXCEL_ROWS)
    .map(stripUnsafeRow);

  const headerSet = new Set<string>();
  rawRows.slice(0, 20).forEach((r) => {
    Object.keys(r).forEach((k) => {
      if (k && !k.startsWith('__EMPTY')) headerSet.add(k);
    });
  });

  // Fallback if sheet_to_json saw empty headers on top rows
  if (headerSet.size === 0 && rawRows.length > 0) {
    Object.keys(rawRows[0]).forEach((k) => headerSet.add(k));
  }

  const headers = Array.from(headerSet);
  const ignoredPriceColumns = headers.filter(isPriceHeader);

  return {
    fileName,
    sheetNames,
    activeSheet,
    headers,
    rows: rawRows,
    ignoredPriceColumns,
  };
}

export function mapRowsToInventory(
  rows: Record<string, unknown>[],
  mapping: InventoryColumnMap,
  defaultMinStock: number
): MappedInventoryRow[] {
  const results: MappedInventoryRow[] = [];

  rows.forEach((row, idx) => {
    const rawName = mapping.name ? row[mapping.name] : '';
    const name = cleanText(String(rawName ?? ''), FIELD_LIMITS.name);
    if (!name) return;

    const rawSku = mapping.sku ? String(row[mapping.sku] ?? '') : '';
    const sku = cleanText(rawSku, FIELD_LIMITS.sku) || generateSku(name, idx + 1);

    const rawCat = mapping.category ? String(row[mapping.category] ?? '') : '';
    const category = cleanText(rawCat, FIELD_LIMITS.category) || 'Mercancía general';

    const rawUnit = mapping.unit ? String(row[mapping.unit] ?? '') : '';
    const unit = cleanText(rawUnit, FIELD_LIMITS.unit) || 'unidad';

    const parsedQty = mapping.quantity ? parseLocalizedNumber(row[mapping.quantity]) : 0;
    const quantity = Number.isNaN(parsedQty) ? 0 : roundQty(parsedQty);

    const parsedMin = mapping.minStock ? parseLocalizedNumber(row[mapping.minStock]) : defaultMinStock;
    const minStock = Number.isNaN(parsedMin) ? roundQty(defaultMinStock) : roundQty(parsedMin);

    const location = mapping.location ? cleanText(String(row[mapping.location] ?? ''), FIELD_LIMITS.location) : '';
    const notes = mapping.notes ? cleanText(String(row[mapping.notes] ?? ''), FIELD_LIMITS.notes) : '';

    results.push({ sku, name, category, unit, quantity, minStock, location, notes });
  });

  return results;
}

export function downloadInventoryTemplate(): void {
  const sampleRows = [
    {
      SKU: 'HAR-002',
      Producto: 'Harina pastelera / repostería',
      Categoria: 'Harinas y secos',
      Unidad: 'g',
      Cantidad: 2270,
      'Stock mínimo': 908,
      Ubicacion: 'Despensa seca',
      Notas: 'Ref: 1 lb = 454 g (sin precios)',
    },
    {
      SKU: 'HUE-001',
      Producto: 'Huevos frescos',
      Categoria: 'Grasas y huevos',
      Unidad: 'unidad',
      Cantidad: 30,
      'Stock mínimo': 12,
      Ubicacion: 'Nevera',
      Notas: '1 cartón = 30 huevos',
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Inventario');
  XLSX.writeFile(wb, 'plantilla_reposteria_cuadra.xlsx');
}

export function exportInventoryToExcel(items: InventoryItem[]): void {
  const rows = items.map((item) => ({
    SKU: item.sku,
    Ingrediente: item.name,
    Categoría: item.category,
    Unidad: item.unit,
    Cantidad: item.quantity,
    'Stock mínimo': item.minStock,
    Estado: item.quantity <= 0 ? 'Agotado' : item.minStock > 0 && item.quantity <= item.minStock ? 'Stock bajo' : 'Disponible',
    Ubicación: item.location || '',
    Notas: item.notes || '',
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sanitizeExportRows(rows));
  XLSX.utils.book_append_sheet(wb, ws, 'Inventario');
  XLSX.writeFile(wb, `inventario_reposteria_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportMovementsToExcel(movements: StockMovement[]): void {
  const rows = movements.map((m) => ({
    Fecha: m.movementDate,
    SKU: m.itemSku,
    Ingrediente: m.itemName,
    Tipo: MOVEMENT_TYPE_LABELS[m.type],
    Variación: m.quantityDelta,
    'Stock anterior': m.previousQuantity,
    'Stock nuevo': m.newQuantity,
    Motivo: m.reason,
    'Pedido / Origen': m.assignedTo || '',
    Notas: m.notes || '',
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sanitizeExportRows(rows));
  XLSX.utils.book_append_sheet(wb, ws, 'Kardex');
  XLSX.writeFile(wb, `movimientos_kardex_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportProductionsToExcel(productions: {
  productionDate: string;
  recipeName: string;
  flavor: string;
  pounds: number;
  ingredientCount: number;
  costPerLb: number;
  totalCost: number;
  profit?: number;
  salePrice?: number;
  paymentStatus?: string;
  invoiceNumber?: string;
  customerOrOrder?: string;
  notes?: string;
}[]): void {
  const rows = productions.map((p) => ({
    Fecha: p.productionDate,
    Factura: p.invoiceNumber || '',
    Receta: p.recipeName,
    Sabor: p.flavor,
    Libras: p.pounds,
    'Ingredientes descontados': p.ingredientCount,
    'Costo por lb': p.costPerLb,
    'Costo producción': p.totalCost,
    Ganancia: p.profit || 0,
    'Precio venta': p.salePrice || 0,
    Estado: p.paymentStatus === 'pagado' ? 'Pagado' : p.paymentStatus === 'pendiente' ? 'Pendiente' : 'Solo producción',
    'Cliente / Pedido': p.customerOrOrder || '',
    Notas: p.notes || '',
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sanitizeExportRows(rows));
  XLSX.utils.book_append_sheet(wb, ws, 'Producción');
  XLSX.writeFile(wb, `produccion_libras_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export interface CostTierImportRow {
  recipeName: string;
  pounds: number;
  cost: number;
  price: number;
}

export function parsePoundFraction(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const s = String(raw ?? '')
    .toLowerCase()
    .replace(/libras?|lbs?/g, '')
    .replace(/,/g, '.')
    .trim();
  if (!s) return NaN;
  if (s.includes('1/4') || s.includes('cuarto')) return 0.25;
  if (s.includes('3/4')) return 0.75;
  if (s.includes('1 1/2') || s.includes('1.5')) return 1.5;
  if (s.includes('1/2') || s.includes('media') || s.includes('medio')) return 0.5;
  const m = s.match(/(\d+(\.\d+)?)/);
  if (m) return Number(m[1]);
  return NaN;
}

export interface CostColumnMap {
  recipe: string;
  pounds: string;
  cost: string;
  price: string;
}

export function detectCostColumnMapping(headers: string[]): CostColumnMap {
  const find = (patterns: string[], exclude: string[] = []): string => {
    for (const p of patterns) {
      const hit = headers.find((h) => {
        const norm = normalizeHeader(h);
        if (exclude.includes(h)) return false;
        return norm === p || norm.includes(p);
      });
      if (hit) return hit;
    }
    return '';
  };

  const recipe = find(['receta', 'bizcocho', 'producto', 'sabor', 'nombre', 'item', 'descripcion']);
  const pounds = find(['libra', 'lb', 'peso', 'tamano', 'porcion', 'medida', 'presentacion'], [recipe]);
  const cost = find(['costo', 'coste', 'gasto', 'produccion', 'material'], [recipe, pounds]);
  const price = find(['precio', 'venta', 'pvp', 'valor', 'factura', 'tarifa', 'price'], [recipe, pounds, cost]);
  return { recipe, pounds, cost, price };
}

export function mapRowsToCostTiers(
  rows: Record<string, unknown>[],
  mapping: CostColumnMap
): CostTierImportRow[] {
  const out: CostTierImportRow[] = [];
  for (const row of rows) {
    const recipeName = mapping.recipe ? cleanText(String(row[mapping.recipe] ?? ''), FIELD_LIMITS.name) : '';
    if (!recipeName) continue;
    const rawLb = mapping.pounds ? parsePoundFraction(row[mapping.pounds]) : 1;
    const pounds = Number.isNaN(rawLb) || rawLb <= 0 ? 1 : Math.round(rawLb * 100) / 100;
    const rawCost = mapping.cost ? parseLocalizedNumber(row[mapping.cost]) : 0;
    const cost = Number.isNaN(rawCost) || rawCost < 0 ? 0 : Math.round(rawCost * 100) / 100;
    const rawPrice = mapping.price ? parseLocalizedNumber(row[mapping.price]) : 0;
    const price = Number.isNaN(rawPrice) || rawPrice < 0 ? 0 : Math.round(rawPrice * 100) / 100;
    if (cost === 0 && price === 0) continue;
    out.push({ recipeName, pounds, cost, price });
  }
  return out;
}

export function downloadCostProductionTemplate(): void {
  const sampleRows = [
    { Receta: 'Bizcocho Tradicional de Vainilla', Libras: '1/4 lb', 'Costo de producción': 0, 'Precio de venta': 0 },
    { Receta: 'Bizcocho Tradicional de Vainilla', Libras: '1/2 lb', 'Costo de producción': 0, 'Precio de venta': 0 },
    { Receta: 'Bizcocho Tradicional de Vainilla', Libras: '1 lb', 'Costo de producción': 0, 'Precio de venta': 0 },
    { Receta: 'Bizcocho Red Velvet', Libras: '1/4 lb', 'Costo de producción': 0, 'Precio de venta': 0 },
    { Receta: 'Bizcocho Red Velvet', Libras: '1/2 lb', 'Costo de producción': 0, 'Precio de venta': 0 },
    { Receta: 'Bizcocho Red Velvet', Libras: '1 lb', 'Costo de producción': 0, 'Precio de venta': 0 },
    { Receta: 'Bizcocho Red Velvet', Libras: '2 lb', 'Costo de producción': 0, 'Precio de venta': 0 },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Costo de producción');
  XLSX.writeFile(wb, 'plantilla_costo_produccion_cuadra.xlsx');
}

export function exportTransactionsToExcel(transactions: Transaction[]): void {
  const rows = transactions.map((t) => ({
    Fecha: t.date,
    Tipo: t.type === 'ingreso' ? 'Ingreso' : 'Gasto',
    Categoría: t.category,
    Descripción: t.description,
    Monto: t.type === 'ingreso' ? t.amount : -t.amount,
    'Medio de pago': PAYMENT_METHOD_LABELS[t.paymentMethod],
    Estado: t.status === 'pagado' ? 'Pagado' : 'Pendiente',
    Referencia: t.reference || '',
    Notas: t.notes || '',
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sanitizeExportRows(rows));
  XLSX.utils.book_append_sheet(wb, ws, 'Contabilidad');
  XLSX.writeFile(wb, `contabilidad_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportFullReportToExcel(
  items: InventoryItem[],
  movements: StockMovement[],
  transactions: Transaction[]
): void {
  const wb = XLSX.utils.book_new();

  const invWs = XLSX.utils.json_to_sheet(
    sanitizeExportRows(
      items.map((item) => ({
        SKU: item.sku,
        Producto: item.name,
        Categoría: item.category,
        Unidad: item.unit,
        Cantidad: item.quantity,
        'Stock mínimo': item.minStock,
        Ubicación: item.location || '',
        Notas: item.notes || '',
      }))
    )
  );
  XLSX.utils.book_append_sheet(wb, invWs, 'Inventario');

  const movWs = XLSX.utils.json_to_sheet(
    sanitizeExportRows(
      movements.map((m) => ({
        Fecha: m.movementDate,
        SKU: m.itemSku,
        Artículo: m.itemName,
        Tipo: MOVEMENT_TYPE_LABELS[m.type],
        Variación: m.quantityDelta,
        Anterior: m.previousQuantity,
        Nuevo: m.newQuantity,
        Motivo: m.reason,
        Asignado: m.assignedTo || '',
        Notas: m.notes || '',
      }))
    )
  );
  XLSX.utils.book_append_sheet(wb, movWs, 'Movimientos');

  const txWs = XLSX.utils.json_to_sheet(
    sanitizeExportRows(
      transactions.map((t) => ({
        Fecha: t.date,
        Tipo: t.type === 'ingreso' ? 'Ingreso' : 'Gasto',
        Categoría: t.category,
        Descripción: t.description,
        Monto: t.amount,
        'Medio de pago': PAYMENT_METHOD_LABELS[t.paymentMethod],
        Estado: t.status === 'pagado' ? 'Pagado' : 'Pendiente',
        Referencia: t.reference || '',
        Notas: t.notes || '',
      }))
    )
  );
  XLSX.utils.book_append_sheet(wb, txWs, 'Contabilidad');

  XLSX.writeFile(wb, `reporte_cuadra_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportQuotesToExcel(
  quotes: {
    quoteNumber: string;
    customerName: string;
    eventDate?: string;
    validUntil: string;
    recipeName: string;
    flavor: string;
    pounds: number;
    productionCost: number;
    extrasCost: number;
    deliveryCost: number;
    profit: number;
    totalPrice: number;
    status: string;
    notes?: string;
  }[]
): void {
  const rows = quotes.map((q) => ({
    Cotización: q.quoteNumber,
    Cliente: q.customerName,
    'Fecha evento': q.eventDate || '',
    'Válida hasta': q.validUntil,
    Producto: q.recipeName,
    Sabor: q.flavor,
    Libras: q.pounds,
    'Costo producción': q.productionCost,
    Extras: q.extrasCost,
    Envío: q.deliveryCost,
    Ganancia: q.profit,
    'Total cotizado': q.totalPrice,
    Estado: q.status,
    Notas: q.notes || '',
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sanitizeExportRows(rows));
  XLSX.utils.book_append_sheet(wb, ws, 'Cotizaciones');
  XLSX.writeFile(wb, `cotizaciones_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// ==========================================
// IMPORTADOR MULTI-HOJA (EJ. LIBRO DE 7 HOJAS)
// ==========================================

export type MultiSheetRole = 'inventario_precios' | 'costos_recetas' | 'ignorar';

export interface MultiSheetColumnMap {
  name: string;
  sku: string;
  category: string;
  unit: string;
  quantity: string;
  minStock: string;
  price: string;
  supermarket: string;
  pounds: string;
  cost: string;
  salePrice: string;
}

export interface ParsedMultiSheet {
  sheetName: string;
  headers: string[];
  rows: Record<string, unknown>[];
  suggestedRole: MultiSheetRole;
  mapping: MultiSheetColumnMap;
}

export interface MultiSheetSelection {
  sheetName: string;
  role: MultiSheetRole;
  mapping: MultiSheetColumnMap;
  defaultSupermarket: string;
  defaultCategory: string;
}

function findHeaderRowIndex(matrix: unknown[][]): number {
  let bestIdx = 0;
  let bestScore = -1;
  const scanLimit = Math.min(matrix.length, 15);
  for (let i = 0; i < scanLimit; i++) {
    const row = matrix[i] || [];
    const nonEmpty = row.filter((c) => String(c ?? '').trim().length > 0);
    if (nonEmpty.length < 2) continue;
    const textCells = nonEmpty.filter((c) => isNaN(Number(String(c).replace(/[RD$,\s]/gi, '')))).length;
    const score = textCells * 2 + nonEmpty.length;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function pickHeader(headers: string[], patterns: string[], exclude: string[] = []): string {
  for (const p of patterns) {
    const exact = headers.find((h) => !exclude.includes(h) && normalizeHeader(h) === p);
    if (exact) return exact;
  }
  for (const p of patterns) {
    const partial = headers.find((h) => !exclude.includes(h) && normalizeHeader(h).includes(p));
    if (partial) return partial;
  }
  return '';
}

function detectMultiSheetMapping(headers: string[]): MultiSheetColumnMap {
  const name = pickHeader(headers, [
    'producto',
    'ingrediente',
    'articulo',
    'receta',
    'bizcocho',
    'postre',
    'nombre',
    'item',
    'descripcion',
    'concepto',
    'material',
  ]);
  const sku = pickHeader(headers, ['sku', 'codigo', 'cod', 'referencia', 'ref', 'clave'], [name]);
  const category = pickHeader(headers, ['categoria', 'familia', 'grupo', 'tipo', 'linea', 'rubro', 'seccion'], [name, sku]);
  const unit = pickHeader(headers, ['unidad', 'und', 'presentacion', 'empaque', 'medida', 'unit', 'uom'], [name, sku, category]);
  const quantity = pickHeader(headers, ['cantidad', 'stock actual', 'stock', 'existencia', 'existencias', 'disponible', 'qty', 'cant'], [name, sku, category, unit]);
  const minStock = pickHeader(headers, ['stock minimo', 'minimo', 'min stock', 'reorden', 'alerta'], [name, sku, category, unit, quantity]);
  const supermarket = pickHeader(headers, ['supermercado', 'proveedor', 'tienda', 'suplidor', 'comercio', 'lugar', 'store', 'supplier'], [name, sku, category]);
  const pounds = pickHeader(headers, ['libra', 'lb', 'lbs', 'peso', 'tamano', 'porcion'], [name, sku, unit, supermarket]);
  const cost = pickHeader(headers, ['costo produccion', 'costo unitario', 'costo', 'coste', 'gasto', 'cost'], [name, sku, pounds, supermarket]);
  const salePrice = pickHeader(headers, ['precio venta', 'precio sugerido', 'pvp', 'precio final', 'venta', 'tarifa', 'total venta'], [name, sku, pounds, cost, supermarket]);
  const price =
    pickHeader(headers, ['precio unitario', 'precio compra', 'precio', 'valor', 'price', 'costo unitario', 'costo'], [name, sku, pounds, supermarket]) ||
    salePrice ||
    cost;

  return {
    name,
    sku,
    category,
    unit,
    quantity,
    minStock,
    price,
    supermarket,
    pounds,
    cost,
    salePrice,
  };
}

function detectSheetRole(sheetName: string, mapping: MultiSheetColumnMap): MultiSheetRole {
  const sNorm = normalizeHeader(sheetName);
  const looksLikeRecipeCost =
    Boolean(mapping.pounds) ||
    sNorm.includes('costo') ||
    sNorm.includes('receta') ||
    sNorm.includes('bizcocho') ||
    sNorm.includes('tarifa') ||
    sNorm.includes('cotiz');
  if (looksLikeRecipeCost && mapping.name && (mapping.cost || mapping.salePrice || mapping.price)) {
    return 'costos_recetas';
  }
  if (mapping.name && (mapping.price || mapping.quantity || mapping.unit || mapping.cost)) {
    return 'inventario_precios';
  }
  return 'ignorar';
}

export function inferConversionFactor(unitRaw: string): { label: string; factor: number } {
  const raw = cleanText(unitRaw, FIELD_LIMITS.purchaseUnitLabel) || 'unidad';
  const norm = normalizeHeader(raw);
  if (norm === 'lb' || norm === 'lbs' || norm.includes('libra')) return { label: 'lb', factor: 454 };
  if (norm === 'kg' || norm.includes('kilo')) return { label: 'kg', factor: 1000 };
  if (norm === 'l' || norm === 'lt' || norm === 'lts' || norm.includes('litro')) return { label: 'L', factor: 1000 };
  if (norm.includes('galon') || norm === 'gal') return { label: 'galón', factor: 3785 };
  if (norm.includes('oz') || norm.includes('onza')) return { label: 'oz', factor: 28.35 };
  if (norm.includes('carton')) return { label: 'cartón', factor: 30 };
  if (norm.includes('docena') || norm === 'doc') return { label: 'docena', factor: 12 };
  if (norm.includes('lata')) return { label: raw, factor: 1 };
  return { label: raw, factor: 1 };
}

export function parseAllWorkbookSheets(
  buffer: ArrayBuffer,
  _fileName: string
): ParsedMultiSheet[] {
  assertSafeBuffer(buffer);
  const workbook = XLSX.read(buffer, { type: 'array', cellFormula: false, cellHTML: false });
  const results: ParsedMultiSheet[] = [];

  for (const sheetName of workbook.SheetNames.slice(0, MAX_EXCEL_SHEETS)) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });
    const nonEmptyMatrix = matrix
      .filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''))
      .slice(0, MAX_EXCEL_ROWS + 20);
    if (nonEmptyMatrix.length < 2) {
      results.push({
        sheetName,
        headers: [],
        rows: [],
        suggestedRole: 'ignorar',
        mapping: detectMultiSheetMapping([]),
      });
      continue;
    }

    const headerRowIdx = findHeaderRowIndex(nonEmptyMatrix);
    const rawHeaders = (nonEmptyMatrix[headerRowIdx] || []).slice(0, MAX_EXCEL_COLS).map((cell, i) => {
      const cleaned = cleanText(String(cell ?? ''), 60);
      if (!cleaned || UNSAFE_KEYS.has(cleaned)) return `Columna ${i + 1}`;
      return cleaned;
    });

    // Deduplicate identical headers cleanly
    const seen = new Map<string, number>();
    const headers = rawHeaders.map((h) => {
      const count = seen.get(h) || 0;
      seen.set(h, count + 1);
      return count === 0 ? h : `${h} (${count + 1})`;
    });

    const dataRows: Record<string, unknown>[] = [];
    const maxRowEnd = Math.min(nonEmptyMatrix.length, headerRowIdx + 1 + MAX_EXCEL_ROWS);
    for (let i = headerRowIdx + 1; i < maxRowEnd; i++) {
      const arr = nonEmptyMatrix[i] || [];
      if (!arr.some((c) => String(c ?? '').trim() !== '')) continue;
      const obj: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      headers.forEach((h, colIdx) => {
        if (UNSAFE_KEYS.has(h)) return;
        obj[h] = arr[colIdx] ?? '';
      });
      dataRows.push(obj);
    }

    const mapping = detectMultiSheetMapping(headers);
    const suggestedRole = detectSheetRole(sheetName, mapping);

    results.push({
      sheetName,
      headers,
      rows: dataRows,
      suggestedRole,
      mapping,
    });
  }

  return results;
}

export interface ExtractedMultiSheetData {
  inventoryRows: MappedInventoryRow[];
  priceRows: {
    sku: string;
    itemName: string;
    supermarketName: string;
    purchaseUnitLabel: string;
    conversionFactor: number;
    unitPrice: number;
  }[];
  costRows: CostTierImportRow[];
  supermarkets: string[];
}

export function extractMultiSheetPayload(
  sheets: ParsedMultiSheet[],
  selections: MultiSheetSelection[],
  existingItems: InventoryItem[],
  defaultMinStock: number
): ExtractedMultiSheetData {
  const existingSkuByName = new Map<string, string>();
  existingItems.forEach((it) => {
    existingSkuByName.set(it.name.toLowerCase().trim(), it.sku);
  });
  const seenSkuByName = new Map<string, string>();

  const inventoryMap = new Map<string, MappedInventoryRow>();
  const priceRows: ExtractedMultiSheetData['priceRows'] = [];
  const costRows: CostTierImportRow[] = [];
  const supermarketSet = new Set<string>();
  let generatedSeq = 1;

  for (const sel of selections) {
    if (sel.role === 'ignorar') continue;
    const sheet = sheets.find((s) => s.sheetName === sel.sheetName);
    if (!sheet || sheet.rows.length === 0) continue;
    const m = sel.mapping;
    if (!m.name) continue;

    if (sel.role === 'costos_recetas') {
      for (const row of sheet.rows) {
        const recipeName = cleanText(String(row[m.name] ?? ''), FIELD_LIMITS.name);
        if (!recipeName) continue;
        const rawLb = m.pounds ? parsePoundFraction(row[m.pounds]) : 1;
        const pounds = Number.isNaN(rawLb) || rawLb <= 0 ? 1 : Math.round(rawLb * 100) / 100;
        const rawCost = m.cost ? parseLocalizedNumber(row[m.cost]) : 0;
        const cost = Number.isNaN(rawCost) || rawCost < 0 ? 0 : Math.round(rawCost * 100) / 100;
        const priceCol = m.salePrice || m.price;
        const rawPrice = priceCol ? parseLocalizedNumber(row[priceCol]) : 0;
        const price = Number.isNaN(rawPrice) || rawPrice < 0 ? 0 : Math.round(rawPrice * 100) / 100;
        if (cost <= 0 && price <= 0) continue;
        costRows.push({ recipeName, pounds, cost, price });
      }
      continue;
    }

    // inventario_precios
    const sheetFallbackCat = cleanText(sel.defaultCategory || sel.sheetName, FIELD_LIMITS.category) || 'Harinas y secos';
    const sheetFallbackStore = cleanText(sel.defaultSupermarket, FIELD_LIMITS.supermarketName);
    if (sheetFallbackStore) supermarketSet.add(sheetFallbackStore);

    for (const row of sheet.rows) {
      const name = cleanText(String(row[m.name] ?? ''), FIELD_LIMITS.name);
      if (!name) continue;

      const normName = name.toLowerCase().trim();
      const rawSku = m.sku ? cleanText(String(row[m.sku] ?? ''), FIELD_LIMITS.sku) : '';
      const sku =
        rawSku ||
        existingSkuByName.get(normName) ||
        seenSkuByName.get(normName) ||
        generateSku(name, generatedSeq++);
      seenSkuByName.set(normName, sku);

      const rawCat = m.category ? cleanText(String(row[m.category] ?? ''), FIELD_LIMITS.category) : '';
      const category = rawCat || sheetFallbackCat;

      const rawUnit = m.unit ? cleanText(String(row[m.unit] ?? ''), FIELD_LIMITS.unit) : '';
      const unit = rawUnit || 'unidad';

      const parsedQty = m.quantity ? parseLocalizedNumber(row[m.quantity]) : 0;
      const quantity = Number.isNaN(parsedQty) ? 0 : roundQty(parsedQty);

      const parsedMin = m.minStock ? parseLocalizedNumber(row[m.minStock]) : defaultMinStock;
      const minStock = Number.isNaN(parsedMin) ? roundQty(defaultMinStock) : roundQty(parsedMin);

      const invKey = sku.toLowerCase().trim();
      if (!inventoryMap.has(invKey)) {
        inventoryMap.set(invKey, {
          sku,
          name,
          category,
          unit,
          quantity,
          minStock,
          location: '',
          notes: `Hoja: ${sheet.sheetName}`.slice(0, FIELD_LIMITS.notes),
        });
      } else if (quantity > 0) {
        const prev = inventoryMap.get(invKey)!;
        prev.quantity = roundQty(prev.quantity + quantity);
      }

      // Extract supermarket price if column exists and > 0
      const priceCol = m.price || m.cost || m.salePrice;
      const rawPrice = priceCol ? parseLocalizedNumber(row[priceCol]) : 0;
      const unitPrice = Number.isNaN(rawPrice) ? 0 : Math.round(rawPrice * 100) / 100;
      if (unitPrice > 0) {
        const rowStore = m.supermarket ? cleanText(String(row[m.supermarket] ?? ''), FIELD_LIMITS.supermarketName) : '';
        const supermarketName = rowStore || sheetFallbackStore || 'General';
        supermarketSet.add(supermarketName);
        const conv = inferConversionFactor(unit);
        priceRows.push({
          sku,
          itemName: name,
          supermarketName,
          purchaseUnitLabel: conv.label,
          conversionFactor: conv.factor,
          unitPrice,
        });
      }
    }
  }

  return {
    inventoryRows: Array.from(inventoryMap.values()),
    priceRows,
    costRows,
    supermarkets: Array.from(supermarketSet),
  };
}
