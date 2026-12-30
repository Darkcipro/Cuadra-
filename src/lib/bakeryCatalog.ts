import type { RecipeIngredient } from '../types';

export interface BakeryEssentialSeed {
  sku: string;
  name: string;
  category: string;
  unit: string;
  minStock: number;
  location: string;
  notes: string;
}

export interface TraditionalRecipeSeed {
  name: string;
  flavor: string;
  category: string;
  basePounds: number;
  yieldNote: string;
  instructions: string;
  ingredients: RecipeIngredient[];
}

export interface FlavorAddition {
  id: string;
  label: string;
  sku: string;
  name: string;
  quantityPerLb: number;
  unit: string;
  note: string;
}

/**
 * 39 componentes esenciales de una repostería pequeña.
 * Todos se crean con stock inicial = 0 para que el negocio cargue sus existencias reales.
 */
export const BAKERY_ESSENTIAL_ITEMS: BakeryEssentialSeed[] = [
  // Harinas y secos
  { sku: 'HAR-001', name: 'Harina de trigo todo uso', category: 'Harinas y secos', unit: 'g', minStock: 2270, location: 'Despensa seca', notes: 'Ref: 1 lb = 454 g' },
  { sku: 'HAR-002', name: 'Harina pastelera / repostería', category: 'Harinas y secos', unit: 'g', minStock: 2270, location: 'Despensa seca', notes: 'Ideal para bizcochos esponjosos (1 lb = 454 g)' },
  { sku: 'HAR-003', name: 'Fécula de maíz (Maicena)', category: 'Harinas y secos', unit: 'g', minStock: 454, location: 'Despensa seca', notes: 'Suaviza la miga y espesa rellenos' },
  { sku: 'HAR-004', name: 'Avena en hojuelas', category: 'Harinas y secos', unit: 'g', minStock: 454, location: 'Despensa seca', notes: 'Galletas y panes artesanales' },

  // Azúcares y lácteos
  { sku: 'AZU-001', name: 'Azúcar blanca refinada', category: 'Azúcares y lácteos', unit: 'g', minStock: 2270, location: 'Despensa seca', notes: 'Ref: 1 lb = 454 g' },
  { sku: 'AZU-002', name: 'Azúcar glas / pulverizada', category: 'Azúcares y lácteos', unit: 'g', minStock: 908, location: 'Despensa seca', notes: 'Suspiros, glaseados y frosting' },
  { sku: 'AZU-003', name: 'Azúcar morena', category: 'Azúcares y lácteos', unit: 'g', minStock: 908, location: 'Despensa seca', notes: 'Zanahoria, galletas y bizcochos húmedos' },
  { sku: 'LAC-001', name: 'Leche líquida entera', category: 'Azúcares y lácteos', unit: 'ml', minStock: 1000, location: 'Nevera', notes: 'Ref: 1 L = 1000 ml' },
  { sku: 'LAC-002', name: 'Leche condensada', category: 'Azúcares y lácteos', unit: 'g', minStock: 790, location: 'Despensa', notes: '1 lata típica ≈ 395 g' },
  { sku: 'LAC-003', name: 'Leche evaporada', category: 'Azúcares y lácteos', unit: 'ml', minStock: 750, location: 'Despensa', notes: '1 lata típica ≈ 370 ml' },
  { sku: 'LAC-004', name: 'Crema de leche / nata para batir', category: 'Azúcares y lácteos', unit: 'ml', minStock: 1000, location: 'Nevera', notes: 'Tres leches, ganache y chantilly' },
  { sku: 'LAC-005', name: 'Queso crema', category: 'Azúcares y lácteos', unit: 'g', minStock: 454, location: 'Nevera', notes: 'Cobertura de Red Velvet y Zanahoria' },

  // Grasas y huevos
  { sku: 'GRA-001', name: 'Mantequilla sin sal', category: 'Grasas y huevos', unit: 'g', minStock: 908, location: 'Nevera', notes: 'Base libra por libra (1 lb = 454 g)' },
  { sku: 'GRA-002', name: 'Margarina de repostería', category: 'Grasas y huevos', unit: 'g', minStock: 908, location: 'Despensa fresca', notes: 'Alternativa económica a mantequilla' },
  { sku: 'GRA-003', name: 'Aceite vegetal neutro', category: 'Grasas y huevos', unit: 'ml', minStock: 1000, location: 'Despensa', notes: 'Bizcocho chocolate, zanahoria y red velvet' },
  { sku: 'HUE-001', name: 'Huevos frescos', category: 'Grasas y huevos', unit: 'unidad', minStock: 30, location: 'Nevera', notes: 'Control por unidad (1 cartón = 30)' },

  // Saborizantes y chocolates
  { sku: 'CHO-001', name: 'Cacao en polvo sin azúcar', category: 'Saborizantes y chocolates', unit: 'g', minStock: 454, location: 'Despensa seca', notes: 'Bizcochos de chocolate y marmoleado' },
  { sku: 'CHO-002', name: 'Chocolate cobertura semiamargo', category: 'Saborizantes y chocolates', unit: 'g', minStock: 500, location: 'Despensa fresca', notes: 'Ganache y baños' },
  { sku: 'CHO-003', name: 'Chispas de chocolate', category: 'Saborizantes y chocolates', unit: 'g', minStock: 454, location: 'Despensa fresca', notes: 'Agregado opcional o galletas' },
  { sku: 'SAB-001', name: 'Esencia de vainilla', category: 'Saborizantes y chocolates', unit: 'ml', minStock: 120, location: 'Estante esencias', notes: 'Base aromática tradicional' },
  { sku: 'SAB-002', name: 'Esencia de almendra', category: 'Saborizantes y chocolates', unit: 'ml', minStock: 60, location: 'Estante esencias', notes: 'Variante clásica de bizcocho' },
  { sku: 'SAB-003', name: 'Ralladura de limón o naranja', category: 'Saborizantes y chocolates', unit: 'g', minStock: 50, location: 'Nevera', notes: 'Aromatizante cítrico natural' },
  { sku: 'SAB-004', name: 'Canela en polvo', category: 'Saborizantes y chocolates', unit: 'g', minStock: 50, location: 'Estante especias', notes: 'Tres leches y zanahoria' },
  { sku: 'SAB-005', name: 'Café instantáneo', category: 'Saborizantes y chocolates', unit: 'g', minStock: 100, location: 'Despensa seca', notes: 'Potencia el cacao o sabor moka' },
  { sku: 'SAB-006', name: 'Coco rallado', category: 'Saborizantes y chocolates', unit: 'g', minStock: 250, location: 'Despensa seca', notes: 'Variante sabor coco y decoración' },
  { sku: 'SAB-007', name: 'Zanahoria rallada fresca', category: 'Saborizantes y chocolates', unit: 'g', minStock: 454, location: 'Nevera', notes: 'Base bizcocho de zanahoria' },

  // Leudantes y aditivos
  { sku: 'LEU-001', name: 'Polvo de hornear', category: 'Leudantes y aditivos', unit: 'g', minStock: 200, location: 'Estante secos', notes: '1 cucharada ≈ 12 g' },
  { sku: 'LEU-002', name: 'Bicarbonato de sodio', category: 'Leudantes y aditivos', unit: 'g', minStock: 100, location: 'Estante secos', notes: 'Chocolate, zanahoria y red velvet' },
  { sku: 'LEU-003', name: 'Sal fina', category: 'Leudantes y aditivos', unit: 'g', minStock: 250, location: 'Estante secos', notes: 'Realza el dulzor en cada batido' },
  { sku: 'LEU-004', name: 'Vinagre blanco', category: 'Leudantes y aditivos', unit: 'ml', minStock: 250, location: 'Despensa', notes: 'Activador para Red Velvet / suero' },
  { sku: 'LEU-005', name: 'Colorante vegetal rojo', category: 'Leudantes y aditivos', unit: 'ml', minStock: 30, location: 'Estante colores', notes: 'Bizcocho Red Velvet' },

  // Rellenos y coberturas
  { sku: 'REL-001', name: 'Dulce de leche / arequipe', category: 'Rellenos y coberturas', unit: 'g', minStock: 500, location: 'Despensa / Nevera', notes: 'Relleno tradicional por libra' },
  { sku: 'REL-002', name: 'Mermelada de frutas (fresa/piña/guayaba)', category: 'Rellenos y coberturas', unit: 'g', minStock: 500, location: 'Nevera', notes: 'Relleno tradicional dominicano/latino' },
  { sku: 'REL-003', name: 'Crema chantilly / frosting base', category: 'Rellenos y coberturas', unit: 'g', minStock: 500, location: 'Nevera', notes: 'Cobertura decorativa' },
  { sku: 'REL-004', name: 'Claras para suspiro / merengue', category: 'Rellenos y coberturas', unit: 'ml', minStock: 250, location: 'Nevera', notes: 'Cobertura clásica de suspiro' },
  { sku: 'REL-005', name: 'Nueces o almendras picadas', category: 'Rellenos y coberturas', unit: 'g', minStock: 250, location: 'Despensa seca', notes: 'Zanahoria y toppings' },

  // Empaques y descartables
  { sku: 'EMP-001', name: 'Base de cartón para bizcocho', category: 'Empaques y descartables', unit: 'unidad', minStock: 10, location: 'Área empaque', notes: '1 unidad por pedido' },
  { sku: 'EMP-002', name: 'Caja para bizcocho 1 lb', category: 'Empaques y descartables', unit: 'unidad', minStock: 10, location: 'Área empaque', notes: '1 unidad por entrega' },
  { sku: 'EMP-003', name: 'Papel encerado / horneo', category: 'Empaques y descartables', unit: 'unidad', minStock: 20, location: 'Área empaque', notes: 'Hojas cortadas para molde' },
];

/**
 * 6 recetas tradicionales calibradas para 1 lb base.
 * Al producir 0.5 lb, 1 lb, 2 lb, 3 lb, etc., se escala y descuenta automáticamente.
 */
export const TRADITIONAL_RECIPES_1LB: TraditionalRecipeSeed[] = [
  {
    name: 'Bizcocho Tradicional de Vainilla',
    flavor: 'Vainilla clásica',
    category: 'Bizcochos',
    basePounds: 1,
    yieldNote: 'Fórmula clásica 1 lb (454 g) · Molde 8"–9" / 12–16 porciones',
    instructions:
      'Cremar mantequilla y azúcar hasta blanquear, agregar huevos uno a uno con vainilla, alternar harina cernida (con polvo de hornear y sal) con la leche. Hornear a 175 °C (350 °F) por 40–45 min.',
    ingredients: [
      { sku: 'HAR-002', name: 'Harina pastelera / repostería', quantityPerBase: 454, unit: 'g' },
      { sku: 'AZU-001', name: 'Azúcar blanca refinada', quantityPerBase: 454, unit: 'g' },
      { sku: 'GRA-001', name: 'Mantequilla sin sal', quantityPerBase: 454, unit: 'g' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 8, unit: 'unidad' },
      { sku: 'LAC-001', name: 'Leche líquida entera', quantityPerBase: 120, unit: 'ml' },
      { sku: 'LEU-001', name: 'Polvo de hornear', quantityPerBase: 15, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 15, unit: 'ml' },
      { sku: 'LEU-003', name: 'Sal fina', quantityPerBase: 3, unit: 'g' },
      { sku: 'EMP-001', name: 'Base de cartón para bizcocho', quantityPerBase: 1, unit: 'unidad' },
      { sku: 'EMP-002', name: 'Caja para bizcocho 1 lb', quantityPerBase: 1, unit: 'unidad' },
    ],
  },
  {
    name: 'Bizcocho de Chocolate Húmedo',
    flavor: 'Chocolate',
    category: 'Bizcochos',
    basePounds: 1,
    yieldNote: 'Base húmeda 1 lb · Molde 8"–9" / 12–16 porciones',
    instructions:
      'Mezclar secos (harina, cacao, azúcar, polvo, bicarbonato y sal). Integrar huevos, mantequilla derretida, aceite, leche, vainilla y café disuelto. Hornear a 175 °C por 40–45 min.',
    ingredients: [
      { sku: 'HAR-001', name: 'Harina de trigo todo uso', quantityPerBase: 380, unit: 'g' },
      { sku: 'CHO-001', name: 'Cacao en polvo sin azúcar', quantityPerBase: 74, unit: 'g' },
      { sku: 'AZU-001', name: 'Azúcar blanca refinada', quantityPerBase: 454, unit: 'g' },
      { sku: 'GRA-001', name: 'Mantequilla sin sal', quantityPerBase: 227, unit: 'g' },
      { sku: 'GRA-003', name: 'Aceite vegetal neutro', quantityPerBase: 180, unit: 'ml' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 6, unit: 'unidad' },
      { sku: 'LAC-001', name: 'Leche líquida entera', quantityPerBase: 240, unit: 'ml' },
      { sku: 'SAB-005', name: 'Café instantáneo', quantityPerBase: 8, unit: 'g' },
      { sku: 'LEU-001', name: 'Polvo de hornear', quantityPerBase: 12, unit: 'g' },
      { sku: 'LEU-002', name: 'Bicarbonato de sodio', quantityPerBase: 6, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 10, unit: 'ml' },
      { sku: 'LEU-003', name: 'Sal fina', quantityPerBase: 3, unit: 'g' },
    ],
  },
  {
    name: 'Bizcocho Marmoleado (Vainilla y Chocolate)',
    flavor: 'Marmoleado',
    category: 'Bizcochos',
    basePounds: 1,
    yieldNote: 'Combinado 1 lb · Molde 8"–9" / 12–16 porciones',
    instructions:
      'Preparar el batido base de vainilla, separar 1/3 y mezclar con el cacao diluido en un chorrito de leche. Verter alternando en el molde y marmolear con palillo.',
    ingredients: [
      { sku: 'HAR-002', name: 'Harina pastelera / repostería', quantityPerBase: 454, unit: 'g' },
      { sku: 'AZU-001', name: 'Azúcar blanca refinada', quantityPerBase: 454, unit: 'g' },
      { sku: 'GRA-001', name: 'Mantequilla sin sal', quantityPerBase: 400, unit: 'g' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 8, unit: 'unidad' },
      { sku: 'LAC-001', name: 'Leche líquida entera', quantityPerBase: 150, unit: 'ml' },
      { sku: 'CHO-001', name: 'Cacao en polvo sin azúcar', quantityPerBase: 45, unit: 'g' },
      { sku: 'LEU-001', name: 'Polvo de hornear', quantityPerBase: 15, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 12, unit: 'ml' },
      { sku: 'LEU-003', name: 'Sal fina', quantityPerBase: 3, unit: 'g' },
    ],
  },
  {
    name: 'Bizcocho Tres Leches Tradicional',
    flavor: 'Tres Leches',
    category: 'Tres Leches y húmedos',
    basePounds: 1,
    yieldNote: 'Bandeja grande 1 lb · 15–18 porciones',
    instructions:
      'Batir huevos con azúcar a punto de letra, incorporar harina cernida con polvo de hornear de forma envolvente. Al enfriar, bañar con mezcla de condensada, evaporada, crema y canela.',
    ingredients: [
      { sku: 'HAR-002', name: 'Harina pastelera / repostería', quantityPerBase: 340, unit: 'g' },
      { sku: 'AZU-001', name: 'Azúcar blanca refinada', quantityPerBase: 340, unit: 'g' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 8, unit: 'unidad' },
      { sku: 'LEU-001', name: 'Polvo de hornear', quantityPerBase: 12, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 15, unit: 'ml' },
      { sku: 'LAC-002', name: 'Leche condensada', quantityPerBase: 395, unit: 'g' },
      { sku: 'LAC-003', name: 'Leche evaporada', quantityPerBase: 370, unit: 'ml' },
      { sku: 'LAC-004', name: 'Crema de leche / nata para batir', quantityPerBase: 250, unit: 'ml' },
      { sku: 'SAB-004', name: 'Canela en polvo', quantityPerBase: 4, unit: 'g' },
    ],
  },
  {
    name: 'Bizcocho de Zanahoria y Nueces',
    flavor: 'Zanahoria',
    category: 'Bizcochos',
    basePounds: 1,
    yieldNote: '1 lb húmedo · Molde 8"–9" / 12–16 porciones',
    instructions:
      'Batir aceite, azúcar morena, huevos y vainilla. Integrar secos con canela y por último la zanahoria rallada y las nueces. Hornear a 175 °C por 45 min.',
    ingredients: [
      { sku: 'HAR-001', name: 'Harina de trigo todo uso', quantityPerBase: 380, unit: 'g' },
      { sku: 'AZU-003', name: 'Azúcar morena', quantityPerBase: 360, unit: 'g' },
      { sku: 'GRA-003', name: 'Aceite vegetal neutro', quantityPerBase: 240, unit: 'ml' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 5, unit: 'unidad' },
      { sku: 'SAB-007', name: 'Zanahoria rallada fresca', quantityPerBase: 454, unit: 'g' },
      { sku: 'REL-005', name: 'Nueces o almendras picadas', quantityPerBase: 120, unit: 'g' },
      { sku: 'SAB-004', name: 'Canela en polvo', quantityPerBase: 10, unit: 'g' },
      { sku: 'LEU-001', name: 'Polvo de hornear', quantityPerBase: 10, unit: 'g' },
      { sku: 'LEU-002', name: 'Bicarbonato de sodio', quantityPerBase: 5, unit: 'g' },
      { sku: 'LEU-003', name: 'Sal fina', quantityPerBase: 3, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 10, unit: 'ml' },
    ],
  },
  {
    name: 'Bizcocho Red Velvet',
    flavor: 'Red Velvet',
    category: 'Bizcochos',
    basePounds: 1,
    yieldNote: '1 lb con queso crema · Molde 8"–9" / 12–16 porciones',
    instructions:
      'Acidular la leche con vinagre. Cremar mantequilla, aceite y azúcar; añadir huevos, vainilla y colorante rojo. Alternar secos (harina, cacao, bicarbonato) con la leche.',
    ingredients: [
      { sku: 'HAR-002', name: 'Harina pastelera / repostería', quantityPerBase: 420, unit: 'g' },
      { sku: 'CHO-001', name: 'Cacao en polvo sin azúcar', quantityPerBase: 25, unit: 'g' },
      { sku: 'AZU-001', name: 'Azúcar blanca refinada', quantityPerBase: 420, unit: 'g' },
      { sku: 'GRA-001', name: 'Mantequilla sin sal', quantityPerBase: 227, unit: 'g' },
      { sku: 'GRA-003', name: 'Aceite vegetal neutro', quantityPerBase: 120, unit: 'ml' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 5, unit: 'unidad' },
      { sku: 'LAC-001', name: 'Leche líquida entera', quantityPerBase: 240, unit: 'ml' },
      { sku: 'LEU-004', name: 'Vinagre blanco', quantityPerBase: 15, unit: 'ml' },
      { sku: 'LEU-005', name: 'Colorante vegetal rojo', quantityPerBase: 15, unit: 'ml' },
      { sku: 'LEU-002', name: 'Bicarbonato de sodio', quantityPerBase: 6, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 12, unit: 'ml' },
      { sku: 'LAC-005', name: 'Queso crema', quantityPerBase: 227, unit: 'g' },
    ],
  },
];

/**
 * Subgrupo Mesa de Postres dentro de Recetas tradicionales.
 * Utiliza los ingredientes base ya registrados en el inventario / Excel «mesa de postres».
 */
export const MESA_DE_POSTRES_RECIPES: TraditionalRecipeSeed[] = [
  {
    name: 'Deditos de Novia',
    flavor: 'Deditos de Novia',
    category: 'Mesa de Postres',
    basePounds: 1,
    yieldNote: 'Subgrupo Mesa de Postres · Rinde 24–30 deditos por tanda base',
    instructions:
      'Preparar bizcochuelo esponjoso con huevos, azúcar, vainilla y harina cernida; hornear en plancha delgada, cortar tiras, rellenar con dulce de leche, enrollar y terminar con suspiro o azúcar glas.',
    ingredients: [
      { sku: 'HAR-002', name: 'Harina pastelera / repostería', quantityPerBase: 300, unit: 'g' },
      { sku: 'AZU-001', name: 'Azúcar blanca refinada', quantityPerBase: 250, unit: 'g' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 6, unit: 'unidad' },
      { sku: 'GRA-001', name: 'Mantequilla sin sal', quantityPerBase: 115, unit: 'g' },
      { sku: 'LAC-001', name: 'Leche líquida entera', quantityPerBase: 60, unit: 'ml' },
      { sku: 'LEU-001', name: 'Polvo de hornear', quantityPerBase: 8, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 10, unit: 'ml' },
      { sku: 'LEU-003', name: 'Sal fina', quantityPerBase: 2, unit: 'g' },
      { sku: 'REL-001', name: 'Dulce de leche / arequipe', quantityPerBase: 250, unit: 'g' },
      { sku: 'AZU-002', name: 'Azúcar glas / pulverizada', quantityPerBase: 120, unit: 'g' },
      { sku: 'REL-004', name: 'Claras para suspiro / merengue', quantityPerBase: 120, unit: 'ml' },
    ],
  },
  {
    name: 'Alfajores',
    flavor: 'Alfajor / Dulce de leche',
    category: 'Mesa de Postres',
    basePounds: 1,
    yieldNote: 'Subgrupo Mesa de Postres · Rinde 24–30 alfajores rellenos',
    instructions:
      'Cremar mantequilla y azúcar glas, integrar yemas/huevos y vainilla, incorporar fécula de maíz, harina y polvo de hornear sin amasar de más. Cortar discos, hornear a 170 °C por 10–12 min, rellenar con dulce de leche y pasar los bordes por coco rallado.',
    ingredients: [
      { sku: 'HAR-003', name: 'Fécula de maíz (Maicena)', quantityPerBase: 300, unit: 'g' },
      { sku: 'HAR-001', name: 'Harina de trigo todo uso', quantityPerBase: 200, unit: 'g' },
      { sku: 'GRA-001', name: 'Mantequilla sin sal', quantityPerBase: 200, unit: 'g' },
      { sku: 'AZU-002', name: 'Azúcar glas / pulverizada', quantityPerBase: 150, unit: 'g' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 3, unit: 'unidad' },
      { sku: 'LEU-001', name: 'Polvo de hornear', quantityPerBase: 8, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 8, unit: 'ml' },
      { sku: 'REL-001', name: 'Dulce de leche / arequipe', quantityPerBase: 350, unit: 'g' },
      { sku: 'SAB-006', name: 'Coco rallado', quantityPerBase: 100, unit: 'g' },
    ],
  },
  {
    name: 'Tres Leches (Mesa de Postres)',
    flavor: 'Tres Leches',
    category: 'Mesa de Postres',
    basePounds: 1,
    yieldNote: 'Subgrupo Mesa de Postres · Rinde 16–20 vasitos o porciones',
    instructions:
      'Hornear bizcocho genovés liviano, porcionar para vasitos o bandeja de mesa de postres y embeber con mezcla fría de leche condensada, evaporada y crema de leche. Decorar con crema chantilly y canela.',
    ingredients: [
      { sku: 'HAR-002', name: 'Harina pastelera / repostería', quantityPerBase: 280, unit: 'g' },
      { sku: 'AZU-001', name: 'Azúcar blanca refinada', quantityPerBase: 260, unit: 'g' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 6, unit: 'unidad' },
      { sku: 'LEU-001', name: 'Polvo de hornear', quantityPerBase: 10, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 15, unit: 'ml' },
      { sku: 'LAC-002', name: 'Leche condensada', quantityPerBase: 395, unit: 'g' },
      { sku: 'LAC-003', name: 'Leche evaporada', quantityPerBase: 370, unit: 'ml' },
      { sku: 'LAC-004', name: 'Crema de leche / nata para batir', quantityPerBase: 300, unit: 'ml' },
      { sku: 'REL-003', name: 'Crema chantilly / frosting base', quantityPerBase: 200, unit: 'g' },
      { sku: 'SAB-004', name: 'Canela en polvo', quantityPerBase: 4, unit: 'g' },
    ],
  },
  {
    name: 'Tiramisú',
    flavor: 'Tiramisú',
    category: 'Mesa de Postres',
    basePounds: 1,
    yieldNote: 'Subgrupo Mesa de Postres · Rinde 16–20 vasitos o porciones',
    instructions:
      'Preparar base esponjosa tipo plantillas, humedecer con café disuelto en leche y vainilla. Alternar capas con crema batida de queso crema y crema de leche endulzada. Refrigerar mínimo 4 horas y espolvorear cacao al servir.',
    ingredients: [
      { sku: 'HAR-002', name: 'Harina pastelera / repostería', quantityPerBase: 220, unit: 'g' },
      { sku: 'AZU-001', name: 'Azúcar blanca refinada', quantityPerBase: 200, unit: 'g' },
      { sku: 'HUE-001', name: 'Huevos frescos', quantityPerBase: 5, unit: 'unidad' },
      { sku: 'LAC-005', name: 'Queso crema', quantityPerBase: 454, unit: 'g' },
      { sku: 'LAC-004', name: 'Crema de leche / nata para batir', quantityPerBase: 300, unit: 'ml' },
      { sku: 'SAB-005', name: 'Café instantáneo', quantityPerBase: 20, unit: 'g' },
      { sku: 'CHO-001', name: 'Cacao en polvo sin azúcar', quantityPerBase: 35, unit: 'g' },
      { sku: 'SAB-001', name: 'Esencia de vainilla', quantityPerBase: 12, unit: 'ml' },
      { sku: 'LAC-001', name: 'Leche líquida entera', quantityPerBase: 150, unit: 'ml' },
    ],
  },
];

/**
 * Extras y variaciones de sabor/relleno que el repostero puede activar al producir una tanda.
 */
export const OPTIONAL_BAKERY_EXTRAS: FlavorAddition[] = [
  {
    id: 'extra-dulce-leche',
    label: 'Relleno dulce de leche',
    sku: 'REL-001',
    name: 'Dulce de leche / arequipe',
    quantityPerLb: 200,
    unit: 'g',
    note: '200 g por libra',
  },
  {
    id: 'extra-mermelada',
    label: 'Relleno mermelada',
    sku: 'REL-002',
    name: 'Mermelada de frutas (fresa/piña/guayaba)',
    quantityPerLb: 180,
    unit: 'g',
    note: '180 g por libra',
  },
  {
    id: 'extra-suspiro',
    label: 'Cobertura suspiro / merengue',
    sku: 'REL-004',
    name: 'Claras para suspiro / merengue',
    quantityPerLb: 150,
    unit: 'ml',
    note: '150 ml por libra',
  },
  {
    id: 'extra-chantilly',
    label: 'Cobertura crema chantilly',
    sku: 'REL-003',
    name: 'Crema chantilly / frosting base',
    quantityPerLb: 250,
    unit: 'g',
    note: '250 g por libra',
  },
  {
    id: 'extra-almendra',
    label: 'Saborizante de almendra',
    sku: 'SAB-002',
    name: 'Esencia de almendra',
    quantityPerLb: 10,
    unit: 'ml',
    note: '10 ml por libra',
  },
  {
    id: 'extra-citrico',
    label: 'Ralladura limón / naranja',
    sku: 'SAB-003',
    name: 'Ralladura de limón o naranja',
    quantityPerLb: 15,
    unit: 'g',
    note: '15 g por libra',
  },
  {
    id: 'extra-coco',
    label: 'Variante coco rallado',
    sku: 'SAB-006',
    name: 'Coco rallado',
    quantityPerLb: 80,
    unit: 'g',
    note: '80 g por libra',
  },
  {
    id: 'extra-chispas',
    label: 'Chispas de chocolate',
    sku: 'CHO-003',
    name: 'Chispas de chocolate',
    quantityPerLb: 120,
    unit: 'g',
    note: '120 g por libra',
  },
];

export const FLAVOR_PRESETS = [
  'Vainilla clásica',
  'Chocolate',
  'Marmoleado',
  'Tres Leches',
  'Zanahoria',
  'Red Velvet',
  'Deditos de Novia',
  'Alfajor / Dulce de leche',
  'Tiramisú',
  'Limón / Cítrico',
  'Almendra',
  'Coco',
  'Café / Moka',
  'Naranja',
  'Vainilla con dulce de leche',
];

export interface BakeryPurchaseRef {
  sku: string;
  name: string;
  category: string;
  inventoryUnit: string;
  purchaseUnitLabel: string; // Unidad habitual de compra en colmado/supermercado
  conversionFactor: number; // Cuántas unidades de despensa trae 1 unidad de compra (ej. 1 lb = 454 g)
  referencePriceDOP: number; // Sin precio predeterminado (0) — el usuario asigna precios reales por supermercado
  priceNote: string; // Descripción neutral de presentación
  presets: number[]; // Cantidades rápidas de compra
  defaultMinStock: number;
  location: string;
}

/**
 * Catálogo de presentaciones habituales de compra para repostería.
 * Sin precios predeterminados: el usuario registra los precios reales por supermercado o los importa desde Excel.
 */
export const BAKERY_PURCHASE_CATALOG: BakeryPurchaseRef[] = [
  // Harinas y secos (compra por lb)
  {
    sku: 'HAR-001',
    name: 'Harina de trigo todo uso',
    category: 'Harinas y secos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [1, 2, 5, 10],
    defaultMinStock: 2270,
    location: 'Despensa seca',
  },
  {
    sku: 'HAR-002',
    name: 'Harina pastelera / repostería',
    category: 'Harinas y secos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [1, 2, 5, 10],
    defaultMinStock: 2270,
    location: 'Despensa seca',
  },
  {
    sku: 'HAR-003',
    name: 'Fécula de maíz (Maicena)',
    category: 'Harinas y secos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [0.5, 1, 2],
    defaultMinStock: 454,
    location: 'Despensa seca',
  },
  {
    sku: 'HAR-004',
    name: 'Avena en hojuelas',
    category: 'Harinas y secos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [1, 2, 3],
    defaultMinStock: 454,
    location: 'Despensa seca',
  },

  // Azúcares y lácteos
  {
    sku: 'AZU-001',
    name: 'Azúcar blanca refinada',
    category: 'Azúcares y lácteos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [1, 2, 5, 10],
    defaultMinStock: 2270,
    location: 'Despensa seca',
  },
  {
    sku: 'AZU-003',
    name: 'Azúcar morena',
    category: 'Azúcares y lácteos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [1, 2, 4, 5],
    defaultMinStock: 908,
    location: 'Despensa seca',
  },
  {
    sku: 'AZU-002',
    name: 'Azúcar glas / pulverizada',
    category: 'Azúcares y lácteos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [0.5, 1, 2],
    defaultMinStock: 908,
    location: 'Despensa seca',
  },
  {
    sku: 'LAC-001',
    name: 'Leche líquida entera',
    category: 'Azúcares y lácteos',
    inventoryUnit: 'ml',
    purchaseUnitLabel: 'L',
    conversionFactor: 1000,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por litro',
    presets: [1, 2, 3, 6],
    defaultMinStock: 1000,
    location: 'Nevera',
  },
  {
    sku: 'LAC-002',
    name: 'Leche condensada',
    category: 'Azúcares y lácteos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lata (395 g)',
    conversionFactor: 395,
    referencePriceDOP: 0,
    priceNote: 'Lata estándar 395 g',
    presets: [1, 2, 4, 6],
    defaultMinStock: 790,
    location: 'Despensa',
  },
  {
    sku: 'LAC-003',
    name: 'Leche evaporada',
    category: 'Azúcares y lácteos',
    inventoryUnit: 'ml',
    purchaseUnitLabel: 'lata (315 ml)',
    conversionFactor: 315,
    referencePriceDOP: 0,
    priceNote: 'Lata estándar 315 ml',
    presets: [1, 2, 4, 6],
    defaultMinStock: 750,
    location: 'Despensa',
  },
  {
    sku: 'LAC-004',
    name: 'Crema de leche / nata para batir',
    category: 'Azúcares y lácteos',
    inventoryUnit: 'ml',
    purchaseUnitLabel: 'L',
    conversionFactor: 1000,
    referencePriceDOP: 0,
    priceNote: 'Equivalente por litro',
    presets: [0.2, 0.5, 1, 2],
    defaultMinStock: 1000,
    location: 'Nevera',
  },
  {
    sku: 'LAC-005',
    name: 'Queso crema',
    category: 'Azúcares y lácteos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'barra (8 oz)',
    conversionFactor: 227,
    referencePriceDOP: 0,
    priceNote: 'Barra estándar 8 oz (227 g)',
    presets: [1, 2, 4],
    defaultMinStock: 454,
    location: 'Nevera',
  },

  // Grasas y huevos
  {
    sku: 'GRA-001',
    name: 'Mantequilla sin sal',
    category: 'Grasas y huevos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [0.5, 1, 2, 5],
    defaultMinStock: 908,
    location: 'Nevera',
  },
  {
    sku: 'GRA-002',
    name: 'Margarina de repostería',
    category: 'Grasas y huevos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [1, 2, 4, 5],
    defaultMinStock: 908,
    location: 'Despensa fresca',
  },
  {
    sku: 'GRA-003',
    name: 'Aceite vegetal neutro',
    category: 'Grasas y huevos',
    inventoryUnit: 'ml',
    purchaseUnitLabel: 'L',
    conversionFactor: 1000,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por litro',
    presets: [1, 1.5, 2, 3],
    defaultMinStock: 1000,
    location: 'Despensa',
  },
  {
    sku: 'HUE-001',
    name: 'Huevos frescos',
    category: 'Grasas y huevos',
    inventoryUnit: 'unidad',
    purchaseUnitLabel: 'cartón (30)',
    conversionFactor: 30,
    referencePriceDOP: 0,
    priceNote: 'Cartón de 30 unidades',
    presets: [0.5, 1, 2, 3],
    defaultMinStock: 30,
    location: 'Nevera',
  },

  // Saborizantes y chocolates
  {
    sku: 'CHO-001',
    name: 'Cacao en polvo sin azúcar',
    category: 'Saborizantes y chocolates',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [0.25, 0.5, 1, 2],
    defaultMinStock: 454,
    location: 'Despensa seca',
  },
  {
    sku: 'CHO-002',
    name: 'Chocolate cobertura semiamargo',
    category: 'Saborizantes y chocolates',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [0.5, 1, 2],
    defaultMinStock: 500,
    location: 'Despensa fresca',
  },
  {
    sku: 'CHO-003',
    name: 'Chispas de chocolate',
    category: 'Saborizantes y chocolates',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [0.5, 1, 2],
    defaultMinStock: 454,
    location: 'Despensa fresca',
  },
  {
    sku: 'SAB-001',
    name: 'Esencia de vainilla',
    category: 'Saborizantes y chocolates',
    inventoryUnit: 'ml',
    purchaseUnitLabel: 'botella (16 oz)',
    conversionFactor: 473,
    referencePriceDOP: 0,
    priceNote: 'Botella de 16 oz (473 ml)',
    presets: [1, 2],
    defaultMinStock: 120,
    location: 'Estante esencias',
  },
  {
    sku: 'SAB-002',
    name: 'Esencia de almendra',
    category: 'Saborizantes y chocolates',
    inventoryUnit: 'ml',
    purchaseUnitLabel: 'frasco (120 ml)',
    conversionFactor: 120,
    referencePriceDOP: 0,
    priceNote: 'Frasco de 120 ml',
    presets: [1, 2],
    defaultMinStock: 60,
    location: 'Estante esencias',
  },
  {
    sku: 'SAB-004',
    name: 'Canela en polvo',
    category: 'Saborizantes y chocolates',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'pote (100 g)',
    conversionFactor: 100,
    referencePriceDOP: 0,
    priceNote: 'Pote de 100 g',
    presets: [1, 2],
    defaultMinStock: 50,
    location: 'Estante especias',
  },
  {
    sku: 'SAB-005',
    name: 'Café instantáneo',
    category: 'Saborizantes y chocolates',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'frasco (100 g)',
    conversionFactor: 100,
    referencePriceDOP: 0,
    priceNote: 'Frasco de 100 g',
    presets: [1, 2],
    defaultMinStock: 100,
    location: 'Despensa seca',
  },
  {
    sku: 'SAB-006',
    name: 'Coco rallado',
    category: 'Saborizantes y chocolates',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [0.5, 1, 2],
    defaultMinStock: 250,
    location: 'Despensa seca',
  },
  {
    sku: 'SAB-007',
    name: 'Zanahoria rallada fresca',
    category: 'Saborizantes y chocolates',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [1, 2, 3],
    defaultMinStock: 454,
    location: 'Nevera',
  },

  // Leudantes y aditivos
  {
    sku: 'LEU-001',
    name: 'Polvo de hornear',
    category: 'Leudantes y aditivos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lata (113 g)',
    conversionFactor: 113,
    referencePriceDOP: 0,
    priceNote: 'Lata de 113 g (4 oz)',
    presets: [1, 2, 3],
    defaultMinStock: 200,
    location: 'Estante secos',
  },
  {
    sku: 'LEU-002',
    name: 'Bicarbonato de sodio',
    category: 'Leudantes y aditivos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'caja (100 g)',
    conversionFactor: 100,
    referencePriceDOP: 0,
    priceNote: 'Caja de 100 g',
    presets: [1, 2],
    defaultMinStock: 100,
    location: 'Estante secos',
  },
  {
    sku: 'LEU-003',
    name: 'Sal fina',
    category: 'Leudantes y aditivos',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [1, 2],
    defaultMinStock: 250,
    location: 'Estante secos',
  },
  {
    sku: 'LEU-004',
    name: 'Vinagre blanco',
    category: 'Leudantes y aditivos',
    inventoryUnit: 'ml',
    purchaseUnitLabel: 'botella (16 oz)',
    conversionFactor: 473,
    referencePriceDOP: 0,
    priceNote: 'Botella de 16 oz (473 ml)',
    presets: [1, 2],
    defaultMinStock: 250,
    location: 'Despensa',
  },

  // Rellenos y empaques
  {
    sku: 'REL-001',
    name: 'Dulce de leche / arequipe',
    category: 'Rellenos y coberturas',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'pote (450 g)',
    conversionFactor: 450,
    referencePriceDOP: 0,
    priceNote: 'Pote de 450 g',
    presets: [1, 2, 4],
    defaultMinStock: 500,
    location: 'Despensa / Nevera',
  },
  {
    sku: 'REL-002',
    name: 'Mermelada de frutas (fresa/piña/guayaba)',
    category: 'Rellenos y coberturas',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'frasco (340 g)',
    conversionFactor: 340,
    referencePriceDOP: 0,
    priceNote: 'Frasco de 340 g',
    presets: [1, 2],
    defaultMinStock: 500,
    location: 'Nevera',
  },
  {
    sku: 'REL-005',
    name: 'Nueces o almendras picadas',
    category: 'Rellenos y coberturas',
    inventoryUnit: 'g',
    purchaseUnitLabel: 'lb',
    conversionFactor: 454,
    referencePriceDOP: 0,
    priceNote: 'Presentación habitual por libra',
    presets: [0.25, 0.5, 1],
    defaultMinStock: 250,
    location: 'Despensa seca',
  },
  {
    sku: 'EMP-001',
    name: 'Base de cartón para bizcocho',
    category: 'Empaques y descartables',
    inventoryUnit: 'unidad',
    purchaseUnitLabel: 'unidad',
    conversionFactor: 1,
    referencePriceDOP: 0,
    priceNote: 'Por unidad',
    presets: [5, 10, 20],
    defaultMinStock: 10,
    location: 'Área empaque',
  },
  {
    sku: 'EMP-002',
    name: 'Caja para bizcocho 1 lb',
    category: 'Empaques y descartables',
    inventoryUnit: 'unidad',
    purchaseUnitLabel: 'unidad',
    conversionFactor: 1,
    referencePriceDOP: 0,
    priceNote: 'Por unidad',
    presets: [5, 10, 20],
    defaultMinStock: 10,
    location: 'Área empaque',
  },
  {
    sku: 'EMP-003',
    name: 'Papel encerado / horneo',
    category: 'Empaques y descartables',
    inventoryUnit: 'unidad',
    purchaseUnitLabel: 'hoja',
    conversionFactor: 1,
    referencePriceDOP: 0,
    priceNote: 'Por hoja',
    presets: [10, 25, 50],
    defaultMinStock: 20,
    location: 'Área empaque',
  },
];

export interface QuoteTemplateLine {
  code: string;
  name: string;
  unit: string; // Etiqueta de unidad de medida (g, ml, und, oz)
  packageSize: number; // Equivalencia de compra (454 para lb, 1000 para L/kg, 1 para unidad/oz)
  quantity: number; // Cantidad que lleva la receta
  packagePrice: number; // Precio por la unidad de compra (0 cuando no hay precio predeterminado)
}

export interface QuoteRecipeTemplate {
  id: string;
  name: string;
  flavor: string;
  group: 'Bizcochos' | 'Mesa de Postres';
  basePounds: number;
  defaultIndirectRate: number;
  defaultMarginRate: number;
  defaultYieldUnits?: number; // Rendimiento en unidades (ej. 30 alfajores) para calcular Costo x UND
  note: string;
  lines: QuoteTemplateLine[];
}

/**
 * Plantillas predeterminadas para armar cotizaciones con la fórmula exacta:
 *   Costo Unitario = Precio x lb ÷ Unidad
 *   Costo en Receta = Cantidad × Costo Unitario
 * «Alfajores» y «Bizcocho de chocolate 1 lb» reproducen los valores exactos de las hojas Excel compartidas.
 * Las demás plantillas parten con Precio x lb en 0 (o cargan tus precios reales guardados por supermercado).
 */
export const QUOTE_RECIPE_TEMPLATES: QuoteRecipeTemplate[] = [
  {
    id: 'tpl-alfajores',
    name: 'Alfajores',
    flavor: 'Alfajor / Dulce de leche',
    group: 'Mesa de Postres',
    basePounds: 1,
    defaultIndirectRate: 20,
    defaultMarginRate: 40,
    defaultYieldUnits: 30,
    note: 'Fórmula exacta: 20% indirectos, 40% ganancia y rendimiento de 30 unidades',
    lines: [
      { code: 'PER-004', name: 'Mantequilla', unit: 'g', packageSize: 454, quantity: 200, packagePrice: 200 },
      { code: 'SEC-003', name: 'Azúcar glass', unit: 'g', packageSize: 454, quantity: 150, packagePrice: 95 },
      { code: 'LIQ-003', name: 'Harina', unit: 'g', packageSize: 454, quantity: 200, packagePrice: 83 },
      { code: 'SEC-017', name: 'Maicena - Maicena', unit: 'g', packageSize: 454, quantity: 300, packagePrice: 80 },
      { code: 'LIQ-008', name: 'Vainilla genérica', unit: 'ml', packageSize: 454, quantity: 20, packagePrice: 60 },
      { code: '', name: 'Polvo de hornear', unit: 'g', packageSize: 454, quantity: 20, packagePrice: 195 },
      { code: '', name: 'Huevos', unit: 'und', packageSize: 1, quantity: 4, packagePrice: 7 },
      { code: '', name: 'Dulce de leche', unit: 'g', packageSize: 454, quantity: 454, packagePrice: 275 },
    ],
  },
  {
    id: 'tpl-choco-excel',
    name: 'Bizcocho de chocolate 1 lb',
    flavor: 'Chocolate',
    group: 'Bizcochos',
    basePounds: 1,
    defaultIndirectRate: 20,
    defaultMarginRate: 30,
    note: 'Plantilla base con los códigos y costos de tu hoja Excel (20% indirectos, 30% ganancia)',
    lines: [
      { code: 'SEC-011', name: 'Cocoa amarga - Munné', unit: 'g', packageSize: 454, quantity: 120, packagePrice: 544.8 },
      { code: 'SEC-003', name: 'Azúcar blanca - Pricesmart', unit: 'g', packageSize: 1000, quantity: 750, packagePrice: 74 },
      { code: 'SEC-001', name: 'Harina 00 - Blanquita', unit: 'g', packageSize: 454, quantity: 454, packagePrice: 22.7 },
      { code: 'LIQ-004', name: 'Leche entera', unit: 'oz', packageSize: 1, quantity: 2, packagePrice: 17 },
      { code: 'LIQ-005', name: 'Aceite de girasol - WALA', unit: 'ml', packageSize: 1000, quantity: 208, packagePrice: 140 },
      { code: 'PER-004', name: 'Huevos - Don Chichi', unit: 'und', packageSize: 1, quantity: 4, packagePrice: 6.7 },
      { code: 'SEC-013', name: 'Café Santo Domingo', unit: 'g', packageSize: 454, quantity: 20, packagePrice: 394.98 },
      { code: 'SEC-015', name: 'Bicarbonato - Arm Hammer', unit: 'g', packageSize: 454, quantity: 19, packagePrice: 113.5 },
      { code: 'SEC-016', name: 'Polvo de hornear - Mauripan', unit: 'g', packageSize: 454, quantity: 8, packagePrice: 90.8 },
      { code: 'SEC-005', name: 'Sal - REFRISAL', unit: 'g', packageSize: 454, quantity: 1, packagePrice: 45.4 },
    ],
  },
  {
    id: 'tpl-vainilla-1lb',
    name: 'Bizcocho de vainilla 1 lb',
    flavor: 'Vainilla clásica',
    group: 'Bizcochos',
    basePounds: 1,
    defaultIndirectRate: 20,
    defaultMarginRate: 30,
    note: 'Fórmula clásica 1 lb — completa Precio x lb o usa tus precios guardados',
    lines: [
      { code: 'HAR-002', name: 'Harina pastelera / repostería', unit: 'g', packageSize: 454, quantity: 454, packagePrice: 0 },
      { code: 'AZU-001', name: 'Azúcar blanca refinada', unit: 'g', packageSize: 454, quantity: 454, packagePrice: 0 },
      { code: 'GRA-001', name: 'Mantequilla sin sal', unit: 'g', packageSize: 454, quantity: 454, packagePrice: 0 },
      { code: 'HUE-001', name: 'Huevos frescos', unit: 'und', packageSize: 1, quantity: 8, packagePrice: 0 },
      { code: 'LAC-001', name: 'Leche líquida entera', unit: 'ml', packageSize: 1000, quantity: 120, packagePrice: 0 },
      { code: 'LEU-001', name: 'Polvo de hornear', unit: 'g', packageSize: 454, quantity: 15, packagePrice: 0 },
      { code: 'SAB-001', name: 'Esencia de vainilla', unit: 'ml', packageSize: 454, quantity: 15, packagePrice: 0 },
      { code: 'LEU-003', name: 'Sal fina', unit: 'g', packageSize: 454, quantity: 3, packagePrice: 0 },
    ],
  },
  {
    id: 'tpl-red-velvet-1lb',
    name: 'Bizcocho Red Velvet 1 lb',
    flavor: 'Red Velvet',
    group: 'Bizcochos',
    basePounds: 1,
    defaultIndirectRate: 20,
    defaultMarginRate: 30,
    note: 'Receta 1 lb con cacao, suero y queso crema',
    lines: [
      { code: 'HAR-002', name: 'Harina pastelera / repostería', unit: 'g', packageSize: 454, quantity: 420, packagePrice: 0 },
      { code: 'CHO-001', name: 'Cacao en polvo sin azúcar', unit: 'g', packageSize: 454, quantity: 25, packagePrice: 0 },
      { code: 'AZU-001', name: 'Azúcar blanca refinada', unit: 'g', packageSize: 454, quantity: 420, packagePrice: 0 },
      { code: 'GRA-001', name: 'Mantequilla sin sal', unit: 'g', packageSize: 454, quantity: 227, packagePrice: 0 },
      { code: 'GRA-003', name: 'Aceite vegetal neutro', unit: 'ml', packageSize: 1000, quantity: 120, packagePrice: 0 },
      { code: 'HUE-001', name: 'Huevos frescos', unit: 'und', packageSize: 1, quantity: 5, packagePrice: 0 },
      { code: 'LAC-001', name: 'Leche líquida entera', unit: 'ml', packageSize: 1000, quantity: 240, packagePrice: 0 },
      { code: 'LEU-004', name: 'Vinagre blanco', unit: 'ml', packageSize: 473, quantity: 15, packagePrice: 0 },
      { code: 'LEU-005', name: 'Colorante vegetal rojo', unit: 'ml', packageSize: 30, quantity: 15, packagePrice: 0 },
      { code: 'LEU-002', name: 'Bicarbonato de sodio', unit: 'g', packageSize: 454, quantity: 6, packagePrice: 0 },
      { code: 'LAC-005', name: 'Queso crema', unit: 'g', packageSize: 227, quantity: 227, packagePrice: 0 },
    ],
  },
  {
    id: 'tpl-tres-leches-1lb',
    name: 'Bizcocho Tres Leches 1 lb',
    flavor: 'Tres Leches',
    group: 'Bizcochos',
    basePounds: 1,
    defaultIndirectRate: 20,
    defaultMarginRate: 30,
    note: 'Bizcocho esponjoso + baño de 3 leches y canela',
    lines: [
      { code: 'HAR-002', name: 'Harina pastelera / repostería', unit: 'g', packageSize: 454, quantity: 340, packagePrice: 0 },
      { code: 'AZU-001', name: 'Azúcar blanca refinada', unit: 'g', packageSize: 454, quantity: 340, packagePrice: 0 },
      { code: 'HUE-001', name: 'Huevos frescos', unit: 'und', packageSize: 1, quantity: 8, packagePrice: 0 },
      { code: 'LEU-001', name: 'Polvo de hornear', unit: 'g', packageSize: 454, quantity: 12, packagePrice: 0 },
      { code: 'SAB-001', name: 'Esencia de vainilla', unit: 'ml', packageSize: 454, quantity: 15, packagePrice: 0 },
      { code: 'LAC-002', name: 'Leche condensada', unit: 'g', packageSize: 395, quantity: 395, packagePrice: 0 },
      { code: 'LAC-003', name: 'Leche evaporada', unit: 'ml', packageSize: 315, quantity: 370, packagePrice: 0 },
      { code: 'LAC-004', name: 'Crema de leche / nata para batir', unit: 'ml', packageSize: 1000, quantity: 250, packagePrice: 0 },
      { code: 'SAB-004', name: 'Canela en polvo', unit: 'g', packageSize: 100, quantity: 4, packagePrice: 0 },
    ],
  },
  {
    id: 'tpl-zanahoria-1lb',
    name: 'Bizcocho de zanahoria 1 lb',
    flavor: 'Zanahoria',
    group: 'Bizcochos',
    basePounds: 1,
    defaultIndirectRate: 20,
    defaultMarginRate: 30,
    note: 'Húmedo con azúcar morena, canela y nueces',
    lines: [
      { code: 'HAR-001', name: 'Harina de trigo todo uso', unit: 'g', packageSize: 454, quantity: 380, packagePrice: 0 },
      { code: 'AZU-003', name: 'Azúcar morena', unit: 'g', packageSize: 454, quantity: 360, packagePrice: 0 },
      { code: 'GRA-003', name: 'Aceite vegetal neutro', unit: 'ml', packageSize: 1000, quantity: 240, packagePrice: 0 },
      { code: 'HUE-001', name: 'Huevos frescos', unit: 'und', packageSize: 1, quantity: 5, packagePrice: 0 },
      { code: 'SAB-007', name: 'Zanahoria rallada fresca', unit: 'g', packageSize: 454, quantity: 454, packagePrice: 0 },
      { code: 'REL-005', name: 'Nueces o almendras picadas', unit: 'g', packageSize: 454, quantity: 120, packagePrice: 0 },
      { code: 'SAB-004', name: 'Canela en polvo', unit: 'g', packageSize: 100, quantity: 10, packagePrice: 0 },
      { code: 'LEU-001', name: 'Polvo de hornear', unit: 'g', packageSize: 454, quantity: 10, packagePrice: 0 },
      { code: 'LEU-002', name: 'Bicarbonato de sodio', unit: 'g', packageSize: 454, quantity: 5, packagePrice: 0 },
    ],
  },
  {
    id: 'tpl-deditos-novia',
    name: 'Deditos de Novia',
    flavor: 'Deditos de Novia',
    group: 'Mesa de Postres',
    basePounds: 1,
    defaultIndirectRate: 20,
    defaultMarginRate: 40,
    defaultYieldUnits: 24,
    note: 'Tanda base Mesa de Postres (24 deditos)',
    lines: [
      { code: 'HAR-002', name: 'Harina pastelera / repostería', unit: 'g', packageSize: 454, quantity: 300, packagePrice: 0 },
      { code: 'AZU-001', name: 'Azúcar blanca refinada', unit: 'g', packageSize: 454, quantity: 250, packagePrice: 0 },
      { code: 'HUE-001', name: 'Huevos frescos', unit: 'und', packageSize: 1, quantity: 6, packagePrice: 0 },
      { code: 'GRA-001', name: 'Mantequilla sin sal', unit: 'g', packageSize: 454, quantity: 115, packagePrice: 0 },
      { code: 'LAC-001', name: 'Leche líquida entera', unit: 'ml', packageSize: 1000, quantity: 60, packagePrice: 0 },
      { code: 'REL-001', name: 'Dulce de leche / arequipe', unit: 'g', packageSize: 454, quantity: 250, packagePrice: 0 },
      { code: 'AZU-002', name: 'Azúcar glas / pulverizada', unit: 'g', packageSize: 454, quantity: 120, packagePrice: 0 },
      { code: 'REL-004', name: 'Claras para suspiro / merengue', unit: 'ml', packageSize: 454, quantity: 120, packagePrice: 0 },
    ],
  },
  {
    id: 'tpl-tiramisu',
    name: 'Tiramisú',
    flavor: 'Tiramisú',
    group: 'Mesa de Postres',
    basePounds: 1,
    defaultIndirectRate: 20,
    defaultMarginRate: 40,
    defaultYieldUnits: 16,
    note: 'Tanda base Mesa de Postres (16 vasitos)',
    lines: [
      { code: 'HAR-002', name: 'Harina pastelera / repostería', unit: 'g', packageSize: 454, quantity: 220, packagePrice: 0 },
      { code: 'AZU-001', name: 'Azúcar blanca refinada', unit: 'g', packageSize: 454, quantity: 200, packagePrice: 0 },
      { code: 'HUE-001', name: 'Huevos frescos', unit: 'und', packageSize: 1, quantity: 5, packagePrice: 0 },
      { code: 'LAC-005', name: 'Queso crema', unit: 'g', packageSize: 227, quantity: 454, packagePrice: 0 },
      { code: 'LAC-004', name: 'Crema de leche / nata para batir', unit: 'ml', packageSize: 1000, quantity: 300, packagePrice: 0 },
      { code: 'SAB-005', name: 'Café instantáneo', unit: 'g', packageSize: 100, quantity: 20, packagePrice: 0 },
      { code: 'CHO-001', name: 'Cacao en polvo sin azúcar', unit: 'g', packageSize: 454, quantity: 35, packagePrice: 0 },
    ],
  },
];


