import { Download, Share, Smartphone, SquarePlus, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'settings';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isStandalone, isIOS, canPromptNative, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isStandalone) {
    if (variant === 'settings') {
      return (
        <p className="text-xs font-medium text-[#0F5132]">
          Ya estás usando Cuadra instalada como aplicación en este dispositivo.
        </p>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (canPromptNative) {
      const result = await promptInstall();
      if (result === 'accepted') return;
    }
    setShowGuide(true);
  };

  const buttonLabel = canPromptNative
    ? 'Instalar app'
    : isIOS
      ? 'Instalar en iPhone'
      : 'Instalar en iPhone / PC';

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
        >
          {isIOS ? (
            <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{buttonLabel}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors whitespace-nowrap"
        >
          {isIOS ? (
            <Smartphone className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Download className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{buttonLabel}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="pwa-guide-title" className="text-base font-semibold text-slate-900">
                  Instalar Cuadra en iPhone y PC
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Sin App Store y sin costo. Al iniciar sesión con tu misma cuenta de Google, todo se mantiene sincronizado en tiempo real.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar instrucciones"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-xs font-semibold text-slate-900">En iPhone (usando Safari)</p>
                <ol className="space-y-2 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-[#0F5132]">1.</span>
                    <span>Abre esta misma página en <strong>Safari</strong>.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-[#0F5132]">2.</span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      Toca el botón <strong>Compartir</strong>
                      <Share className="w-3.5 h-3.5 text-slate-500 inline" aria-hidden="true" />
                      en la barra inferior.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-[#0F5132]">3.</span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      Elige <strong>Agregar a pantalla de inicio</strong>
                      <SquarePlus className="w-3.5 h-3.5 text-slate-500 inline" aria-hidden="true" />
                      y confirma con <strong>Agregar</strong>.
                    </span>
                  </li>
                </ol>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="text-xs font-semibold text-slate-900">En PC (Chrome o Edge)</p>
                <p className="text-xs text-slate-700">
                  Haz clic en el ícono de <strong>instalar</strong> en la barra de direcciones del navegador o en el menú <strong>Guardar y compartir → Instalar Cuadra</strong>.
                </p>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Consejo: si en iPhone el inicio de sesión de Google no abre la ventana emergente dentro de la app instalada, inicia sesión primero desde Safari o permite ventanas emergentes para este sitio en Ajustes → Safari.
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
