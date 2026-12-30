import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  FIELD_LIMITS,
  type BusinessProfile,
  type CurrencyCode,
  type IngredientPrice,
  type InventoryItem,
  type MovementType,
  type PaymentMethod,
  type PriceTier,
  type ProductionBatch,
  type ProductionPaymentStatus,
  type Quote,
  type QuoteLineItem,
  type QuoteStatus,
  type Recipe,
  type RecipeIngredient,
  type Supermarket,
  type TransactionStatus,
  type TransactionType,
} from '../types';
import {
  BAKERY_ESSENTIAL_ITEMS,
  MESA_DE_POSTRES_RECIPES,
  TRADITIONAL_RECIPES_1LB,
} from './bakeryCatalog';
import {
  buildPriceIndex,
  findStorePrice,
  normalizeIngredientName,
  resolveBestPrice,
} from './priceMatch';
import type { CostTierImportRow, MappedInventoryRow } from './excel';
import { db, handleFirestoreError, OperationType } from './firebase';
import { convertQuantity, generateInvoiceNumber, generateQuoteNumber } from './units';
import { cleanText, ensureValidDate, roundAmount, roundDelta, roundQty, todayISO } from './validation';

export async function loadBusinessProfile(uid: string): Promise<BusinessProfile | null> {
  const path = `businessProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'businessProfiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as BusinessProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function sanitizeLogoDataUrl(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.length > 120000) return '';
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export async function saveBusinessProfile(
  uid: string,
  data: {
    businessName: string;
    currency: CurrencyCode;
    defaultMinStock: number;
    logoDataUrl?: string;
  },
  exists: boolean
): Promise<void> {
  const path = `businessProfiles/${uid}`;
  const cleanName = cleanText(data.businessName, FIELD_LIMITS.businessName) || 'Mi Repostería';
  const cleanMin = Math.min(FIELD_LIMITS.maxDefaultMinStock, roundQty(data.defaultMinStock));
  const includeLogo = data.logoDataUrl !== undefined;
  const cleanLogo = sanitizeLogoDataUrl(data.logoDataUrl);
  try {
    if (!exists) {
      const payload: Record<string, unknown> = {
        ownerId: uid,
        businessName: cleanName,
        currency: data.currency,
        defaultMinStock: cleanMin,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanLogo) payload.logoDataUrl = cleanLogo;
      await setDoc(doc(db, 'businessProfiles', uid), payload);
    } else {
      const payload: Record<string, unknown> = {
        businessName: cleanName,
        currency: data.currency,
        defaultMinStock: cleanMin,
        updatedAt: serverTimestamp(),
      };
      if (includeLogo) payload.logoDataUrl = cleanLogo;
      await updateDoc(doc(db, 'businessProfiles', uid), payload);
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export interface ItemFormInput {
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  minStock: number;
  location: string;
  notes: string;
}

export async function createInventoryItem(uid: string, input: ItemFormInput): Promise<void> {
  const itemRef = doc(collection(db, 'inventoryItems'));
  const sku = cleanText(input.sku, FIELD_LIMITS.sku) || 'INS-001';
  const name = cleanText(input.name, FIELD_LIMITS.name);
  const category = cleanText(input.category, FIELD_LIMITS.category) || 'Harinas y secos';
  const unit = cleanText(input.unit, FIELD_LIMITS.unit) || 'g';
  const quantity = roundQty(input.quantity);
  const minStock = roundQty(input.minStock);
  const location = cleanText(input.location, FIELD_LIMITS.location);
  const notes = cleanText(input.notes, FIELD_LIMITS.notes);

  if (!name) throw new Error('El nombre del ingrediente o insumo es obligatorio.');

  const payload: Record<string, unknown> = {
    ownerId: uid,
    sku,
    name,
    category,
    unit,
    quantity,
    minStock,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (location) payload.location = location;
  if (notes) payload.notes = notes;

  try {
    const batch = writeBatch(db);
    batch.set(itemRef, payload);

    if (quantity > 0) {
      const movRef = doc(collection(db, 'stockMovements'));
      const movPayload: Record<string, unknown> = {
        ownerId: uid,
        itemId: itemRef.id,
        itemSku: sku,
        itemName: name,
        type: 'entrada',
        quantityDelta: quantity,
        previousQuantity: 0,
        newQuantity: quantity,
        reason: 'Inventario inicial',
        movementDate: todayISO(),
        createdAt: serverTimestamp(),
      };
      if (notes) movPayload.notes = notes;
      batch.set(movRef, movPayload);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'inventoryItems');
  }
}

export async function updateInventoryItem(
  uid: string,
  item: InventoryItem,
  input: ItemFormInput
): Promise<void> {
  const itemRef = doc(db, 'inventoryItems', item.id);
  const sku = cleanText(input.sku, FIELD_LIMITS.sku) || item.sku;
  const name = cleanText(input.name, FIELD_LIMITS.name) || item.name;
  const category = cleanText(input.category, FIELD_LIMITS.category) || 'Harinas y secos';
  const unit = cleanText(input.unit, FIELD_LIMITS.unit) || 'g';
  const newQty = roundQty(input.quantity);
  const minStock = roundQty(input.minStock);
  const location = cleanText(input.location, FIELD_LIMITS.location);
  const notes = cleanText(input.notes, FIELD_LIMITS.notes);

  const delta = roundDelta(newQty - item.quantity);

  try {
    const batch = writeBatch(db);
    const updatePayload: Record<string, unknown> = {
      sku,
      name,
      category,
      unit,
      minStock,
      location,
      notes,
      updatedAt: serverTimestamp(),
    };

    if (Math.abs(delta) >= 0.0001) {
      updatePayload.quantity = newQty;
      const movRef = doc(collection(db, 'stockMovements'));
      batch.set(movRef, {
        ownerId: uid,
        itemId: item.id,
        itemSku: sku,
        itemName: name,
        type: 'ajuste',
        quantityDelta: delta,
        previousQuantity: roundQty(item.quantity),
        newQuantity: newQty,
        reason: 'Edición manual de ficha',
        movementDate: todayISO(),
        createdAt: serverTimestamp(),
      });
    }

    batch.update(itemRef, updatePayload);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `inventoryItems/${item.id}`);
  }
}

export async function deleteInventoryItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'inventoryItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `inventoryItems/${itemId}`);
  }
}

export interface StockAdjustInput {
  mode: MovementType;
  amount: number;
  reason: string;
  assignedTo: string;
  notes: string;
  movementDate: string;
  createTransaction?: boolean;
  transactionAmount?: number;
  paymentMethod?: PaymentMethod;
  transactionStatus?: TransactionStatus;
}

export async function adjustInventoryStock(
  uid: string,
  item: InventoryItem,
  input: StockAdjustInput
): Promise<void> {
  const prevQty = roundQty(item.quantity);
  let newQty = prevQty;

  if (input.mode === 'entrada') {
    const inc = roundQty(input.amount);
    if (inc <= 0) throw new Error('Ingresa una cantidad mayor a cero.');
    newQty = roundQty(prevQty + inc);
  } else if (input.mode === 'salida') {
    const dec = roundQty(input.amount);
    if (dec <= 0) throw new Error('Ingresa una cantidad mayor a cero.');
    if (dec > prevQty) {
      throw new Error(`No hay suficiente stock. Disponible actual: ${prevQty} ${item.unit}.`);
    }
    newQty = roundQty(prevQty - dec);
  } else {
    newQty = roundQty(input.amount);
  }

  const delta = roundDelta(newQty - prevQty);
  if (Math.abs(delta) < 0.0001 && input.mode !== 'ajuste') {
    throw new Error('La cantidad no cambió.');
  }

  const reason =
    cleanText(input.reason, FIELD_LIMITS.reason) ||
    (input.mode === 'entrada' ? 'Compra de ingredientes' : input.mode === 'salida' ? 'Salida / Asignación' : 'Conteo físico');
  const assignedTo = cleanText(input.assignedTo, FIELD_LIMITS.assignedTo);
  const notes = cleanText(input.notes, FIELD_LIMITS.notes);
  const movementDate = ensureValidDate(input.movementDate);

  const movPayload: Record<string, unknown> = {
    ownerId: uid,
    itemId: item.id,
    itemSku: cleanText(item.sku, FIELD_LIMITS.sku),
    itemName: cleanText(item.name, FIELD_LIMITS.name),
    type: input.mode,
    quantityDelta: delta,
    previousQuantity: prevQty,
    newQuantity: newQty,
    reason,
    movementDate,
    createdAt: serverTimestamp(),
  };
  if (assignedTo) movPayload.assignedTo = assignedTo;
  if (notes) movPayload.notes = notes;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'inventoryItems', item.id), {
      quantity: newQty,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'stockMovements')), movPayload);

    if (input.createTransaction && input.transactionAmount && input.transactionAmount > 0 && input.mode !== 'ajuste') {
      const txType: TransactionType = input.mode === 'salida' ? 'ingreso' : 'gasto';
      const txAmount = roundAmount(input.transactionAmount);
      const txDesc = cleanText(
        `${txType === 'ingreso' ? 'Salida / Venta' : 'Compra insumo'}: ${item.name} (${Math.abs(delta)} ${item.unit})`,
        FIELD_LIMITS.description
      );
      const txPayload: Record<string, unknown> = {
        ownerId: uid,
        type: txType,
        date: movementDate,
        category: txType === 'ingreso' ? 'Venta de bizcochos por libra' : 'Compra de ingredientes',
        description: txDesc,
        amount: txAmount,
        paymentMethod: input.paymentMethod || 'efectivo',
        status: input.transactionStatus || 'pagado',
        reference: cleanText(item.sku, FIELD_LIMITS.reference),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (notes) txPayload.notes = notes;
      batch.set(doc(collection(db, 'transactions')), txPayload);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'inventoryItems/stockMovements');
  }
}

export async function deleteStockMovement(movementId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stockMovements', movementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stockMovements/${movementId}`);
  }
}

// ==========================================
// RECETAS Y PRODUCCIÓN POR LIBRAS (REPOSTERÍA)
// ==========================================

export interface RecipeFormInput {
  name: string;
  flavor: string;
  category: string;
  basePounds: number;
  yieldNote: string;
  instructions: string;
  ingredients: RecipeIngredient[];
  priceTiers?: PriceTier[];
}

function sanitizeIngredients(list: RecipeIngredient[]): RecipeIngredient[] {
  return list
    .filter((ing) => ing.name.trim() && ing.sku.trim() && ing.quantityPerBase > 0)
    .slice(0, FIELD_LIMITS.maxIngredientsPerRecipe)
    .map((ing) => ({
      sku: cleanText(ing.sku, FIELD_LIMITS.sku),
      name: cleanText(ing.name, FIELD_LIMITS.name),
      quantityPerBase: roundQty(ing.quantityPerBase),
      unit: cleanText(ing.unit, FIELD_LIMITS.unit) || 'g',
    }));
}

function sanitizePriceTiers(list: PriceTier[] | undefined): PriceTier[] {
  if (!list || list.length === 0) return [];
  const byPound = new Map<number, PriceTier>();
  for (const t of list) {
    const pounds = Math.round(t.pounds * 100) / 100;
    if (!Number.isFinite(pounds) || pounds <= 0) continue;
    const cost = roundAmount(t.cost);
    const price = roundAmount(t.price);
    if (cost <= 0 && price <= 0) continue;
    byPound.set(pounds, { pounds, cost, price });
  }
  return Array.from(byPound.values())
    .sort((a, b) => a.pounds - b.pounds)
    .slice(0, 12);
}

export async function createRecipe(uid: string, input: RecipeFormInput): Promise<void> {
  const name = cleanText(input.name, FIELD_LIMITS.name);
  const flavor = cleanText(input.flavor, FIELD_LIMITS.flavor) || 'Vainilla clásica';
  const category = cleanText(input.category, FIELD_LIMITS.category) || 'Bizcochos';
  const basePounds = Math.max(0.1, Math.min(100, roundQty(input.basePounds)));
  const ingredients = sanitizeIngredients(input.ingredients);
  const priceTiers = sanitizePriceTiers(input.priceTiers);
  if (!name) throw new Error('Escribe el nombre de la receta.');
  if (ingredients.length === 0) throw new Error('Agrega al menos un ingrediente a la receta.');

  const payload: Record<string, unknown> = {
    ownerId: uid,
    name,
    flavor,
    category,
    basePounds,
    ingredients,
    priceTiers,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const yieldNote = cleanText(input.yieldNote, FIELD_LIMITS.yieldNote);
  const instructions = cleanText(input.instructions, FIELD_LIMITS.instructions);
  if (yieldNote) payload.yieldNote = yieldNote;
  if (instructions) payload.instructions = instructions;

  try {
    await setDoc(doc(collection(db, 'recipes')), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'recipes');
  }
}

export async function updateRecipe(recipeId: string, input: RecipeFormInput): Promise<void> {
  const name = cleanText(input.name, FIELD_LIMITS.name);
  const flavor = cleanText(input.flavor, FIELD_LIMITS.flavor) || 'Vainilla clásica';
  const category = cleanText(input.category, FIELD_LIMITS.category) || 'Bizcochos';
  const basePounds = Math.max(0.1, Math.min(100, roundQty(input.basePounds)));
  const ingredients = sanitizeIngredients(input.ingredients);
  const priceTiers = sanitizePriceTiers(input.priceTiers);
  if (!name) throw new Error('Escribe el nombre de la receta.');
  if (ingredients.length === 0) throw new Error('La receta necesita al menos un ingrediente.');

  try {
    await updateDoc(doc(db, 'recipes', recipeId), {
      name,
      flavor,
      category,
      basePounds,
      yieldNote: cleanText(input.yieldNote, FIELD_LIMITS.yieldNote),
      instructions: cleanText(input.instructions, FIELD_LIMITS.instructions),
      ingredients,
      priceTiers,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `recipes/${recipeId}`);
  }
}

export async function importCostTiersToRecipes(
  rows: CostTierImportRow[],
  existingRecipes: Recipe[]
): Promise<{ recipesUpdated: number; tiersApplied: number; unmatched: string[] }> {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/bizcocho|pastel|de|tradicional/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const grouped = new Map<string, { recipe: Recipe; tiers: PriceTier[] }>();
  const unmatchedSet = new Set<string>();

  for (const row of rows) {
    const keyExact = row.recipeName.toLowerCase().trim();
    const keyNorm = norm(row.recipeName);
    const match =
      existingRecipes.find((r) => r.name.toLowerCase().trim() === keyExact) ||
      existingRecipes.find((r) => r.flavor.toLowerCase().trim() === keyExact) ||
      existingRecipes.find(
        (r) => keyNorm.length >= 3 && (norm(r.name).includes(keyNorm) || norm(r.flavor).includes(keyNorm) || keyNorm.includes(norm(r.flavor)))
      );

    if (!match) {
      unmatchedSet.add(row.recipeName);
      continue;
    }

    const entry = grouped.get(match.id) || {
      recipe: match,
      tiers: match.priceTiers ? match.priceTiers.map((t) => ({ ...t })) : [],
    };
    const idx = entry.tiers.findIndex((t) => Math.abs(t.pounds - row.pounds) < 0.01);
    if (idx >= 0) {
      entry.tiers[idx] = {
        pounds: row.pounds,
        cost: row.cost > 0 ? row.cost : entry.tiers[idx].cost,
        price: row.price > 0 ? row.price : entry.tiers[idx].price,
      };
    } else {
      entry.tiers.push({ pounds: row.pounds, cost: row.cost, price: row.price });
    }
    grouped.set(match.id, entry);
  }

  let tiersApplied = 0;
  try {
    const batch = writeBatch(db);
    for (const [recipeId, info] of grouped.entries()) {
      const cleaned = sanitizePriceTiers(info.tiers);
      tiersApplied += cleaned.length;
      batch.update(doc(db, 'recipes', recipeId), {
        priceTiers: cleaned,
        updatedAt: serverTimestamp(),
      });
    }
    if (grouped.size > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'recipes/importCostTiers');
  }

  return {
    recipesUpdated: grouped.size,
    tiersApplied,
    unmatched: Array.from(unmatchedSet),
  };
}

export async function deleteRecipe(recipeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'recipes', recipeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `recipes/${recipeId}`);
  }
}

export interface ProductionDeductionLine {
  itemId: string;
  sku: string;
  name: string;
  deductQty: number;
  inventoryUnit: string;
}

export interface ExecuteProductionInput {
  recipe: Recipe;
  pounds: number;
  flavor: string;
  productionDate: string;
  customerOrOrder: string;
  notes: string;
  lines: ProductionDeductionLine[];
  logExpense: boolean;
  totalCost: number;
  costPerLb: number;
  profit: number;
  expensePaymentMethod: PaymentMethod;
  expenseStatus: TransactionStatus;
  billingMode: ProductionPaymentStatus; // 'pagado' | 'pendiente' | 'no_facturado'
  saleTotal: number;
  salePaymentMethod: PaymentMethod;
}

export async function executeProductionBatch(
  uid: string,
  input: ExecuteProductionInput,
  currentItems: InventoryItem[]
): Promise<ProductionBatch> {
  const pounds = Math.max(0.05, Math.min(FIELD_LIMITS.maxPounds, roundQty(input.pounds)));
  const activeLines = input.lines.filter((l) => l.deductQty > 0);
  if (activeLines.length === 0) {
    throw new Error('Selecciona al menos un ingrediente para descontar.');
  }

  const itemById = new Map<string, InventoryItem>();
  currentItems.forEach((it) => itemById.set(it.id, it));

  const shortageMessages: string[] = [];
  const accumulatedByItem = new Map<string, number>();
  for (const line of activeLines) {
    accumulatedByItem.set(line.itemId, roundQty((accumulatedByItem.get(line.itemId) || 0) + line.deductQty));
  }

  for (const [itemId, totalNeeded] of accumulatedByItem.entries()) {
    const inv = itemById.get(itemId);
    if (!inv) {
      shortageMessages.push('Un ingrediente ya no existe en el inventario.');
    } else if (totalNeeded > inv.quantity + 0.0001) {
      shortageMessages.push(
        `${inv.name}: necesitas ${totalNeeded} ${inv.unit} y tienes ${inv.quantity} ${inv.unit}`
      );
    }
  }

  if (shortageMessages.length > 0) {
    throw new Error(`Stock insuficiente: ${shortageMessages.slice(0, 3).join('; ')}.`);
  }

  const productionDate = ensureValidDate(input.productionDate);
  const flavor = cleanText(input.flavor, FIELD_LIMITS.flavor) || input.recipe.flavor;
  const customerOrOrder = cleanText(input.customerOrOrder, FIELD_LIMITS.assignedTo);
  const notes = cleanText(input.notes, FIELD_LIMITS.notes);
  const costPerLb = input.logExpense ? roundAmount(input.costPerLb) : 0;
  const totalCost = input.logExpense ? roundAmount(input.totalCost) : 0;
  const isBilled = input.billingMode !== 'no_facturado' && input.saleTotal > 0;
  const salePrice = isBilled ? roundAmount(input.saleTotal) : 0;
  const profit = isBilled ? roundAmount(Math.max(0, input.profit)) : 0;
  const paymentStatus: ProductionPaymentStatus = isBilled ? input.billingMode : 'no_facturado';
  const invoiceNumber = isBilled ? generateInvoiceNumber() : '';

  const prodRef = doc(collection(db, 'productions'));

  try {
    const batch = writeBatch(db);

    for (const [itemId, totalNeeded] of accumulatedByItem.entries()) {
      const inv = itemById.get(itemId)!;
      const prevQty = roundQty(inv.quantity);
      const nextQty = Math.max(0, roundQty(prevQty - totalNeeded));
      const delta = roundDelta(nextQty - prevQty);

      batch.update(doc(db, 'inventoryItems', itemId), {
        quantity: nextQty,
        updatedAt: serverTimestamp(),
      });

      const movPayload: Record<string, unknown> = {
        ownerId: uid,
        itemId,
        itemSku: cleanText(inv.sku, FIELD_LIMITS.sku),
        itemName: cleanText(inv.name, FIELD_LIMITS.name),
        type: 'salida',
        quantityDelta: delta,
        previousQuantity: prevQty,
        newQuantity: nextQty,
        reason: cleanText(`Horneo: ${input.recipe.name} (${pounds} lb · ${flavor})`, FIELD_LIMITS.reason),
        movementDate: productionDate,
        createdAt: serverTimestamp(),
      };
      if (customerOrOrder) movPayload.assignedTo = customerOrOrder;
      if (notes) movPayload.notes = notes;
      batch.set(doc(collection(db, 'stockMovements')), movPayload);
    }

    const prodPayload: Record<string, unknown> = {
      ownerId: uid,
      recipeId: input.recipe.id,
      recipeName: cleanText(input.recipe.name, FIELD_LIMITS.name),
      flavor,
      pounds,
      ingredientCount: accumulatedByItem.size,
      costPerLb,
      totalCost,
      profit,
      salePrice,
      paymentStatus,
      productionDate,
      createdAt: serverTimestamp(),
    };
    if (invoiceNumber) prodPayload.invoiceNumber = invoiceNumber;
    if (customerOrOrder) prodPayload.customerOrOrder = customerOrOrder;
    if (notes) prodPayload.notes = notes;
    batch.set(prodRef, prodPayload);

    // Log production expense directly into accounting if cost > 0
    if (input.logExpense && totalCost > 0) {
      const expPayload: Record<string, unknown> = {
        ownerId: uid,
        type: 'gasto',
        date: productionDate,
        category: 'Gastos por libra (producción)',
        description: cleanText(
          `Costo producción ${pounds} lb ${input.recipe.name} (${flavor})`,
          FIELD_LIMITS.description
        ),
        amount: totalCost,
        paymentMethod: input.expensePaymentMethod,
        status: input.expenseStatus,
        reference: cleanText(invoiceNumber || `${pounds}lb`, FIELD_LIMITS.reference),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (customerOrOrder) expPayload.notes = `Pedido: ${customerOrOrder}`;
      batch.set(doc(collection(db, 'transactions')), expPayload);
    }

    // Direct paid accounting OR pending invoice
    if (isBilled) {
      const salePayload: Record<string, unknown> = {
        ownerId: uid,
        type: 'ingreso',
        date: productionDate,
        category: 'Venta de bizcochos por libra',
        description: cleanText(
          `${input.billingMode === 'pagado' ? 'Venta' : 'Factura'} ${pounds} lb ${input.recipe.name} (${flavor})`,
          FIELD_LIMITS.description
        ),
        amount: salePrice,
        paymentMethod: input.salePaymentMethod,
        status: input.billingMode === 'pagado' ? 'pagado' : 'pendiente',
        reference: cleanText(invoiceNumber, FIELD_LIMITS.reference),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (customerOrOrder) salePayload.notes = `Cliente: ${customerOrOrder}`;
      batch.set(doc(collection(db, 'transactions')), salePayload);
    }

    await batch.commit();

    return {
      id: prodRef.id,
      ownerId: uid,
      recipeId: input.recipe.id,
      recipeName: input.recipe.name,
      flavor,
      pounds,
      ingredientCount: accumulatedByItem.size,
      costPerLb,
      totalCost,
      profit,
      salePrice,
      paymentStatus,
      invoiceNumber: invoiceNumber || undefined,
      customerOrOrder: customerOrOrder || undefined,
      notes: notes || undefined,
      productionDate,
      createdAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'productions/execute');
  }
}

export async function deleteProductionBatch(productionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'productions', productionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `productions/${productionId}`);
  }
}

export function resolveRecipeIngredientStock(
  ingredient: RecipeIngredient,
  pounds: number,
  basePounds: number,
  items: InventoryItem[]
): {
  item: InventoryItem | null;
  requiredInRecipeUnit: number;
  requiredInItemUnit: number;
  available: number;
  enough: boolean;
} {
  const factor = basePounds > 0 ? pounds / basePounds : pounds;
  const requiredInRecipeUnit = roundQty(ingredient.quantityPerBase * factor);
  const skuKey = ingredient.sku.toLowerCase().trim();
  const nameKey = ingredient.name.toLowerCase().trim();
  const item =
    items.find((it) => it.sku.toLowerCase().trim() === skuKey) ||
    items.find((it) => it.name.toLowerCase().trim() === nameKey) ||
    null;

  if (!item) {
    return {
      item: null,
      requiredInRecipeUnit,
      requiredInItemUnit: requiredInRecipeUnit,
      available: 0,
      enough: false,
    };
  }

  const requiredInItemUnit = convertQuantity(requiredInRecipeUnit, ingredient.unit, item.unit);
  const available = roundQty(item.quantity);
  return {
    item,
    requiredInRecipeUnit,
    requiredInItemUnit,
    available,
    enough: available + 0.0001 >= requiredInItemUnit,
  };
}

// ==========================================
// CONTABILIDAD
// ==========================================

export interface TransactionFormInput {
  type: TransactionType;
  date: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  status: TransactionStatus;
  reference: string;
  notes: string;
}

export async function createTransaction(uid: string, input: TransactionFormInput): Promise<void> {
  const amount = roundAmount(input.amount);
  if (amount <= 0) throw new Error('El monto debe ser mayor a cero.');

  const description = cleanText(input.description, FIELD_LIMITS.description);
  if (!description) throw new Error('La descripción es obligatoria.');

  const category =
    cleanText(input.category, FIELD_LIMITS.category) ||
    (input.type === 'ingreso' ? 'Venta de bizcochos por libra' : 'Gastos por libra (producción)');
  const reference = cleanText(input.reference, FIELD_LIMITS.reference);
  const notes = cleanText(input.notes, FIELD_LIMITS.notes);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    type: input.type,
    date: ensureValidDate(input.date),
    category,
    description,
    amount,
    paymentMethod: input.paymentMethod,
    status: input.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (reference) payload.reference = reference;
  if (notes) payload.notes = notes;

  try {
    await setDoc(doc(collection(db, 'transactions')), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'transactions');
  }
}

export async function updateTransaction(
  transactionId: string,
  input: TransactionFormInput
): Promise<void> {
  const amount = roundAmount(input.amount);
  if (amount <= 0) throw new Error('El monto debe ser mayor a cero.');

  const description = cleanText(input.description, FIELD_LIMITS.description);
  if (!description) throw new Error('La descripción es obligatoria.');

  const payload: Record<string, unknown> = {
    type: input.type,
    date: ensureValidDate(input.date),
    category: cleanText(input.category, FIELD_LIMITS.category) || 'Otros gastos',
    description,
    amount,
    paymentMethod: input.paymentMethod,
    status: input.status,
    reference: cleanText(input.reference, FIELD_LIMITS.reference),
    notes: cleanText(input.notes, FIELD_LIMITS.notes),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'transactions', transactionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${transactionId}`);
  }
}

export async function toggleTransactionStatus(
  transactionId: string,
  nextStatus: TransactionStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'transactions', transactionId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${transactionId}`);
  }
}

export async function deleteTransaction(transactionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'transactions', transactionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `transactions/${transactionId}`);
  }
}

export async function importInventoryBatch(
  uid: string,
  rows: MappedInventoryRow[],
  existingItems: InventoryItem[],
  mode: 'sumar' | 'reemplazar'
): Promise<{ created: number; updated: number }> {
  const existingBySku = new Map<string, InventoryItem>();
  existingItems.forEach((it) => {
    existingBySku.set(it.sku.toLowerCase().trim(), it);
  });

  let created = 0;
  let updated = 0;
  const dateStr = todayISO();
  const maxRows = rows.slice(0, 200);
  const chunkSize = 100;

  try {
    for (let i = 0; i < maxRows.length; i += chunkSize) {
      const slice = maxRows.slice(i, i + chunkSize);
      const batch = writeBatch(db);

      for (const row of slice) {
        const key = row.sku.toLowerCase().trim();
        const existing = existingBySku.get(key);

        if (existing) {
          const prevQty = roundQty(existing.quantity);
          const nextQty = mode === 'sumar' ? roundQty(prevQty + row.quantity) : roundQty(row.quantity);
          const delta = roundDelta(nextQty - prevQty);

          batch.update(doc(db, 'inventoryItems', existing.id), {
            sku: row.sku,
            name: row.name,
            category: row.category,
            unit: row.unit,
            quantity: nextQty,
            minStock: row.minStock,
            location: row.location,
            notes: row.notes,
            updatedAt: serverTimestamp(),
          });

          if (Math.abs(delta) >= 0.0001) {
            batch.set(doc(collection(db, 'stockMovements')), {
              ownerId: uid,
              itemId: existing.id,
              itemSku: row.sku,
              itemName: row.name,
              type: mode === 'sumar' ? 'entrada' : 'ajuste',
              quantityDelta: delta,
              previousQuantity: prevQty,
              newQuantity: nextQty,
              reason: mode === 'sumar' ? 'Importación Excel (suma)' : 'Importación Excel (reemplazo)',
              movementDate: dateStr,
              createdAt: serverTimestamp(),
            });
          }

          updated += 1;
        } else {
          const itemRef = doc(collection(db, 'inventoryItems'));
          const payload: Record<string, unknown> = {
            ownerId: uid,
            sku: row.sku,
            name: row.name,
            category: row.category,
            unit: row.unit,
            quantity: row.quantity,
            minStock: row.minStock,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (row.location) payload.location = row.location;
          if (row.notes) payload.notes = row.notes;
          batch.set(itemRef, payload);

          if (row.quantity > 0) {
            batch.set(doc(collection(db, 'stockMovements')), {
              ownerId: uid,
              itemId: itemRef.id,
              itemSku: row.sku,
              itemName: row.name,
              type: 'entrada',
              quantityDelta: row.quantity,
              previousQuantity: 0,
              newQuantity: row.quantity,
              reason: 'Importación Excel (alta inicial)',
              movementDate: dateStr,
              createdAt: serverTimestamp(),
            });
          }

          created += 1;
        }
      }

      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'inventoryItems/import');
  }

  return { created, updated };
}

/**
 * Carga la base completa esencial de una repostería pequeña (39 ingredientes TODOS en 0
 * y 6 recetas tradicionales calibradas para 1 lb). Idempotente por SKU / nombre.
 */
export async function seedBakeryEssentials(
  uid: string,
  existingItems: InventoryItem[],
  existingRecipes: Recipe[]
): Promise<{ itemsAdded: number; recipesAdded: number }> {
  const existingSkus = new Set(existingItems.map((it) => it.sku.toLowerCase().trim()));
  const existingRecipeNames = new Set(existingRecipes.map((r) => r.name.toLowerCase().trim()));

  const itemsToAdd = BAKERY_ESSENTIAL_ITEMS.filter(
    (seed) => !existingSkus.has(seed.sku.toLowerCase().trim())
  );
  const recipesToAdd = [...TRADITIONAL_RECIPES_1LB, ...MESA_DE_POSTRES_RECIPES].filter(
    (seed) => !existingRecipeNames.has(seed.name.toLowerCase().trim())
  );

  if (itemsToAdd.length === 0 && recipesToAdd.length === 0) {
    return { itemsAdded: 0, recipesAdded: 0 };
  }

  try {
    const batch = writeBatch(db);

    for (const seed of itemsToAdd) {
      const ref = doc(collection(db, 'inventoryItems'));
      batch.set(ref, {
        ownerId: uid,
        sku: seed.sku,
        name: seed.name,
        category: seed.category,
        unit: seed.unit,
        quantity: 0, // SIEMPRE EN 0 como pidió el usuario
        minStock: seed.minStock,
        location: seed.location,
        notes: seed.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const recipe of recipesToAdd) {
      const ref = doc(collection(db, 'recipes'));
      batch.set(ref, {
        ownerId: uid,
        name: recipe.name,
        flavor: recipe.flavor,
        category: recipe.category,
        basePounds: recipe.basePounds,
        yieldNote: recipe.yieldNote,
        instructions: recipe.instructions,
        ingredients: recipe.ingredients,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return { itemsAdded: itemsToAdd.length, recipesAdded: recipesToAdd.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedBakeryEssentials');
  }
}

/**
 * Carga el subgrupo Mesa de Postres (Deditos de Novia, Alfajores, Tres Leches y Tiramisú)
 * dentro de Recetas tradicionales. Idempotente por nombre.
 */
export async function seedMesaDePostresRecipes(
  uid: string,
  existingRecipes: Recipe[]
): Promise<{ recipesAdded: number }> {
  const existingNames = new Set(existingRecipes.map((r) => r.name.toLowerCase().trim()));
  const toAdd = MESA_DE_POSTRES_RECIPES.filter(
    (seed) => !existingNames.has(seed.name.toLowerCase().trim())
  );
  if (toAdd.length === 0) return { recipesAdded: 0 };

  try {
    const batch = writeBatch(db);
    for (const recipe of toAdd) {
      const ref = doc(collection(db, 'recipes'));
      batch.set(ref, {
        ownerId: uid,
        name: recipe.name,
        flavor: recipe.flavor,
        category: recipe.category,
        basePounds: recipe.basePounds,
        yieldNote: recipe.yieldNote,
        instructions: recipe.instructions,
        ingredients: recipe.ingredients,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { recipesAdded: toAdd.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedMesaDePostresRecipes');
  }
}

// ==========================================
// REPOSICIÓN Y CONVERSIÓN AUTOMÁTICA (LB / L → G / ML)
// ==========================================

export interface RestockBatchLine {
  sku: string;
  name: string;
  category: string;
  inventoryUnit: string;
  minStock: number;
  location: string;
  purchaseQty: number;
  purchaseUnitLabel: string;
  conversionFactor: number;
  unitPrice: number;
}

export interface RestockBatchOptions {
  supplier: string;
  purchaseDate: string;
  notes: string;
  logExpense: boolean;
  paymentMethod: PaymentMethod;
  expenseStatus: TransactionStatus;
}

export async function restockIngredientsBatch(
  uid: string,
  lines: RestockBatchLine[],
  currentItems: InventoryItem[],
  options: RestockBatchOptions
): Promise<{ updated: number; created: number; totalSpent: number }> {
  const active = lines.filter((l) => l.purchaseQty > 0 && l.conversionFactor > 0);
  if (active.length === 0) {
    throw new Error('Selecciona al menos un ingrediente con cantidad mayor a 0.');
  }

  const bySku = new Map<string, InventoryItem>();
  const byName = new Map<string, InventoryItem>();
  currentItems.forEach((it) => {
    bySku.set(it.sku.toLowerCase().trim(), it);
    byName.set(it.name.toLowerCase().trim(), it);
  });

  const dateStr = ensureValidDate(options.purchaseDate);
  const supplier = cleanText(options.supplier, FIELD_LIMITS.supermarketName) || 'Proveedor general';
  const notes = cleanText(options.notes, FIELD_LIMITS.notes);

  let updated = 0;
  let created = 0;
  let totalSpent = 0;

  try {
    const batch = writeBatch(db);

    for (const line of active) {
      const addedQty = roundQty(line.purchaseQty * line.conversionFactor);
      if (addedQty <= 0) continue;

      const lineCost = roundAmount(line.purchaseQty * Math.max(0, line.unitPrice));
      totalSpent = roundAmount(totalSpent + lineCost);

      const existing =
        bySku.get(line.sku.toLowerCase().trim()) ||
        byName.get(line.name.toLowerCase().trim()) ||
        null;

      const qtyLabel = `${Math.round(line.purchaseQty * 100) / 100} ${line.purchaseUnitLabel}`;
      const reason = cleanText(
        `Reposición: ${qtyLabel} → +${addedQty} ${line.inventoryUnit}`,
        FIELD_LIMITS.reason
      );

      if (existing) {
        const prevQty = roundQty(existing.quantity);
        const nextQty = roundQty(prevQty + addedQty);
        const delta = roundDelta(nextQty - prevQty);

        batch.update(doc(db, 'inventoryItems', existing.id), {
          quantity: nextQty,
          updatedAt: serverTimestamp(),
        });

        const movPayload: Record<string, unknown> = {
          ownerId: uid,
          itemId: existing.id,
          itemSku: cleanText(existing.sku, FIELD_LIMITS.sku),
          itemName: cleanText(existing.name, FIELD_LIMITS.name),
          type: 'entrada',
          quantityDelta: delta,
          previousQuantity: prevQty,
          newQuantity: nextQty,
          reason,
          assignedTo: supplier,
          movementDate: dateStr,
          createdAt: serverTimestamp(),
        };
        if (notes) movPayload.notes = notes;
        batch.set(doc(collection(db, 'stockMovements')), movPayload);
        updated += 1;
      } else {
        const itemRef = doc(collection(db, 'inventoryItems'));
        const sku = cleanText(line.sku, FIELD_LIMITS.sku) || 'INS-NEW';
        const name = cleanText(line.name, FIELD_LIMITS.name);
        const itemPayload: Record<string, unknown> = {
          ownerId: uid,
          sku,
          name,
          category: cleanText(line.category, FIELD_LIMITS.category) || 'Harinas y secos',
          unit: cleanText(line.inventoryUnit, FIELD_LIMITS.unit) || 'g',
          quantity: addedQty,
          minStock: roundQty(line.minStock),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (line.location) itemPayload.location = cleanText(line.location, FIELD_LIMITS.location);
        batch.set(itemRef, itemPayload);

        const movPayload: Record<string, unknown> = {
          ownerId: uid,
          itemId: itemRef.id,
          itemSku: sku,
          itemName: name,
          type: 'entrada',
          quantityDelta: addedQty,
          previousQuantity: 0,
          newQuantity: addedQty,
          reason,
          assignedTo: supplier,
          movementDate: dateStr,
          createdAt: serverTimestamp(),
        };
        if (notes) movPayload.notes = notes;
        batch.set(doc(collection(db, 'stockMovements')), movPayload);
        created += 1;
      }
    }

    if (options.logExpense && totalSpent > 0) {
      const sampleNames = active
        .slice(0, 3)
        .map((l) => l.name.split(' ')[0])
        .join(', ');
      const extraCount = active.length > 3 ? ` +${active.length - 3} más` : '';
      const txPayload: Record<string, unknown> = {
        ownerId: uid,
        type: 'gasto',
        date: dateStr,
        category: 'Compra de ingredientes',
        description: cleanText(
          `Reposición ${supplier}: ${sampleNames}${extraCount}`,
          FIELD_LIMITS.description
        ),
        amount: totalSpent,
        paymentMethod: options.paymentMethod,
        status: options.expenseStatus,
        reference: cleanText(`Reposición (${active.length})`, FIELD_LIMITS.reference),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (notes) txPayload.notes = notes;
      batch.set(doc(collection(db, 'transactions')), txPayload);
    }

    await batch.commit();
    return { updated, created, totalSpent };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'restockIngredientsBatch');
  }
}

// ==========================================
// COTIZACIONES (COSTOS DE PRODUCCIÓN + GANANCIA)
// ==========================================

export interface QuoteFormInput {
  customerName: string;
  eventDate: string;
  validUntil: string;
  recipeId?: string;
  recipeName: string;
  flavor: string;
  pounds: number;
  productionCost: number;
  extrasCost: number;
  deliveryCost: number;
  profit: number;
  totalPrice: number;
  status: QuoteStatus;
  notes: string;
  quoteLines?: QuoteLineItem[];
  indirectCostRate?: number;
  indirectCost?: number;
  marginRate?: number;
  yieldUnits?: number;
}

export async function createQuote(uid: string, input: QuoteFormInput): Promise<Quote> {
  const customerName = cleanText(input.customerName, FIELD_LIMITS.assignedTo);
  const recipeName = cleanText(input.recipeName, FIELD_LIMITS.name);
  if (!customerName) throw new Error('Ingresa el nombre del cliente.');
  if (!recipeName) throw new Error('Selecciona o escribe el bizcocho o receta a cotizar.');

  const quoteNumber = generateQuoteNumber();
  const validUntil = ensureValidDate(input.validUntil);
  const eventDate = input.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(input.eventDate) ? input.eventDate : '';
  const flavor = cleanText(input.flavor, FIELD_LIMITS.flavor) || 'Vainilla clásica';
  const pounds = Math.max(0.1, Math.min(FIELD_LIMITS.maxPounds, roundQty(input.pounds)));
  const productionCost = roundAmount(input.productionCost);
  const extrasCost = roundAmount(input.extrasCost);
  const deliveryCost = roundAmount(input.deliveryCost);
  const profit = roundAmount(input.profit);
  const totalPrice = roundAmount(input.totalPrice);
  const notes = cleanText(input.notes, FIELD_LIMITS.notes);

  const sanitizedLines: QuoteLineItem[] = (input.quoteLines || [])
    .filter((l) => l.name.trim().length > 0)
    .slice(0, 40)
    .map((l) => {
      const qty = Math.max(0, roundQty(l.quantity));
      const pkgSize =
        typeof l.packageSize === 'number' && Number.isFinite(l.packageSize) && l.packageSize > 0
          ? Math.round(l.packageSize * 10000) / 10000
          : undefined;
      const pkgPrice =
        typeof l.packagePrice === 'number' && Number.isFinite(l.packagePrice) && l.packagePrice >= 0
          ? Math.round(l.packagePrice * 10000) / 10000
          : undefined;
      const rawUnitCost =
        pkgSize && pkgPrice !== undefined
          ? pkgPrice / pkgSize
          : Math.max(0, Number.isFinite(l.unitCost) ? l.unitCost : 0);
      const unitCost = Math.round(rawUnitCost * 10000) / 10000;
      const item: QuoteLineItem = {
        code: cleanText(l.code, FIELD_LIMITS.sku),
        name: cleanText(l.name, FIELD_LIMITS.name),
        unit: cleanText(l.unit, FIELD_LIMITS.unit) || 'und',
        quantity: qty,
        unitCost,
        lineTotal: roundAmount(qty * rawUnitCost),
      };
      if (pkgSize !== undefined) item.packageSize = pkgSize;
      if (pkgPrice !== undefined) item.packagePrice = pkgPrice;
      return item;
    });

  const ref = doc(collection(db, 'quotes'));
  const payload: Record<string, unknown> = {
    ownerId: uid,
    quoteNumber,
    customerName,
    validUntil,
    recipeName,
    flavor,
    pounds,
    productionCost,
    extrasCost,
    deliveryCost,
    profit,
    totalPrice,
    status: input.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (eventDate) payload.eventDate = eventDate;
  if (input.recipeId && /^[a-zA-Z0-9_-]{1,128}$/.test(input.recipeId)) {
    payload.recipeId = input.recipeId;
  }
  if (notes) payload.notes = notes;
  if (sanitizedLines.length > 0) payload.quoteLines = sanitizedLines;
  if (typeof input.indirectCostRate === 'number' && Number.isFinite(input.indirectCostRate)) {
    payload.indirectCostRate = Math.max(0, Math.min(200, Math.round(input.indirectCostRate * 100) / 100));
  }
  if (typeof input.indirectCost === 'number' && Number.isFinite(input.indirectCost)) {
    payload.indirectCost = Math.max(0, roundAmount(input.indirectCost));
  }
  if (typeof input.marginRate === 'number' && Number.isFinite(input.marginRate)) {
    payload.marginRate = Math.max(0, Math.min(1000, Math.round(input.marginRate * 100) / 100));
  }
  if (typeof input.yieldUnits === 'number' && Number.isFinite(input.yieldUnits) && input.yieldUnits > 0) {
    payload.yieldUnits = Math.max(0, Math.min(100000, Math.round(input.yieldUnits * 100) / 100));
  }

  try {
    await setDoc(ref, payload);
    return {
      id: ref.id,
      ownerId: uid,
      quoteNumber,
      customerName,
      eventDate: eventDate || undefined,
      validUntil,
      recipeId: (payload.recipeId as string) || undefined,
      recipeName,
      flavor,
      pounds,
      productionCost,
      extrasCost,
      deliveryCost,
      profit,
      totalPrice,
      status: input.status,
      notes: notes || undefined,
      quoteLines: sanitizedLines.length > 0 ? sanitizedLines : undefined,
      indirectCostRate: payload.indirectCostRate as number | undefined,
      indirectCost: payload.indirectCost as number | undefined,
      marginRate: payload.marginRate as number | undefined,
      yieldUnits: payload.yieldUnits as number | undefined,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'quotes');
  }
}

export async function updateQuoteStatus(quoteId: string, status: QuoteStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'quotes', quoteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `quotes/${quoteId}`);
  }
}

/**
 * Syncs modified recipe ingredients into the internal cost breakdown of saved
 * quotes linked via `recipeId`, without altering the client-facing `totalPrice`,
 * `deliveryCost`, or `status`.
 */
export async function syncInternalQuotesFromRecipe(
  recipeId: string,
  recipeInput: RecipeFormInput,
  currentQuotes: Quote[],
  ingredientPrices: IngredientPrice[]
): Promise<number> {
  const linkedQuotes = currentQuotes.filter(
    (q) => q.recipeId === recipeId && q.status !== 'convertida' && q.status !== 'rechazada'
  );
  if (linkedQuotes.length === 0) return 0;

  const ingredients = sanitizeIngredients(recipeInput.ingredients);
  if (ingredients.length === 0) return 0;

  const basePounds = Math.max(0.1, Math.min(100, roundQty(recipeInput.basePounds)));
  const flavor = cleanText(recipeInput.flavor, FIELD_LIMITS.flavor) || 'Vainilla clásica';

  const priceIndex = buildPriceIndex(ingredientPrices);

  const defaultPkgSize = (unit: string): number => {
    const u = unit.toLowerCase().trim();
    if (u === 'und' || u === 'unidad' || u === 'oz' || u === 'hoja') return 1;
    if (u === 'l' || u === 'litro' || u === 'kg') return 1000;
    return 454;
  };

  try {
    const batch = writeBatch(db);
    for (const q of linkedQuotes) {
      const ratio = basePounds > 0 ? q.pounds / basePounds : 1;
      const prevBySku = new Map<string, QuoteLineItem>();
      const prevByName = new Map<string, QuoteLineItem>();
      for (const old of q.quoteLines || []) {
        if (old.code) prevBySku.set(old.code.toLowerCase().trim(), old);
        if (old.name) prevByName.set(normalizeIngredientName(old.name), old);
      }

      let ingredientsRawSum = 0;
      const nextLines: QuoteLineItem[] = ingredients.slice(0, 40).map((ing) => {
        const unitLabel = ing.unit === 'unidad' ? 'und' : ing.unit;
        const scaledQty = roundQty(ing.quantityPerBase * ratio);
        const skuKey = ing.sku.toLowerCase().trim();
        const nameKey = normalizeIngredientName(ing.name);
        const prevLine = (skuKey && prevBySku.get(skuKey)) || prevByName.get(nameKey);
        const bestStore = resolveBestPrice(priceIndex, ing.sku, ing.name);

        const pkgSize =
          prevLine && typeof prevLine.packageSize === 'number' && prevLine.packageSize > 0
            ? Math.round(prevLine.packageSize * 10000) / 10000
            : bestStore && bestStore.conversionFactor > 0
              ? bestStore.conversionFactor
              : defaultPkgSize(unitLabel);
        const pkgPrice =
          prevLine && typeof prevLine.packagePrice === 'number' && prevLine.packagePrice > 0
            ? Math.round(prevLine.packagePrice * 10000) / 10000
            : bestStore
              ? bestStore.unitPrice
              : 0;

        const rawUnitCost = pkgSize > 0 ? pkgPrice / pkgSize : 0;
        const rawLineTotal = scaledQty * rawUnitCost;
        ingredientsRawSum += rawLineTotal;

        return {
          code: cleanText(ing.sku, FIELD_LIMITS.sku),
          name: cleanText(ing.name, FIELD_LIMITS.name),
          unit: cleanText(unitLabel, FIELD_LIMITS.unit) || 'und',
          packageSize: pkgSize,
          quantity: scaledQty,
          packagePrice: pkgPrice,
          unitCost: Math.round(rawUnitCost * 10000) / 10000,
          lineTotal: roundAmount(rawLineTotal),
        };
      });

      const indirectRate = typeof q.indirectCostRate === 'number' ? q.indirectCostRate : 20;
      const indirectCostRaw = ingredientsRawSum * (indirectRate / 100);
      const indirectCost = Math.max(0, roundAmount(indirectCostRaw));
      const productionCost = Math.max(0, roundAmount(ingredientsRawSum + indirectCostRaw));
      const itemPrice = Math.max(0, q.totalPrice - q.deliveryCost);
      const profit = Math.max(0, roundAmount(itemPrice - productionCost));

      batch.update(doc(db, 'quotes', q.id), {
        quoteLines: nextLines,
        productionCost,
        indirectCost,
        profit,
        flavor,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return linkedQuotes.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'quotes');
  }
}

export async function deleteQuote(quoteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'quotes', quoteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `quotes/${quoteId}`);
  }
}

// ==========================================
// SUPERMERCADOS Y PRECIOS POR SUPERMERCADO
// ==========================================

export async function createSupermarket(
  uid: string,
  nameRaw: string,
  existing: Supermarket[]
): Promise<Supermarket> {
  const name = cleanText(nameRaw, FIELD_LIMITS.supermarketName);
  if (!name) throw new Error('Escribe el nombre del supermercado o proveedor.');

  const found = existing.find((s) => s.name.toLowerCase().trim() === name.toLowerCase().trim());
  if (found) return found;

  const ref = doc(collection(db, 'supermarkets'));
  try {
    await setDoc(ref, {
      ownerId: uid,
      name,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: ref.id,
      ownerId: uid,
      name,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'supermarkets');
  }
}

export async function deleteSupermarket(supermarketId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'supermarkets', supermarketId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `supermarkets/${supermarketId}`);
  }
}

export interface IngredientPriceInput {
  sku: string;
  itemName: string;
  supermarketName: string;
  purchaseUnitLabel: string;
  conversionFactor: number;
  unitPrice: number;
}

export async function upsertIngredientPrice(
  uid: string,
  input: IngredientPriceInput,
  existingPrices: IngredientPrice[]
): Promise<void> {
  const sku = cleanText(input.sku, FIELD_LIMITS.sku);
  const itemName = cleanText(input.itemName, FIELD_LIMITS.name);
  const supermarketName = cleanText(input.supermarketName, FIELD_LIMITS.supermarketName);
  const purchaseUnitLabel = cleanText(input.purchaseUnitLabel, FIELD_LIMITS.purchaseUnitLabel) || 'unidad';
  const conversionFactor = input.conversionFactor > 0 ? Math.min(1000000, roundQty(input.conversionFactor)) : 1;
  const unitPrice = roundAmount(Math.max(0, input.unitPrice));

  if (!sku || !itemName) throw new Error('Producto inválido para guardar precio.');
  if (!supermarketName) throw new Error('Selecciona o agrega un supermercado antes de guardar el precio.');

  const match = findStorePrice(existingPrices, sku, itemName, supermarketName);

  try {
    if (match) {
      await updateDoc(doc(db, 'ingredientPrices', match.id), {
        sku,
        itemName,
        supermarketName,
        purchaseUnitLabel,
        conversionFactor,
        unitPrice,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(collection(db, 'ingredientPrices')), {
        ownerId: uid,
        sku,
        itemName,
        supermarketName,
        purchaseUnitLabel,
        conversionFactor,
        unitPrice,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, match ? OperationType.UPDATE : OperationType.CREATE, 'ingredientPrices');
  }
}

export async function deleteIngredientPrice(priceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ingredientPrices', priceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `ingredientPrices/${priceId}`);
  }
}

export async function saveRestockPricesBatch(
  uid: string,
  lines: RestockBatchLine[],
  supermarketNameRaw: string,
  existingPrices: IngredientPrice[],
  existingSupermarkets: Supermarket[]
): Promise<void> {
  const supermarketName = cleanText(supermarketNameRaw, FIELD_LIMITS.supermarketName);
  if (!supermarketName) return;

  const pricedLines = lines.filter((l) => l.unitPrice > 0 && l.conversionFactor > 0);
  if (pricedLines.length === 0) return;

  try {
    const batch = writeBatch(db);

    const hasStore = existingSupermarkets.some(
      (s) => s.name.toLowerCase().trim() === supermarketName.toLowerCase().trim()
    );
    if (!hasStore) {
      batch.set(doc(collection(db, 'supermarkets')), {
        ownerId: uid,
        name: supermarketName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const line of pricedLines.slice(0, 80)) {
      const sku = cleanText(line.sku, FIELD_LIMITS.sku) || 'INS-NEW';
      const itemName = cleanText(line.name, FIELD_LIMITS.name);
      const purchaseUnitLabel = cleanText(line.purchaseUnitLabel, FIELD_LIMITS.purchaseUnitLabel) || 'unidad';
      const conversionFactor = Math.min(1000000, Math.max(0.01, roundQty(line.conversionFactor)));
      const unitPrice = roundAmount(line.unitPrice);

      const match = findStorePrice(existingPrices, sku, itemName, supermarketName);

      if (match) {
        batch.update(doc(db, 'ingredientPrices', match.id), {
          sku,
          itemName,
          supermarketName,
          purchaseUnitLabel,
          conversionFactor,
          unitPrice,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(collection(db, 'ingredientPrices')), {
          ownerId: uid,
          sku,
          itemName,
          supermarketName,
          purchaseUnitLabel,
          conversionFactor,
          unitPrice,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'ingredientPrices/batch');
  }
}

export interface MultiSheetImportPayload {
  inventoryRows: MappedInventoryRow[];
  priceRows: IngredientPriceInput[];
  costRows: CostTierImportRow[];
  supermarkets: string[];
}

export async function importMultiSheetWorkbook(
  uid: string,
  payload: MultiSheetImportPayload,
  existingItems: InventoryItem[],
  existingRecipes: Recipe[],
  existingPrices: IngredientPrice[],
  existingSupermarkets: Supermarket[]
): Promise<{
  itemsCreated: number;
  itemsUpdated: number;
  pricesSaved: number;
  recipesUpdated: number;
  tiersApplied: number;
  supermarketsAdded: number;
}> {
  let itemsCreated = 0;
  let itemsUpdated = 0;
  let pricesSaved = 0;
  let supermarketsAdded = 0;

  // 1. Add missing supermarkets
  const storeNames = new Set(existingSupermarkets.map((s) => s.name.toLowerCase().trim()));
  const newStores: string[] = [];
  for (const raw of payload.supermarkets) {
    const clean = cleanText(raw, FIELD_LIMITS.supermarketName);
    if (clean && !storeNames.has(clean.toLowerCase())) {
      storeNames.add(clean.toLowerCase());
      newStores.push(clean);
    }
  }
  if (newStores.length > 0) {
    try {
      const batch = writeBatch(db);
      for (const sName of newStores.slice(0, 50)) {
        batch.set(doc(collection(db, 'supermarkets')), {
          ownerId: uid,
          name: sName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        supermarketsAdded += 1;
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'supermarkets/import');
    }
  }

  // 2. Import inventory items (sumar mode preserves existing quantities if any)
  if (payload.inventoryRows.length > 0) {
    const invRes = await importInventoryBatch(uid, payload.inventoryRows, existingItems, 'reemplazar');
    itemsCreated = invRes.created;
    itemsUpdated = invRes.updated;
  }

  // 3. Save ingredient prices by supermarket
  if (payload.priceRows.length > 0) {
    const maxRows = payload.priceRows.slice(0, 200);
    const chunkSize = 80;
    try {
      for (let i = 0; i < maxRows.length; i += chunkSize) {
        const slice = maxRows.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const pRow of slice) {
          const sku = cleanText(pRow.sku, FIELD_LIMITS.sku);
          const itemName = cleanText(pRow.itemName, FIELD_LIMITS.name);
          const supermarketName = cleanText(pRow.supermarketName, FIELD_LIMITS.supermarketName) || 'General';
          const purchaseUnitLabel = cleanText(pRow.purchaseUnitLabel, FIELD_LIMITS.purchaseUnitLabel) || 'unidad';
          const conversionFactor = pRow.conversionFactor > 0 ? Math.min(1000000, roundQty(pRow.conversionFactor)) : 1;
          const unitPrice = roundAmount(Math.max(0, pRow.unitPrice));
          if (!sku || !itemName || unitPrice <= 0) continue;

          const existing = existingPrices.find(
            (x) =>
              x.sku.toLowerCase().trim() === sku.toLowerCase().trim() &&
              x.supermarketName.toLowerCase().trim() === supermarketName.toLowerCase().trim()
          );

          if (existing) {
            batch.update(doc(db, 'ingredientPrices', existing.id), {
              sku,
              itemName,
              supermarketName,
              purchaseUnitLabel,
              conversionFactor,
              unitPrice,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(doc(collection(db, 'ingredientPrices')), {
              ownerId: uid,
              sku,
              itemName,
              supermarketName,
              purchaseUnitLabel,
              conversionFactor,
              unitPrice,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          pricesSaved += 1;
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'ingredientPrices/import');
    }
  }

  // 4. Import recipe cost tiers
  let recipesUpdated = 0;
  let tiersApplied = 0;
  if (payload.costRows.length > 0 && existingRecipes.length > 0) {
    const costRes = await importCostTiersToRecipes(payload.costRows, existingRecipes);
    recipesUpdated = costRes.recipesUpdated;
    tiersApplied = costRes.tiersApplied;
  }

  return {
    itemsCreated,
    itemsUpdated,
    pricesSaved,
    recipesUpdated,
    tiersApplied,
    supermarketsAdded,
  };
}


