import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Flame, Menu, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountingView } from './components/AccountingView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExcelView } from './components/ExcelView';
import { InventoryView } from './components/InventoryView';
import { LoginScreen } from './components/LoginScreen';
import { BakeModal, type BakePrefill } from './components/modals/BakeModal';
import { ConfirmModal } from './components/modals/ConfirmModal';
import { InvoiceModal } from './components/modals/InvoiceModal';
import { ItemModal } from './components/modals/ItemModal';
import { QuotePrintModal } from './components/modals/QuotePrintModal';
import { RecipeModal } from './components/modals/RecipeModal';
import { StockAdjustModal } from './components/modals/StockAdjustModal';
import { TransactionModal } from './components/modals/TransactionModal';
import { MovementsView } from './components/MovementsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProductionView } from './components/ProductionView';
import { QuotesView } from './components/QuotesView';
import { RecipesView } from './components/RecipesView';
import { RestockView } from './components/RestockView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import {
  adjustInventoryStock,
  createInventoryItem,
  createQuote,
  createRecipe,
  createSupermarket,
  createTransaction,
  deleteInventoryItem,
  deleteProductionBatch,
  deleteQuote,
  deleteRecipe,
  deleteStockMovement,
  deleteSupermarket,
  deleteTransaction,
  executeProductionBatch,
  importCostTiersToRecipes,
  importInventoryBatch,
  importMultiSheetWorkbook,
  loadBusinessProfile,
  restockIngredientsBatch,
  saveBusinessProfile,
  saveRestockPricesBatch,
  seedBakeryEssentials,
  seedMesaDePostresRecipes,
  syncInternalQuotesFromRecipe,
  toggleTransactionStatus,
  updateInventoryItem,
  updateQuoteStatus,
  updateRecipe,
  updateTransaction,
  upsertIngredientPrice,
  type ExecuteProductionInput,
  type IngredientPriceInput,
  type ItemFormInput,
  type RecipeFormInput,
  type StockAdjustInput,
  type TransactionFormInput,
} from './lib/dataService';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { getStockStatus } from './lib/format';
import type {
  AppView,
  CurrencyCode,
  IngredientPrice,
  InventoryItem,
  MovementType,
  ProductionBatch,
  Quote,
  Recipe,
  StockMovement,
  Supermarket,
  Transaction,
  TransactionStatus,
  TransactionType,
} from './types';

const VIEW_TITLES: Record<AppView, string> = {
  resumen: 'Resumen',
  produccion: 'Producción por libras',
  recetas: 'Recetas',
  cotizaciones: 'Cotizaciones (RD$)',
  inventario: 'Inventario',
  reposicion: 'Reposición y stock (RD$)',
  movimientos: 'Movimientos (Kardex)',
  contabilidad: 'Contabilidad y gastos por lb',
  excel: 'Importar y exportar Excel',
  configuracion: 'Configuración',
};

function compareCreatedDesc<T extends { createdAt: { toMillis: () => number } | null }>(
  a: T,
  b: T
): number {
  const am = a.createdAt ? a.createdAt.toMillis() : 0;
  const bm = b.createdAt ? b.createdAt.toMillis() : 0;
  return bm - am;
}

function sortByCreatedDesc<T extends { createdAt: { toMillis: () => number } | null }>(list: T[]): T[] {
  return [...list].sort(compareCreatedDesc);
}

function CuadraApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>('resumen');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Business Profile
  const [profileExists, setProfileExists] = useState(false);
  const [businessName, setBusinessName] = useState('Mi Repostería');
  const [businessLogo, setBusinessLogo] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('DOP');
  const [defaultMinStock, setDefaultMinStock] = useState(0);

  // Live collections
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [productions, setProductions] = useState<ProductionBatch[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [supermarkets, setSupermarkets] = useState<Supermarket[]>([]);
  const [ingredientPrices, setIngredientPrices] = useState<IngredientPrice[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Modals
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustItem, setAdjustItem] = useState<InventoryItem | null>(null);
  const [adjustMode, setAdjustMode] = useState<MovementType>('entrada');

  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);

  const [bakeModalOpen, setBakeModalOpen] = useState(false);
  const [bakingRecipe, setBakingRecipe] = useState<Recipe | null>(null);
  const [bakePrefill, setBakePrefill] = useState<BakePrefill | null>(null);

  const [invoiceBatch, setInvoiceBatch] = useState<ProductionBatch | null>(null);
  const [printingQuote, setPrintingQuote] = useState<Quote | null>(null);
  const [printingQuoteMode, setPrintingQuoteMode] = useState<'hoja' | 'cliente'>('hoja');
  const [quoteRecipeId, setQuoteRecipeId] = useState<string | null>(null);
  const [lastQuoteSourceKey, setLastQuoteSourceKey] = useState<string>('');

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txInitialType, setTxInitialType] = useState<TransactionType>('ingreso');

  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Toast notice
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setItems([]);
        setMovements([]);
        setRecipes([]);
        setProductions([]);
        setQuotes([]);
        setTransactions([]);
        setSupermarkets([]);
        setIngredientPrices([]);
        setLoadingData(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) return;
    let active = true;
    setLoadingData(true);

    void loadBusinessProfile(uid)
      .then((profile) => {
        if (!active) return;
        if (profile) {
          setProfileExists(true);
          setBusinessName(profile.businessName);
          setBusinessLogo(profile.logoDataUrl || '');
          setCurrency(profile.currency);
          setDefaultMinStock(profile.defaultMinStock);
        } else {
          setProfileExists(false);
          setBusinessName('Mi Repostería');
          setBusinessLogo('');
          setCurrency('DOP');
          setDefaultMinStock(0);
        }
      })
      .catch(() => {});

    let gotItems = false;
    let gotMovs = false;
    let gotRecipes = false;
    let gotProds = false;
    let gotQuotes = false;
    let gotTxs = false;
    let gotStores = false;
    let gotPrices = false;
    const checkDone = () => {
      if (
        active &&
        gotItems &&
        gotMovs &&
        gotRecipes &&
        gotProds &&
        gotQuotes &&
        gotTxs &&
        gotStores &&
        gotPrices
      ) {
        setLoadingData(false);
      }
    };

    const unsubItems = onSnapshot(
      query(collection(db, 'inventoryItems'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<InventoryItem, 'id'>),
        }));
        docs.sort((a, b) => {
          const catCmp = a.category.localeCompare(b.category, 'es');
          if (catCmp !== 0) return catCmp;
          return a.name.localeCompare(b.name, 'es');
        });
        setItems(docs);
        gotItems = true;
        checkDone();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'inventoryItems')
    );

    const unsubMovs = onSnapshot(
      query(collection(db, 'stockMovements'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StockMovement, 'id'>),
        }));
        docs.sort((a, b) => {
          const cmp = b.movementDate.localeCompare(a.movementDate);
          if (cmp !== 0) return cmp;
          return compareCreatedDesc(a, b);
        });
        setMovements(docs);
        gotMovs = true;
        checkDone();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'stockMovements')
    );

    const unsubRecipes = onSnapshot(
      query(collection(db, 'recipes'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Recipe, 'id'>),
        }));
        docs.sort((a, b) => a.name.localeCompare(b.name, 'es'));
        setRecipes(docs);
        gotRecipes = true;
        checkDone();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'recipes')
    );

    const unsubProds = onSnapshot(
      query(collection(db, 'productions'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductionBatch, 'id'>),
        }));
        docs.sort((a, b) => {
          const cmp = b.productionDate.localeCompare(a.productionDate);
          if (cmp !== 0) return cmp;
          return compareCreatedDesc(a, b);
        });
        setProductions(docs);
        gotProds = true;
        checkDone();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'productions')
    );

    const unsubQuotes = onSnapshot(
      query(collection(db, 'quotes'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Quote, 'id'>),
        }));
        setQuotes(sortByCreatedDesc(docs));
        gotQuotes = true;
        checkDone();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'quotes')
    );

    const unsubTxs = onSnapshot(
      query(collection(db, 'transactions'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Transaction, 'id'>),
        }));
        docs.sort((a, b) => {
          const cmp = b.date.localeCompare(a.date);
          if (cmp !== 0) return cmp;
          return compareCreatedDesc(a, b);
        });
        setTransactions(docs);
        gotTxs = true;
        checkDone();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'transactions')
    );

    const unsubStores = onSnapshot(
      query(collection(db, 'supermarkets'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Supermarket, 'id'>),
        }));
        docs.sort((a, b) => a.name.localeCompare(b.name, 'es'));
        setSupermarkets(docs);
        gotStores = true;
        checkDone();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'supermarkets')
    );

    const unsubPrices = onSnapshot(
      query(collection(db, 'ingredientPrices'), where('ownerId', '==', uid), limit(250)),
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<IngredientPrice, 'id'>),
        }));
        setIngredientPrices(docs);
        gotPrices = true;
        checkDone();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'ingredientPrices')
    );

    return () => {
      active = false;
      unsubItems();
      unsubMovs();
      unsubRecipes();
      unsubProds();
      unsubQuotes();
      unsubTxs();
      unsubStores();
      unsubPrices();
    };
  }, [authReady, uid]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('No pudimos iniciar sesión con Google. Intenta de nuevo.');
      }
    }
  };

  const handleSignOut = () => {
    void signOut(auth);
  };

  const lowStockCount = useMemo(
    () => items.filter((it) => getStockStatus(it) !== 'normal').length,
    [items]
  );

  const ingredientPricesRef = useRef(ingredientPrices);
  ingredientPricesRef.current = ingredientPrices;

  const handleSaveRestockPrice = useCallback(
    async (input: IngredientPriceInput) => {
      if (!user) return;
      await upsertIngredientPrice(user.uid, input, ingredientPricesRef.current);
      showToast(`Precio guardado en ${input.supermarketName}.`);
    },
    [user, showToast]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Cargando Cuadra...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onSignIn={handleSignIn} error={authError} />;
  }

  const openNewItem = () => {
    setEditingItem(null);
    setItemModalOpen(true);
  };

  const openEditItem = (item: InventoryItem) => {
    setEditingItem(item);
    setItemModalOpen(true);
  };

  const openAdjust = (item: InventoryItem, mode: MovementType) => {
    setAdjustItem(item);
    setAdjustMode(mode);
    setAdjustModalOpen(true);
  };

  const openNewRecipe = () => {
    setEditingRecipe(null);
    setRecipeModalOpen(true);
  };

  const openEditRecipe = (recipe: Recipe) => {
    setEditingRecipe(recipe);
    setRecipeModalOpen(true);
  };

  const openBake = (recipe: Recipe, prefill: BakePrefill | null = null) => {
    setBakingRecipe(recipe);
    setBakePrefill(prefill);
    setBakeModalOpen(true);
  };

  const openNewTx = (type: TransactionType) => {
    setEditingTx(null);
    setTxInitialType(type);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxInitialType(tx.type);
    setTxModalOpen(true);
  };

  const handleSaveItem = async (input: ItemFormInput, priceInput?: IngredientPriceInput) => {
    if (editingItem) {
      await updateInventoryItem(user.uid, editingItem, input);
      if (priceInput) {
        await upsertIngredientPrice(user.uid, priceInput, ingredientPricesRef.current);
        showToast('Ingrediente y precio actualizados (sincronizado con Cotizaciones).');
      } else {
        showToast('Ingrediente actualizado.');
      }
    } else {
      await createInventoryItem(user.uid, input);
      if (priceInput) {
        await upsertIngredientPrice(user.uid, priceInput, ingredientPricesRef.current);
        showToast('Ingrediente y precio agregados (sincronizado con Cotizaciones).');
      } else {
        showToast('Ingrediente agregado al inventario.');
      }
    }
  };

  const handleConfirmAdjust = async (item: InventoryItem, input: StockAdjustInput) => {
    await adjustInventoryStock(user.uid, item, input);
    showToast(
      input.createTransaction
        ? 'Stock y asiento contable registrados.'
        : 'Stock actualizado en despensa y Kardex.'
    );
  };

  const handleSaveRecipe = async (input: RecipeFormInput) => {
    if (editingRecipe) {
      await updateRecipe(editingRecipe.id, input);
      const synced = await syncInternalQuotesFromRecipe(
        editingRecipe.id,
        input,
        quotes,
        ingredientPrices
      );
      if (synced > 0) {
        showToast(
          `Receta actualizada y sincronizada con ${synced} ${synced === 1 ? 'cotización interna' : 'cotizaciones internas'}.`
        );
      } else {
        showToast('Receta actualizada.');
      }
    } else {
      await createRecipe(user.uid, input);
      showToast('Receta creada y lista para producir.');
    }
  };

  const handleExecuteProduction = async (input: ExecuteProductionInput) => {
    const created = await executeProductionBatch(user.uid, input, items);
    if (bakePrefill?.quoteId) {
      await updateQuoteStatus(bakePrefill.quoteId, 'convertida');
      setBakePrefill(null);
    }
    if (created.paymentStatus !== 'no_facturado' && (created.salePrice || 0) > 0) {
      showToast(
        created.paymentStatus === 'pagado'
          ? `Pago registrado en Contabilidad (${created.invoiceNumber}).`
          : `Factura ${created.invoiceNumber} emitida como pendiente.`
      );
      setInvoiceBatch(created);
    } else {
      showToast(`Producción registrada (${input.pounds} lb). Ingredientes descontados del inventario.`);
    }
  };

  const handleSaveTx = async (input: TransactionFormInput) => {
    if (editingTx) {
      await updateTransaction(editingTx.id, input);
      showToast('Registro contable actualizado.');
    } else {
      await createTransaction(user.uid, input);
      showToast(input.type === 'ingreso' ? 'Ingreso registrado.' : 'Gasto registrado.');
    }
  };

  const handleToggleTxStatus = async (tx: Transaction, nextStatus: TransactionStatus) => {
    await toggleTransactionStatus(tx.id, nextStatus);
    showToast(nextStatus === 'pagado' ? 'Marcado como pagado.' : 'Marcado como pendiente.');
  };

  const handleSaveSettings = async (data: {
    businessName: string;
    logoDataUrl: string;
    currency: CurrencyCode;
    defaultMinStock: number;
  }) => {
    await saveBusinessProfile(user.uid, data, profileExists);
    setProfileExists(true);
    setBusinessName(data.businessName);
    setBusinessLogo(data.logoDataUrl);
    setCurrency(data.currency);
    setDefaultMinStock(data.defaultMinStock);
    showToast('Configuración guardada.');
  };

  const handleSeedBakery = async () => {
    const res = await seedBakeryEssentials(user.uid, items, recipes);
    if (res.itemsAdded === 0 && res.recipesAdded === 0) {
      showToast('Ya tienes cargados todos los insumos y recetas tradicionales.');
    } else {
      showToast(
        `Base cargada: ${res.itemsAdded} insumos en 0 y ${res.recipesAdded} recetas tradicionales.`
      );
    }
  };

  const handleSeedMesaDePostres = async () => {
    const res = await seedMesaDePostresRecipes(user.uid, recipes);
    if (res.recipesAdded === 0) {
      showToast('Ya tienes cargadas las 4 recetas de Mesa de Postres.');
    } else {
      showToast(
        `Subgrupo Mesa de Postres listo: ${res.recipesAdded} recetas agregadas.`
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <div className={invoiceBatch || printingQuote ? 'flex flex-1 min-w-0 print:hidden' : 'flex flex-1 min-w-0'}>
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        businessName={businessName}
        businessLogo={businessLogo}
        userEmail={user.email}
        lowStockCount={lowStockCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold text-slate-900 truncate whitespace-nowrap">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeView === 'contabilidad' ? (
              <button
                type="button"
                onClick={() => openNewTx('ingreso')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Nuevo registro
              </button>
            ) : activeView === 'recetas' ? (
              <button
                type="button"
                onClick={openNewRecipe}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Nueva receta
              </button>
            ) : recipes.length > 0 && activeView !== 'inventario' ? (
              <button
                type="button"
                onClick={() => openBake(recipes[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                Hornear / Descontar
              </button>
            ) : (
              <button
                type="button"
                onClick={openNewItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Nuevo insumo
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {activeView === 'resumen' && (
            <DashboardView
              items={items}
              movements={movements}
              transactions={transactions}
              recipes={recipes}
              productions={productions}
              currency={currency}
              loading={loadingData}
              onNavigate={setActiveView}
              onOpenNewItem={openNewItem}
              onOpenNewTransaction={openNewTx}
              onQuickAdjust={openAdjust}
              onBakeRecipe={openBake}
              onSeedBakery={handleSeedBakery}
            />
          )}

          {activeView === 'produccion' && (
            <ProductionView
              recipes={recipes}
              productions={productions}
              currency={currency}
              loading={loadingData}
              onBakeRecipe={openBake}
              onViewInvoice={setInvoiceBatch}
              onSeedBakery={handleSeedBakery}
              onGoToRecipes={() => setActiveView('recetas')}
              onDeleteProduction={(batch) =>
                setConfirmState({
                  title: 'Eliminar registro de producción',
                  description: `Se borrará este apunte de ${batch.pounds} lb (${batch.recipeName}). Esto no revierte los ingredientes ya descontados.`,
                  onConfirm: async () => {
                    await deleteProductionBatch(batch.id);
                    setConfirmState(null);
                    showToast('Registro de producción eliminado.');
                  },
                })
              }
            />
          )}

          {activeView === 'recetas' && (
            <RecipesView
              recipes={recipes}
              currency={currency}
              loading={loadingData}
              onAddNew={openNewRecipe}
              onEdit={openEditRecipe}
              onBake={openBake}
              onQuote={(recipe) => {
                setLastQuoteSourceKey(`rec:${recipe.id}`);
                setQuoteRecipeId(recipe.id);
                setActiveView('cotizaciones');
              }}
              onSeedBakery={handleSeedBakery}
              onSeedMesaDePostres={handleSeedMesaDePostres}
              onDelete={(recipe) =>
                setConfirmState({
                  title: 'Eliminar receta',
                  description: `¿Seguro que deseas eliminar "${recipe.name}"? Tu historial de producción se conservará.`,
                  onConfirm: async () => {
                    await deleteRecipe(recipe.id);
                    setConfirmState(null);
                    showToast('Receta eliminada.');
                  },
                })
              }
            />
          )}

          {activeView === 'cotizaciones' && (
            <QuotesView
              recipes={recipes}
              inventoryItems={items}
              quotes={quotes}
              ingredientPrices={ingredientPrices}
              businessName={businessName}
              businessLogo={businessLogo}
              currency={currency}
              loading={loadingData}
              initialRecipeId={quoteRecipeId}
              savedSourceKey={lastQuoteSourceKey}
              onChangeSourceKey={setLastQuoteSourceKey}
              onConsumeInitialRecipe={() => setQuoteRecipeId(null)}
              onCreateQuote={async (input, openPrint, mode = 'hoja') => {
                const created = await createQuote(user.uid, input);
                showToast(`Cotización ${created.quoteNumber} guardada.`);
                if (openPrint) {
                  setPrintingQuoteMode(mode);
                  setPrintingQuote(created);
                }
              }}
              onUpdateStatus={async (q, status) => {
                await updateQuoteStatus(q.id, status);
                showToast(`Estado actualizado (${q.quoteNumber}).`);
              }}
              onPrintQuote={(q, mode = 'hoja') => {
                setPrintingQuoteMode(mode);
                setPrintingQuote(q);
              }}
              onConvertToBake={(q) => {
                const match = recipes.find((r) => r.id === q.recipeId);
                if (!match) {
                  showToast('Esta cotización no tiene una receta vinculada.', 'err');
                  return;
                }
                openBake(match, {
                  quoteId: q.id,
                  pounds: q.pounds,
                  flavor: q.flavor,
                  customerName: q.customerName,
                  productionCost: q.productionCost + q.extrasCost,
                  profit: q.profit,
                  notes: q.notes || '',
                });
              }}
              onDeleteQuote={(q) =>
                setConfirmState({
                  title: 'Eliminar cotización',
                  description: `¿Seguro que deseas eliminar la cotización ${q.quoteNumber} de ${q.customerName}?`,
                  onConfirm: async () => {
                    await deleteQuote(q.id);
                    setConfirmState(null);
                    showToast('Cotización eliminada.');
                  },
                })
              }
              onGoToExcel={() => setActiveView('excel')}
            />
          )}

          {activeView === 'inventario' && (
            <InventoryView
              items={items}
              ingredientPrices={ingredientPrices}
              currency={currency}
              loading={loadingData}
              onAddNew={openNewItem}
              onEdit={openEditItem}
              onAdjust={openAdjust}
              onSeedBakery={handleSeedBakery}
              onDelete={(item) =>
                setConfirmState({
                  title: 'Quitar ingrediente del inventario',
                  description: `¿Seguro que deseas eliminar "${item.name}" (${item.sku})? Su historial previo en Movimientos se conservará.`,
                  onConfirm: async () => {
                    await deleteInventoryItem(item.id);
                    setConfirmState(null);
                    showToast('Ingrediente eliminado.');
                  },
                })
              }
              onGoToExcel={() => setActiveView('excel')}
            />
          )}

          {activeView === 'reposicion' && (
            <RestockView
              items={items}
              supermarkets={supermarkets}
              ingredientPrices={ingredientPrices}
              currency={currency}
              loading={loadingData}
              onAddSupermarket={async (name) => {
                const created = await createSupermarket(user.uid, name, supermarkets);
                showToast(`Supermercado "${created.name}" listo.`);
                return created;
              }}
              onDeleteSupermarket={(store) =>
                setConfirmState({
                  title: 'Eliminar supermercado',
                  description: `¿Deseas quitar "${store.name}" de tu lista de supermercados? Los precios ya registrados seguirán visibles hasta que los actualices.`,
                  onConfirm: async () => {
                    await deleteSupermarket(store.id);
                    setConfirmState(null);
                    showToast('Supermercado eliminado.');
                  },
                })
              }
              onSavePrice={handleSaveRestockPrice}
              onRestock={async (lines, options, savePrices) => {
                const res = await restockIngredientsBatch(user.uid, lines, items, options);
                if (savePrices && options.supplier.trim()) {
                  await saveRestockPricesBatch(
                    user.uid,
                    lines,
                    options.supplier,
                    ingredientPrices,
                    supermarkets
                  );
                }
                showToast(
                  `Reposición guardada: ${res.updated + res.created} ingredientes convertidos a despensa.`
                );
                return res;
              }}
              onGoToInventory={() => setActiveView('inventario')}
            />
          )}

          {activeView === 'movimientos' && (
            <MovementsView
              movements={movements}
              loading={loadingData}
              onDelete={(mov) =>
                setConfirmState({
                  title: 'Eliminar registro del historial',
                  description: `Se borrará este apunte del Kardex (${mov.itemName}). Esto no altera el stock actual en inventario.`,
                  onConfirm: async () => {
                    await deleteStockMovement(mov.id);
                    setConfirmState(null);
                    showToast('Registro eliminado.');
                  },
                })
              }
            />
          )}

          {activeView === 'contabilidad' && (
            <AccountingView
              transactions={transactions}
              currency={currency}
              loading={loadingData}
              onAddNew={openNewTx}
              onEdit={openEditTx}
              onToggleStatus={handleToggleTxStatus}
              onDelete={(tx) =>
                setConfirmState({
                  title: 'Eliminar movimiento contable',
                  description: `¿Deseas eliminar "${tx.description}"? El balance se recalculará automáticamente.`,
                  onConfirm: async () => {
                    await deleteTransaction(tx.id);
                    setConfirmState(null);
                    showToast('Movimiento contable eliminado.');
                  },
                })
              }
            />
          )}

          {activeView === 'excel' && (
            <ExcelView
              existingItems={items}
              recipes={recipes}
              productions={productions}
              movements={movements}
              transactions={transactions}
              supermarkets={supermarkets}
              currency={currency}
              defaultMinStock={defaultMinStock}
              onImport={async (rows, mode) => {
                const res = await importInventoryBatch(user.uid, rows, items, mode);
                showToast(`Importación lista: ${res.created} nuevos, ${res.updated} actualizados.`);
                return res;
              }}
              onImportCosts={async (rows) => {
                const res = await importCostTiersToRecipes(rows, recipes);
                showToast(
                  `Costo de producción aplicado: ${res.recipesUpdated} recetas actualizadas.`
                );
                return res;
              }}
              onImportMultiSheet={async (payload) => {
                const res = await importMultiSheetWorkbook(
                  user.uid,
                  payload,
                  items,
                  recipes,
                  ingredientPrices,
                  supermarkets
                );
                showToast(
                  `Libro importado: ${res.itemsCreated + res.itemsUpdated} productos y ${res.pricesSaved} precios.`
                );
                return res;
              }}
              onGoToInventory={() => setActiveView('inventario')}
              onGoToRecipes={() => setActiveView('recetas')}
              onGoToRestock={() => setActiveView('reposicion')}
            />
          )}

          {activeView === 'configuracion' && (
            <SettingsView
              businessName={businessName}
              businessLogo={businessLogo}
              currency={currency}
              defaultMinStock={defaultMinStock}
              userEmail={user.email}
              onSave={handleSaveSettings}
              onSignOut={handleSignOut}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <ItemModal
        open={itemModalOpen}
        editingItem={editingItem}
        defaultMinStock={defaultMinStock}
        existingCount={items.length}
        supermarkets={supermarkets}
        ingredientPrices={ingredientPrices}
        currency={currency}
        onClose={() => setItemModalOpen(false)}
        onSave={handleSaveItem}
      />

      <StockAdjustModal
        open={adjustModalOpen}
        item={adjustItem}
        initialMode={adjustMode}
        currency={currency}
        onClose={() => setAdjustModalOpen(false)}
        onConfirm={handleConfirmAdjust}
      />

      <RecipeModal
        open={recipeModalOpen}
        editingRecipe={editingRecipe}
        inventoryItems={items}
        currency={currency}
        onClose={() => setRecipeModalOpen(false)}
        onSave={handleSaveRecipe}
      />

      <BakeModal
        open={bakeModalOpen}
        recipe={bakingRecipe}
        inventoryItems={items}
        ingredientPrices={ingredientPrices}
        currency={currency}
        prefill={bakePrefill}
        onClose={() => {
          setBakeModalOpen(false);
          setBakePrefill(null);
        }}
        onExecute={handleExecuteProduction}
      />

      <TransactionModal
        open={txModalOpen}
        editingTx={editingTx}
        initialType={txInitialType}
        currency={currency}
        onClose={() => setTxModalOpen(false)}
        onSave={handleSaveTx}
      />

      <ConfirmModal
        open={confirmState !== null}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (confirmState) await confirmState.onConfirm();
        }}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 text-sm font-medium rounded-lg shadow-lg border transition-opacity print:hidden ${
            toast.tone === 'err'
              ? 'bg-red-900 text-white border-red-800'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {toast.text}
        </div>
      )}
      </div>

      <InvoiceModal
        open={invoiceBatch !== null}
        batch={invoiceBatch}
        businessName={businessName}
        currency={currency}
        onClose={() => setInvoiceBatch(null)}
      />

      <QuotePrintModal
        open={printingQuote !== null}
        quote={printingQuote}
        businessName={businessName}
        businessLogo={businessLogo}
        currency={currency}
        initialMode={printingQuoteMode}
        onClose={() => setPrintingQuote(null)}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CuadraApp />
    </ErrorBoundary>
  );
}
