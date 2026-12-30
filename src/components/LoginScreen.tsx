import { ArrowRight, BookOpen, FileSpreadsheet, PackageCheck } from 'lucide-react';
import { useState } from 'react';

interface LoginScreenProps {
  onSignIn: () => Promise<void>;
  error: string | null;
}

export function LoginScreen({ onSignIn, error }: LoginScreenProps) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      await onSignIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-stretch">
      {/* Editorial visual split (desktop) */}
      <div className="hidden lg:block lg:w-1/2 relative overflow-hidden bg-slate-900">
        <img
          src="/src/assets/images/login_ledger_workspace_1798422231310.jpg"
          alt="Cuaderno de inventario y estantería organizada de un pequeño negocio"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 max-w-lg text-white">
          <p className="text-sm font-medium text-slate-200 tracking-wide">
            Cuadra · Repostería
          </p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight text-white">
            Cada libra de bizcocho descuenta sus ingredientes al instante.
          </h2>
          <p className="mt-3 text-sm text-slate-200/90 leading-relaxed">
            Controla tu despensa desde 0, escala recetas tradicionales por sabor o relleno y lleva tus gastos por libra y contabilidad en un solo lugar.
          </p>
        </div>
      </div>

      {/* Sign-in workspace column */}
      <div className="w-full lg:w-1/2 flex flex-col justify-between p-8 sm:p-12 lg:p-16 bg-white">
        <div className="flex items-center justify-between">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900">
            Cuadra
          </span>
        </div>

        <div className="w-full max-w-md mx-auto my-12">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 leading-tight">
            Control total para tu negocio de repostería
          </h1>
          <p className="mt-4 text-base text-slate-600 leading-relaxed">
            Inicia sesión para cargar los 39 insumos esenciales en 0, recetas tradicionales de 1 lb y el control de gastos por libras en tu cuenta privada.
          </p>

          <div className="mt-8 space-y-4 border-y border-slate-200 py-6">
            <div className="flex items-start gap-3">
              <PackageCheck className="w-5 h-5 text-[#0F5132] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-slate-900">Automatización por libra y sabor</p>
                <p className="text-sm text-slate-500">Al hornear 0.5, 1, 2 o 5 lb se descuenta harina, azúcar, huevos, rellenos y empaque.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <BookOpen className="w-5 h-5 text-[#0F5132] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-slate-900">Contabilidad y gastos por libra</p>
                <p className="text-sm text-slate-500">Registra costos por producción, ventas por pedido y balance mensual real.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="w-5 h-5 text-[#0F5132] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-slate-900">Importación y exportación Excel</p>
                <p className="text-sm text-slate-500">Sube tu hoja .xlsx o .csv; las columnas de precio se ignoran automáticamente.</p>
              </div>
            </div>
          </div>

          {error && (
            <div className="mt-6 p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleClick}
            disabled={loading}
            className="mt-8 w-full inline-flex items-center justify-center gap-2.5 py-3 px-5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {loading ? 'Conectando...' : 'Continuar con Google'}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <p className="mt-4 text-xs text-slate-500 leading-relaxed">
            Cada cuenta mantiene su inventario y su libro contable completamente separados y privados.
          </p>
        </div>

        <p className="text-xs text-slate-400">
          Cuadra · Gestión de inventario y contabilidad básica
        </p>
      </div>
    </div>
  );
}
