import type { IngredientPrice } from '../types';

/**
 * Normalizes an ingredient name for resilient matching across
 * Inventario, Reposición y stock, Recetas, and Cotizaciones.
 * Strips accents, brand suffixes after " - ", and extra whitespace.
 */
export function normalizeIngredientName(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+-\s+/)[0]
    .replace(/[()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Safe canonical alias keys for common bakery synonyms (e.g., "Esencia de vainilla"
 * vs "Vainilla genérica - Bravo"). Keeps distinct ingredients strictly separate
 * (e.g., azúcar blanca ≠ azúcar glass ≠ azúcar morena).
 */
export function getIngredientAliasKey(raw: string): string {
  const n = normalizeIngredientName(raw);
  if (!n) return '';

  // Esencia / extracto de vainilla
  if (
    n === 'vainilla' ||
    n.includes('esencia de vainilla') ||
    n.includes('extracto de vainilla') ||
    n.includes('vainilla generica') ||
    n.includes('vainilla negra') ||
    n.includes('vainilla blanca')
  ) {
    return 'alias:vainilla';
  }

  // Fécula de maíz / Maicena
  if (n.includes('maicena') || n.includes('maizena') || n.includes('fecula de maiz')) {
    return 'alias:maicena';
  }

  // Azúcares (strictly separated!)
  if (
    n.includes('azucar glass') ||
    n.includes('azucar glas') ||
    n.includes('azucar impalpable') ||
    n.includes('azucar en polvo')
  ) {
    return 'alias:azucar-glass';
  }
  if (n.includes('azucar morena') || n.includes('azucar crema') || n.includes('azucar parda')) {
    return 'alias:azucar-morena';
  }
  if (n === 'azucar' || n.includes('azucar blanca') || n.includes('azucar refinada')) {
    return 'alias:azucar-blanca';
  }

  // Leudantes y básicos
  if (n.includes('polvo de hornear') || n.includes('polvo para hornear')) {
    return 'alias:polvo-hornear';
  }
  if (n.includes('bicarbonato')) {
    return 'alias:bicarbonato';
  }
  if (n === 'sal' || n.includes('sal fina') || n.includes('sal refinada')) {
    return 'alias:sal';
  }
  if (n === 'huevo' || n === 'huevos' || n.includes('huevos frescos') || n.includes('huevos grandes')) {
    return 'alias:huevos';
  }

  // Cacao / Cocoa
  if (
    n.includes('cocoa amarga') ||
    n.includes('cacao en polvo') ||
    n.includes('cacao amargo') ||
    n === 'cocoa' ||
    n === 'cacao'
  ) {
    return 'alias:cacao';
  }

  // Dulce de leche
  if (n.includes('dulce de leche') || n.includes('arequipe') || n.includes('manjar')) {
    return 'alias:dulce-de-leche';
  }

  // Aceite vegetal / girasol
  if (n === 'aceite' || n.includes('aceite vegetal') || n.includes('aceite de girasol')) {
    return 'alias:aceite-vegetal';
  }

  // Café instantáneo
  if (n.includes('cafe instantaneo') || n.includes('cafe santo domingo')) {
    return 'alias:cafe';
  }

  // Leche entera
  if (n === 'leche' || n.includes('leche entera') || n.includes('leche liquida entera')) {
    return 'alias:leche-entera';
  }

  // Mantequilla sin sal / genérica (keep margarina separate)
  if (n === 'mantequilla' || n.includes('mantequilla sin sal')) {
    return 'alias:mantequilla';
  }

  return '';
}

function getPriceTimestamp(p: IngredientPrice): number {
  if (p.updatedAt && typeof p.updatedAt.toMillis === 'function') {
    return p.updatedAt.toMillis();
  }
  if (p.createdAt && typeof p.createdAt.toMillis === 'function') {
    return p.createdAt.toMillis();
  }
  return 0;
}

/**
 * Prefers the most recently updated price so any newly entered price in
 * Inventario or Reposición y stock immediately reflects in Cotizaciones.
 * Breaks ties by lowest unit cost (unitPrice / conversionFactor).
 */
export function isBetterPrice(candidate: IngredientPrice, current: IngredientPrice | undefined): boolean {
  if (!current) return true;
  const candTs = getPriceTimestamp(candidate);
  const currTs = getPriceTimestamp(current);
  if (candTs !== currTs) {
    return candTs > currTs;
  }
  const candUnit = candidate.unitPrice / candidate.conversionFactor;
  const currUnit = current.unitPrice / current.conversionFactor;
  return candUnit < currUnit;
}

export interface PriceIndex {
  bySku: Map<string, IngredientPrice>;
  byName: Map<string, IngredientPrice>;
  byAlias: Map<string, IngredientPrice>;
  listByKey: Map<string, IngredientPrice[]>;
}

export function buildPriceIndex(prices: IngredientPrice[]): PriceIndex {
  const bySku = new Map<string, IngredientPrice>();
  const byName = new Map<string, IngredientPrice>();
  const byAlias = new Map<string, IngredientPrice>();
  const listByKey = new Map<string, IngredientPrice[]>();

  const pushUnique = (key: string, p: IngredientPrice) => {
    if (!key) return;
    const arr = listByKey.get(key);
    if (!arr) {
      listByKey.set(key, [p]);
    } else if (!arr.some((x) => x.id === p.id)) {
      arr.push(p);
    }
  };

  for (const p of prices) {
    if (p.unitPrice <= 0 || p.conversionFactor <= 0) continue;

    const skuKey = p.sku.toLowerCase().trim();
    if (skuKey) {
      if (isBetterPrice(p, bySku.get(skuKey))) bySku.set(skuKey, p);
      pushUnique(`sku:${skuKey}`, p);
    }

    const nameKey = normalizeIngredientName(p.itemName);
    if (nameKey) {
      if (isBetterPrice(p, byName.get(nameKey))) byName.set(nameKey, p);
      pushUnique(`name:${nameKey}`, p);
    }

    const aliasKey = getIngredientAliasKey(p.itemName);
    if (aliasKey) {
      if (isBetterPrice(p, byAlias.get(aliasKey))) byAlias.set(aliasKey, p);
      pushUnique(aliasKey, p);
    }
  }

  return { bySku, byName, byAlias, listByKey };
}

/**
 * Resolves the latest saved price for an ingredient across SKU, exact normalized
 * name (brand-stripped), and safe bakery aliases.
 */
export function resolveBestPrice(
  index: PriceIndex,
  sku: string,
  name: string
): IngredientPrice | undefined {
  const skuKey = sku.toLowerCase().trim();
  const nameKey = normalizeIngredientName(name);
  const aliasKey = getIngredientAliasKey(name);

  const candidates = [
    skuKey ? index.bySku.get(skuKey) : undefined,
    nameKey ? index.byName.get(nameKey) : undefined,
    aliasKey ? index.byAlias.get(aliasKey) : undefined,
  ].filter((c): c is IngredientPrice => Boolean(c));

  if (candidates.length === 0) return undefined;

  let best = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    if (isBetterPrice(candidates[i], best)) {
      best = candidates[i];
    }
  }
  return best;
}

/**
 * Returns all saved price records matching an ingredient (by SKU, name, or alias).
 */
export function findMatchingPrices(
  index: PriceIndex,
  sku: string,
  name: string
): IngredientPrice[] {
  const seen = new Set<string>();
  const result: IngredientPrice[] = [];

  const keys = [
    sku.trim() ? `sku:${sku.toLowerCase().trim()}` : '',
    name.trim() ? `name:${normalizeIngredientName(name)}` : '',
    getIngredientAliasKey(name),
  ];

  for (const key of keys) {
    if (!key) continue;
    const list = index.listByKey.get(key);
    if (!list) continue;
    for (const p of list) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        result.push(p);
      }
    }
  }

  return result;
}

/**
 * Finds an existing saved price record for a specific supermarket, matching by
 * SKU, normalized name, or safe alias.
 */
export function findStorePrice(
  prices: IngredientPrice[],
  sku: string,
  name: string,
  supermarketName: string
): IngredientPrice | undefined {
  const storeKey = supermarketName.toLowerCase().trim();
  if (!storeKey) return undefined;

  const skuKey = sku.toLowerCase().trim();
  const nameKey = normalizeIngredientName(name);
  const aliasKey = getIngredientAliasKey(name);

  // Priority: exact SKU > exact normalized name > alias
  let byNameMatch: IngredientPrice | undefined;
  let byAliasMatch: IngredientPrice | undefined;

  for (const p of prices) {
    if (p.supermarketName.toLowerCase().trim() !== storeKey) continue;
    if (skuKey && p.sku.toLowerCase().trim() === skuKey) return p;
    if (nameKey && normalizeIngredientName(p.itemName) === nameKey) {
      if (isBetterPrice(p, byNameMatch)) byNameMatch = p;
    } else if (aliasKey && getIngredientAliasKey(p.itemName) === aliasKey) {
      if (isBetterPrice(p, byAliasMatch)) byAliasMatch = p;
    }
  }

  return byNameMatch || byAliasMatch;
}
