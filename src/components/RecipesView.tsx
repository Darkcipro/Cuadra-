import { Calculator, Database, Flame, Layers, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MESA_DE_POSTRES_RECIPES } from '../lib/bakeryCatalog';
import { formatMoney, formatQty } from '../lib/format';
import { formatPounds, formatWeightHint } from '../lib/units';
import type { CurrencyCode, Recipe } from '../types';

interface RecipesViewProps {
  recipes: Recipe[];
  currency: CurrencyCode;
  loading: boolean;
  onAddNew: () => void;
  onEdit: (recipe: Recipe) => void;
  onDelete: (recipe: Recipe) => void;
  onBake: (recipe: Recipe) => void;
  onQuote: (recipe: Recipe) => void;
  onSeedBakery: () => Promise<void>;
  onSeedMesaDePostres: () => Promise<void>;
}

const MESA_CATEGORY = 'Mesa de Postres';

export function RecipesView({
  recipes,
  currency,
  loading,
  onAddNew,
  onEdit,
  onDelete,
  onBake,
  onQuote,
  onSeedBakery,
  onSeedMesaDePostres,
}: RecipesViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('todas');
  const [seeding, setSeeding] = useState(false);
  const [seedingMesa, setSeedingMesa] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>();
    recipes.forEach((r) => set.add(r.category));
    set.add(MESA_CATEGORY);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [recipes]);

  const missingMesaCount = useMemo(() => {
    const existing = new Set(recipes.map((r) => r.name.toLowerCase().trim()));
    return MESA_DE_POSTRES_RECIPES.filter((s) => !existing.has(s.name.toLowerCase().trim())).length;
  }, [recipes]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return recipes.filter((r) => {
      if (categoryFilter !== 'todas' && r.category !== categoryFilter) return false;
      if (!term) return true;
      return (
        r.name.toLowerCase().includes(term) ||
        r.flavor.toLowerCase().includes(term) ||
        r.category.toLowerCase().includes(term) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(term))
      );
    });
  }, [recipes, search, categoryFilter]);

  const traditionalRecipes = useMemo(
    () => filtered.filter((r) => r.category !== MESA_CATEGORY),
    [filtered]
  );
  const mesaDePostresRecipes = useMemo(
    () => filtered.filter((r) => r.category === MESA_CATEGORY),
    [filtered]
  );

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedBakery();
    } finally {
      setSeeding(false);
    }
  };

  const handleSeedMesa = async () => {
    setSeedingMesa(true);
    try {
      await onSeedMesaDePostres();
    } finally {
      setSeedingMesa(false);
    }
  };

  const renderRecipeCard = (recipe: Recipe) => {
    const tiers = recipe.priceTiers && recipe.priceTiers.length > 0 ? recipe.priceTiers : [];
    return (
      <div
        key={recipe.id}
        className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
      >
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                {recipe.category} · {recipe.flavor} · Base {formatPounds(recipe.basePounds)}
              </p>
              <h3 className="mt-1 text-base font-semibold text-slate-900">{recipe.name}</h3>
              {recipe.yieldNote && (
                <p className="mt-1 text-xs text-slate-500">{recipe.yieldNote}</p>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onEdit(recipe)}
                title="Editar receta y precios"
                aria-label={`Editar ${recipe.name}`}
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(recipe)}
                title="Eliminar receta"
                aria-label={`Eliminar ${recipe.name}`}
                className="p-2 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Price tiers summary from 1/4 lb */}
          <div className="mt-4 pt-3 border-t border-slate-100">
            {tiers.length > 0 ? (
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
                <span className="font-medium text-slate-500">Precios desde 1/4 lb:</span>
                {tiers.map((t) => (
                  <span key={t.pounds} className="font-mono tabular-nums text-slate-800">
                    <span className="text-slate-500">{formatPounds(t.pounds)}:</span>{' '}
                    <span className="font-semibold text-[#0F5132]">
                      {t.price > 0 ? formatMoney(t.price, currency) : `Costo ${formatMoney(t.cost, currency)}`}
                    </span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Sin precios establecidos · Edita la receta o importa «Costo de producción» en Excel.
              </p>
            )}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="text-xs font-medium text-slate-500 mb-2">
              Ingredientes por {formatPounds(recipe.basePounds)} ({recipe.ingredients.length})
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
              {recipe.ingredients.map((ing, idx) => {
                const hint = formatWeightHint(ing.quantityPerBase, ing.unit);
                return (
                  <li key={`${ing.sku}-${idx}`} className="flex items-center justify-between gap-2 py-0.5">
                    <span className="text-slate-700 truncate">{ing.name}</span>
                    <span className="font-mono tabular-nums text-slate-900 font-medium shrink-0">
                      {formatQty(ing.quantityPerBase)} {ing.unit}
                      {hint ? <span className="text-slate-400 font-normal"> ({hint})</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {recipe.instructions && (
            <p className="mt-4 text-xs text-slate-500 leading-relaxed border-t border-slate-100 pt-3">
              {recipe.instructions}
            </p>
          )}
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onQuote(recipe)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
            Cotizar
          </button>
          <button
            type="button"
            onClick={() => onBake(recipe)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            Hornear y facturar
          </button>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-56 bg-white border border-slate-200 rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar receta, sabor o ingrediente..."
              aria-label="Buscar recetas"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrar recetas por categoría"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
          >
            <option value="todas">Todas las categorías</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {missingMesaCount > 0 && recipes.length > 0 && (
            <button
              type="button"
              onClick={handleSeedMesa}
              disabled={seedingMesa}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F5132] border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              {seedingMesa ? 'Agregando...' : `Agregar Mesa de Postres (${missingMesaCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            {seeding ? 'Cargando...' : 'Cargar base repostería (en 0)'}
          </button>
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Nueva receta
          </button>
        </div>
      </div>

      {recipes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900">
            Configura tus recetas tradicionales por libra
          </h3>
          <p className="mt-2 text-sm text-slate-500 max-w-lg mx-auto">
            Carga automáticamente las 6 recetas clásicas de 1 lb, el subgrupo <strong>Mesa de Postres</strong> (Deditos de Novia, Alfajores, Tres Leches y Tiramisú) y los 39 ingredientes esenciales de repostería en 0.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              {seeding ? 'Cargando...' : 'Cargar base, recetas y Mesa de Postres'}
            </button>
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Crear receta manual
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Subgrupo principal: Bizcochos y recetas tradicionales */}
          {(categoryFilter === 'todas' || categoryFilter !== MESA_CATEGORY) &&
            traditionalRecipes.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Recetas tradicionales ({traditionalRecipes.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Bizcochos y fórmulas clásicas calibradas por libra
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                  {traditionalRecipes.map(renderRecipeCard)}
                </div>
              </section>
            )}

          {/* Subgrupo: Mesa de Postres */}
          {(categoryFilter === 'todas' || categoryFilter === MESA_CATEGORY) && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2.5">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#0F5132]" aria-hidden="true" />
                    Subgrupo: Mesa de Postres ({mesaDePostresRecipes.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Deditos de Novia, Alfajores, Tres Leches y Tiramisú vinculados a tu inventario
                  </p>
                </div>
                {missingMesaCount > 0 && (
                  <button
                    type="button"
                    onClick={handleSeedMesa}
                    disabled={seedingMesa}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    {seedingMesa
                      ? 'Agregando...'
                      : `Agregar las ${missingMesaCount} recetas`}
                  </button>
                )}
              </div>

              {mesaDePostresRecipes.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center">
                  <p className="text-sm font-medium text-slate-800">
                    Aún no has cargado el subgrupo Mesa de Postres
                  </p>
                  <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                    Agrega <strong>Deditos de Novia</strong>, <strong>Alfajores</strong>,{' '}
                    <strong>Tres Leches (Mesa de Postres)</strong> y <strong>Tiramisú</strong> usando los ingredientes ya registrados en tu inventario.
                  </p>
                  <button
                    type="button"
                    onClick={handleSeedMesa}
                    disabled={seedingMesa}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    {seedingMesa ? 'Agregando...' : 'Cargar Mesa de Postres'}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                  {mesaDePostresRecipes.map(renderRecipeCard)}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

