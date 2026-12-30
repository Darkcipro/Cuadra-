import type { Timestamp } from 'firebase/firestore';

export type CurrencyCode = 'DOP' | 'USD' | 'COP' | 'MXN' | 'EUR' | 'PEN' | 'ARS' | 'CLP' | 'BRL';

export type MovementType = 'entrada' | 'salida' | 'ajuste';

export type TransactionType = 'ingreso' | 'gasto';

export type PaymentMethod = 'efectivo' | 'transferencia' | 'tarjeta' | 'credito' | 'otro';

export type TransactionStatus = 'pagado' | 'pendiente';

export type AppView =
  | 'resumen'
  | 'produccion'
  | 'recetas'
  | 'cotizaciones'
  | 'inventario'
  | 'reposicion'
  | 'movimientos'
  | 'contabilidad'
  | 'excel'
  | 'configuracion';

export interface BusinessProfile {
  ownerId: string;
  businessName: string;
  currency: CurrencyCode;
  defaultMinStock: number;
  logoDataUrl?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface InventoryItem {
  id: string;
  ownerId: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  minStock: number;
  location?: string;
  notes?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StockMovement {
  id: string;
  ownerId: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  type: MovementType;
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  assignedTo?: string;
  notes?: string;
  movementDate: string; // YYYY-MM-DD
  createdAt: Timestamp | null;
}

export interface RecipeIngredient {
  sku: string;
  name: string;
  quantityPerBase: number;
  unit: string;
}

export interface PriceTier {
  pounds: number;
  cost: number;
  price: number;
}

export type ProductionPaymentStatus = 'pagado' | 'pendiente' | 'no_facturado';

export interface Recipe {
  id: string;
  ownerId: string;
  name: string;
  flavor: string;
  category: string;
  basePounds: number;
  yieldNote?: string;
  instructions?: string;
  ingredients: RecipeIngredient[];
  priceTiers?: PriceTier[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ProductionBatch {
  id: string;
  ownerId: string;
  recipeId: string;
  recipeName: string;
  flavor: string;
  pounds: number;
  ingredientCount: number;
  costPerLb: number;
  totalCost: number;
  profit?: number;
  salePrice?: number;
  paymentStatus?: ProductionPaymentStatus;
  invoiceNumber?: string;
  customerOrOrder?: string;
  notes?: string;
  productionDate: string; // YYYY-MM-DD
  createdAt: Timestamp | null;
}

export const STANDARD_POUND_TIERS: { pounds: number; label: string }[] = [
  { pounds: 0.25, label: '1/4 lb' },
  { pounds: 0.5, label: '1/2 lb' },
  { pounds: 0.75, label: '3/4 lb' },
  { pounds: 1, label: '1 lb' },
  { pounds: 1.5, label: '1 1/2 lb' },
  { pounds: 2, label: '2 lb' },
];

export type QuoteStatus = 'borrador' | 'enviada' | 'aprobada' | 'rechazada' | 'convertida';

export interface QuoteLineItem {
  code: string;
  name: string;
  unit: string;
  packageSize?: number; // Equivalencia de compra (ej. 454 g/ml para 1 lb, 1000 para 1 L/kg, 1 para unidad)
  quantity: number;
  packagePrice?: number; // Precio por la unidad de compra (ej. Precio x lb)
  unitCost: number; // Costo Unitario = packagePrice / packageSize
  lineTotal: number; // Costo en Receta = quantity * (packagePrice / packageSize)
}

export interface Quote {
  id: string;
  ownerId: string;
  quoteNumber: string;
  customerName: string;
  eventDate?: string;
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
  notes?: string;
  quoteLines?: QuoteLineItem[];
  indirectCostRate?: number;
  indirectCost?: number;
  marginRate?: number;
  yieldUnits?: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  borrador: 'Borrador',
  enviada: 'Enviada',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
  convertida: 'Facturada',
};

export interface Transaction {
  id: string;
  ownerId: string;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  category: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  status: TransactionStatus;
  reference?: string;
  notes?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Supermarket {
  id: string;
  ownerId: string;
  name: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface IngredientPrice {
  id: string;
  ownerId: string;
  sku: string;
  itemName: string;
  supermarketName: string;
  purchaseUnitLabel: string;
  conversionFactor: number;
  unitPrice: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export const FIELD_LIMITS = {
  id: 128,
  businessName: 80,
  supermarketName: 80,
  purchaseUnitLabel: 32,
  sku: 40,
  name: 120,
  flavor: 60,
  category: 60,
  unit: 24,
  location: 80,
  notes: 400,
  yieldNote: 120,
  instructions: 800,
  reason: 120,
  assignedTo: 100,
  description: 160,
  reference: 60,
  maxIngredientsPerRecipe: 30,
  maxStockValue: 100000000,
  maxDefaultMinStock: 1000000,
  maxAmount: 1000000000000,
  maxPounds: 500,
} as const;

export const CURRENCY_OPTIONS: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: 'DOP', label: 'Peso dominicano (DOP · RD$)', symbol: 'RD$' },
  { code: 'USD', label: 'Dólar estadounidense (USD)', symbol: '$' },
  { code: 'COP', label: 'Peso colombiano (COP)', symbol: '$' },
  { code: 'MXN', label: 'Peso mexicano (MXN)', symbol: '$' },
  { code: 'EUR', label: 'Euro (EUR)', symbol: '€' },
  { code: 'PEN', label: 'Sol peruano (PEN)', symbol: 'S/' },
  { code: 'ARS', label: 'Peso argentino (ARS)', symbol: '$' },
  { code: 'CLP', label: 'Peso chileno (CLP)', symbol: '$' },
  { code: 'BRL', label: 'Real brasileño (BRL)', symbol: 'R$' },
];

export const UNIT_SUGGESTIONS = [
  'g',
  'ml',
  'unidad',
  'lb',
  'kg',
  'oz',
  'litro',
  'paquete',
  'caja',
  'rollo',
  'docena',
];

export const INVENTORY_CATEGORIES = [
  'Harinas y secos',
  'Azúcares y lácteos',
  'Grasas y huevos',
  'Saborizantes y chocolates',
  'Leudantes y aditivos',
  'Rellenos y coberturas',
  'Empaques y descartables',
  'Otros insumos',
];

export const RECIPE_CATEGORIES = [
  'Bizcochos',
  'Tres Leches y húmedos',
  'Mesa de Postres',
  'Cupcakes',
  'Galletas y brownies',
  'Postres fríos',
  'Rellenos y cremas',
];

export const INCOME_CATEGORIES = [
  'Venta de bizcochos por libra',
  'Pedidos personalizados',
  'Mesa dulce y eventos',
  'Cupcakes y postres',
  'Cobro de abono / saldo',
  'Otros ingresos',
];

export const EXPENSE_CATEGORIES = [
  'Gastos por libra (producción)',
  'Compra de ingredientes',
  'Empaques y descartables',
  'Gas y electricidad (horno)',
  'Arriendo / Local',
  'Ayudante / Nómina',
  'Domicilios y envíos',
  'Mantenimiento de equipos',
  'Marketing y redes',
  'Otros gastos',
];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  credito: 'Crédito / Fiado',
  otro: 'Otro',
};

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  entrada: 'Entrada (+)',
  salida: 'Salida (−)',
  ajuste: 'Ajuste',
};

export const REASON_SUGGESTIONS: Record<MovementType, string[]> = {
  entrada: ['Compra de ingredientes', 'Reposición de empaques', 'Inventario inicial', 'Devolución'],
  salida: ['Producción de bizcocho', 'Asignación a pedido', 'Merma o prueba', 'Uso interno'],
  ajuste: ['Conteo físico en despensa', 'Corrección de diferencia', 'Reubicación'],
};
