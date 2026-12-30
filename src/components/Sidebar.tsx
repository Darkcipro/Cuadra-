import {
  ArrowLeftRight,
  BookOpen,
  ChefHat,
  FileSpreadsheet,
  FileText,
  Flame,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  ShoppingCart,
  X,
} from 'lucide-react';
import type { AppView } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  businessName: string;
  businessLogo?: string;
  userEmail: string | null;
  lowStockCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: AppView; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
  { id: 'produccion', label: 'Producción', icon: Flame },
  { id: 'recetas', label: 'Recetas', icon: ChefHat },
  { id: 'cotizaciones', label: 'Cotizaciones', icon: FileText },
  { id: 'inventario', label: 'Inventario', icon: Package },
  { id: 'reposicion', label: 'Reposición y stock', icon: ShoppingCart },
  { id: 'movimientos', label: 'Movimientos', icon: ArrowLeftRight },
  { id: 'contabilidad', label: 'Contabilidad', icon: BookOpen },
  { id: 'excel', label: 'Importar Excel', icon: FileSpreadsheet },
  { id: 'configuracion', label: 'Configuración', icon: Settings },
];

export function Sidebar({
  activeView,
  onNavigate,
  businessName,
  businessLogo,
  userEmail,
  lowStockCount,
  mobileOpen,
  onCloseMobile,
  onSignOut,
}: SidebarProps) {
  const handleSelect = (id: AppView) => {
    onNavigate(id);
    onCloseMobile();
  };

  const content = (
    <div className="h-full flex flex-col bg-white border-r border-slate-200 w-[248px] shrink-0">
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
        <button
          type="button"
          onClick={() => handleSelect('resumen')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          Cuadra
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menú"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-6 pt-5 pb-3 flex items-center gap-3">
        {businessLogo && (
          <img
            src={businessLogo}
            alt={`Logo de ${businessName}`}
            className="w-9 h-9 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
          />
        )}
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-400">Negocio</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900 truncate" title={businessName}>
            {businessName}
          </p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-2 space-y-0.5 overflow-y-auto" aria-label="Navegación principal">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#0F5132]/10 text-[#0F5132]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'inventario' && lowStockCount > 0 && (
                <span className="font-mono text-xs tabular-nums text-amber-700 font-medium">
                  {lowStockCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-2.5">
        <PWAInstallButton variant="sidebar" />
        {userEmail && (
          <p className="text-xs text-slate-500 truncate px-2" title={userEmail}>
            {userEmail}
          </p>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block sticky top-0 h-screen shrink-0">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
