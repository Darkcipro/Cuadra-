import { ImagePlus, LogOut, Smartphone, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { compressBusinessLogo } from '../lib/imageUtils';
import { CURRENCY_OPTIONS, FIELD_LIMITS, type CurrencyCode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  businessName: string;
  businessLogo: string;
  currency: CurrencyCode;
  defaultMinStock: number;
  userEmail: string | null;
  onSave: (data: {
    businessName: string;
    logoDataUrl: string;
    currency: CurrencyCode;
    defaultMinStock: number;
  }) => Promise<void>;
  onSignOut: () => void;
}

export function SettingsView({
  businessName,
  businessLogo,
  currency,
  defaultMinStock,
  userEmail,
  onSave,
  onSignOut,
}: SettingsViewProps) {
  const [name, setName] = useState(businessName);
  const [logo, setLogo] = useState(businessLogo);
  const [curr, setCurr] = useState<CurrencyCode>(currency);
  const [minStock, setMinStock] = useState(String(defaultMinStock));
  const [saving, setSaving] = useState(false);
  const [processingLogo, setProcessingLogo] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setName(businessName);
    setLogo(businessLogo);
    setCurr(currency);
    setMinStock(String(defaultMinStock));
  }, [businessName, businessLogo, currency, defaultMinStock]);

  const handlePickLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setProcessingLogo(true);
    try {
      const compressed = await compressBusinessLogo(file);
      setLogo(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    } finally {
      setProcessingLogo(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const numMin = Number(minStock);
    if (!name.trim()) {
      setError('El nombre del negocio es obligatorio.');
      return;
    }
    if (Number.isNaN(numMin) || numMin < 0) {
      setError('El stock mínimo por defecto debe ser igual o mayor a 0.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        businessName: name.trim(),
        logoDataUrl: logo,
        currency: curr,
        defaultMinStock: numMin,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  const initials = (name.trim() || 'MR')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="max-w-2xl space-y-6">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">Datos del negocio</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Personaliza la foto de perfil de tu negocio, el nombre y la moneda. Esta imagen también aparecerá en las cotizaciones y PDF para clientes.
          </p>
        </div>

        {error && (
          <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        {/* Business Profile Photo / Logo */}
        <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-slate-100">
          {logo ? (
            <img
              src={logo}
              alt={`Logo de ${name || 'tu negocio'}`}
              className="w-20 h-20 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-lg font-bold text-slate-400 shrink-0">
              {initials}
            </div>
          )}

          <div className="space-y-2 min-w-0">
            <p className="text-sm font-medium text-slate-800">Foto de perfil / logo del negocio</p>
            <p className="text-xs text-slate-500">
              Se ajusta automáticamente para mostrarse en el menú y en las cotizaciones del cliente (JPG, PNG o WebP).
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handlePickLogo(e)}
                className="sr-only"
              />
              <button
                type="button"
                disabled={processingLogo}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors disabled:opacity-60"
              >
                <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                {processingLogo ? 'Procesando...' : logo ? 'Cambiar foto' : 'Subir foto'}
              </button>
              {logo && (
                <button
                  type="button"
                  onClick={() => setLogo('')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 border border-red-200 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Quitar
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="cfg-name" className="block text-sm font-medium text-slate-700">
            Nombre del negocio
          </label>
          <input
            id="cfg-name"
            type="text"
            required
            maxLength={FIELD_LIMITS.businessName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cfg-currency" className="block text-sm font-medium text-slate-700">
              Moneda para contabilidad
            </label>
            <select
              id="cfg-currency"
              value={curr}
              onChange={(e) => setCurr(e.target.value as CurrencyCode)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
            >
              {CURRENCY_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cfg-min" className="block text-sm font-medium text-slate-700">
              Stock mínimo por defecto
            </label>
            <input
              id="cfg-min"
              type="number"
              step="any"
              min="0"
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end border-t border-slate-100">
          <button
            type="submit"
            disabled={saving || processingLogo}
            className="px-5 py-2 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {saving ? 'Guardando...' : 'Guardar configuración'}
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0F5132] shrink-0">
            <Smartphone className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              App en iPhone y PC (sincronización en tiempo real)
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Todos tus datos (inventario, recetas, precios y cotizaciones) se sincronizan automáticamente al instante entre tu iPhone y tu PC cuando usas la misma cuenta de Google. Puedes agregar Cuadra a tu pantalla de inicio sin pagar ni pasar por la App Store.
            </p>
          </div>
        </div>
        <div>
          <PWAInstallButton variant="settings" />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Sesión de usuario</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {userEmail ? `Conectado como ${userEmail}` : 'Sesión activa de Google'}
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}
