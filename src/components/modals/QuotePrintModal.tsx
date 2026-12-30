import { FileDown, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatDateShort, formatMoney } from '../../lib/format';
import { downloadQuotePdf } from '../../lib/pdf';
import { formatPounds } from '../../lib/units';
import { QUOTE_STATUS_LABELS, type CurrencyCode, type Quote } from '../../types';

interface QuotePrintModalProps {
  open: boolean;
  quote: Quote | null;
  businessName: string;
  businessLogo?: string;
  currency: CurrencyCode;
  initialMode?: 'hoja' | 'cliente';
  onClose: () => void;
}

export function QuotePrintModal({
  open,
  quote,
  businessName,
  businessLogo,
  currency,
  initialMode,
  onClose,
}: QuotePrintModalProps) {
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'info' } | null>(null);
  const hasLines = Boolean(quote?.quoteLines && quote.quoteLines.length > 0);
  const [viewMode, setViewMode] = useState<'hoja' | 'cliente'>('hoja');

  useEffect(() => {
    if (open && quote) {
      const nextMode: 'hoja' | 'cliente' =
        initialMode === 'cliente'
          ? 'cliente'
          : quote.quoteLines && quote.quoteLines.length > 0
            ? 'hoja'
            : 'cliente';
      setViewMode(nextMode);
      setNotice(null);
    }
  }, [open, quote, initialMode]);

  if (!open || !quote) return null;

  const isClientView = viewMode === 'cliente';
  const showSpreadsheet = !isClientView && hasLines;
  const subtotalItem = Math.max(0, quote.totalPrice - quote.deliveryCost);
  const quoteLines = quote.quoteLines || [];
  const hasPackageCols = quoteLines.some(
    (l) => typeof l.packageSize === 'number' && typeof l.packagePrice === 'number'
  );
  const ingredientsRawSum = quoteLines.reduce((acc, l) => {
    if (typeof l.packageSize === 'number' && l.packageSize > 0 && typeof l.packagePrice === 'number') {
      return acc + l.quantity * (l.packagePrice / l.packageSize);
    }
    return acc + (typeof l.lineTotal === 'number' ? l.lineTotal : l.quantity * l.unitCost);
  }, 0);
  const ingredientsSum = Math.round(ingredientsRawSum * 100) / 100;
  const indirectRate = quote.indirectCostRate ?? 20;
  const indirectCostRaw = ingredientsRawSum * (indirectRate / 100);
  const indirectCost =
    typeof quote.indirectCost === 'number' && !hasPackageCols
      ? quote.indirectCost
      : Math.round(indirectCostRaw * 100) / 100;
  const totalProduction = Math.round((ingredientsRawSum + indirectCostRaw) * 100) / 100;
  const yieldUnits = typeof quote.yieldUnits === 'number' && quote.yieldUnits > 0 ? quote.yieldUnits : 0;
  const costPerYieldUnit = yieldUnits > 0 ? Math.round((subtotalItem / yieldUnits) * 100) / 100 : 0;

  const handleDownloadPdf = () => {
    setNotice(null);
    try {
      downloadQuotePdf(quote, businessName, currency, showSpreadsheet, businessLogo, isClientView);
      const pdfName = isClientView
        ? `Cotizacion-Cliente-${quote.quoteNumber}.pdf`
        : `${quote.quoteNumber}.pdf`;
      setNotice({ text: `PDF "${pdfName}" descargado.`, tone: 'ok' });
    } catch {
      setNotice({ text: 'No se pudo generar el PDF. Intenta de nuevo.', tone: 'info' });
    }
  };

  const handlePrint = () => {
    setNotice(null);
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    try {
      window.print();
      if (inIframe) {
        setNotice({
          text: 'Si la ventana de impresión no se abre en esta vista integrada, usa "Descargar PDF".',
          tone: 'info',
        });
      }
    } catch {
      setNotice({
        text: 'Esta vista bloquea la impresión directa. Usa el botón "Descargar PDF".',
        tone: 'info',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto print:static print:block print:bg-white print:p-0 print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-print-title"
    >
      <div
        className={`w-full bg-white border border-slate-200 rounded-xl overflow-hidden my-auto print:border-0 print:rounded-none print:max-w-none print:w-full ${
          showSpreadsheet ? 'max-w-4xl' : 'max-w-lg'
        }`}
      >
        {/* Modal bar (hidden on print) */}
        <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="quote-print-title" className="text-sm font-semibold text-slate-900">
              {isClientView ? 'Cotización cliente' : 'Cotización interna (costos y margen)'}
            </h2>
            {hasLines && (
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('hoja')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    viewMode === 'hoja'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cotización interna
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cliente')}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    viewMode === 'cliente'
                      ? 'bg-white text-[#0F5132] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cotización cliente
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              onClose();
            }}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable content */}
        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {businessLogo && (
                <img
                  src={businessLogo}
                  alt={`Logo de ${businessName}`}
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                />
              )}
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-slate-900">{businessName}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {isClientView
                    ? 'Repostería artesanal · Cotización para cliente'
                    : showSpreadsheet
                      ? 'Repostería artesanal · Cotización y hoja de costos'
                      : 'Repostería artesanal · Presupuesto por libra'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-mono text-xs text-slate-500 uppercase tracking-wider">
                Cotización
              </p>
              <p className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                {quote.quoteNumber}
              </p>
              {!isClientView && (
                <p className="text-xs text-slate-500 mt-1">
                  {QUOTE_STATUS_LABELS[quote.status]}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-slate-500">Cliente</p>
              <p className="font-semibold text-slate-900 mt-0.5">{quote.customerName}</p>
              {quote.eventDate && (
                <p className="text-slate-500 mt-1">
                  Entrega / Evento:{' '}
                  <span className="font-mono text-slate-800">{formatDateShort(quote.eventDate)}</span>
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="text-slate-500">Válida hasta</p>
              <p className="font-mono font-medium text-slate-900 mt-0.5">
                {formatDateShort(quote.validUntil)}
              </p>
            </div>
          </div>

          {showSpreadsheet ? (
            <div className="space-y-2">
              <div className="border-2 border-slate-900 overflow-x-auto">
                <div className="bg-slate-50 border-b border-slate-900 py-2 px-3 text-center">
                  <p className="font-bold text-sm text-slate-900">{quote.recipeName}</p>
                </div>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-900 font-bold text-slate-900 bg-white">
                      <th className="border-r border-slate-300 py-1.5 px-2 text-left whitespace-nowrap">
                        Código
                      </th>
                      <th className="border-r border-slate-300 py-1.5 px-2 text-left">
                        Ingrediente
                      </th>
                      <th className="border-r border-slate-300 py-1.5 px-2 text-right whitespace-nowrap">
                        Unidad
                      </th>
                      <th className="border-r border-slate-300 py-1.5 px-2 text-right whitespace-nowrap">
                        Cantidad
                      </th>
                      {hasPackageCols && (
                        <th className="border-r border-slate-300 py-1.5 px-2 text-right whitespace-nowrap">
                          Precio x lb
                        </th>
                      )}
                      <th className="border-r border-slate-300 py-1.5 px-2 text-right whitespace-nowrap">
                        Costo Unitario
                      </th>
                      <th className="py-1.5 px-2.5 text-right whitespace-nowrap">
                        Costo en Receta
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {quoteLines.map((line, idx) => {
                      const hasPkg =
                        typeof line.packageSize === 'number' &&
                        line.packageSize > 0 &&
                        typeof line.packagePrice === 'number';
                      const rawUnitCost = hasPkg
                        ? line.packagePrice! / line.packageSize!
                        : line.unitCost;
                      const rawTotal = hasPkg
                        ? line.quantity * rawUnitCost
                        : typeof line.lineTotal === 'number'
                          ? line.lineTotal
                          : line.quantity * line.unitCost;
                      return (
                        <tr key={`${line.code}-${idx}`} className="border-b border-slate-300">
                          <td className="border-r border-slate-300 py-1.5 px-2 font-mono text-slate-800 whitespace-nowrap">
                            {line.code}
                          </td>
                          <td className="border-r border-slate-300 py-1.5 px-2 text-slate-900">
                            {line.name}
                          </td>
                          <td className="border-r border-slate-300 py-1.5 px-2 font-mono tabular-nums text-right text-slate-700 whitespace-nowrap">
                            {hasPkg ? (
                              <>
                                {line.packageSize}{' '}
                                <span className="text-[10px] text-slate-400">{line.unit}</span>
                              </>
                            ) : (
                              line.unit
                            )}
                          </td>
                          <td className="border-r border-slate-300 py-1.5 px-2 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                            {line.quantity.toFixed(2)}
                          </td>
                          {hasPackageCols && (
                            <td className="border-r border-slate-300 py-1.5 px-2 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                              {hasPkg ? formatMoney(line.packagePrice!, currency) : '—'}
                            </td>
                          )}
                          <td className="border-r border-slate-300 py-1.5 px-2 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                            {rawUnitCost.toFixed(2)}
                          </td>
                          <td className="py-1.5 px-2.5 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                            {formatMoney(rawTotal, currency)}
                          </td>
                        </tr>
                      );
                    })}

                    <tr className="border-b border-slate-300">
                      <td className="border-r border-slate-300" />
                      <td
                        colSpan={hasPackageCols ? 5 : 4}
                        className="border-r border-slate-300 py-1.5 px-2 text-slate-900"
                      >
                        Total
                      </td>
                      <td className="py-1.5 px-2.5 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                        {formatMoney(ingredientsSum, currency)}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="border-r border-slate-300" />
                      <td
                        colSpan={hasPackageCols ? 5 : 4}
                        className="border-r border-slate-300 py-1.5 px-2 text-slate-900"
                      >
                        Costos indirectos (gas, luz, agua, desgaste, limpia)
                      </td>
                      <td className="py-1.5 px-2.5 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                        {formatMoney(indirectCost, currency)}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-900">
                      <td className="border-r border-slate-300" />
                      <td
                        colSpan={hasPackageCols ? 5 : 4}
                        className="border-r border-slate-300 py-1.5 px-2 text-slate-900"
                      >
                        Costo total de producción
                      </td>
                      <td className="py-1.5 px-2.5 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                        {formatMoney(totalProduction, currency)}
                      </td>
                    </tr>
                    <tr className="bg-emerald-50 font-bold">
                      <td className="border-r border-slate-300" />
                      <td
                        colSpan={hasPackageCols ? 5 : 4}
                        className="border-r border-slate-300 py-2 px-2 text-slate-900"
                      >
                        Precio de venta
                      </td>
                      <td className="py-2 px-2.5 font-mono tabular-nums text-right text-[#0F5132] text-sm whitespace-nowrap">
                        {formatMoney(subtotalItem, currency)}
                      </td>
                    </tr>
                    {yieldUnits > 0 && (
                      <tr className="border-t border-slate-300 bg-white">
                        <td className="border-r border-slate-300" />
                        <td
                          colSpan={hasPackageCols ? 4 : 3}
                          className="border-r border-slate-300 py-1.5 px-2"
                        />
                        <td className="border-r border-slate-300 py-1.5 px-2 text-right font-bold text-slate-900 whitespace-nowrap">
                          Costo x {yieldUnits}UND
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-right font-bold text-red-600 whitespace-nowrap">
                          {formatMoney(costPerYieldUnit, currency)}
                        </td>
                      </tr>
                    )}
                    {quote.deliveryCost > 0 && (
                      <>
                        <tr className="border-t border-slate-300">
                          <td className="border-r border-slate-300" />
                          <td
                            colSpan={hasPackageCols ? 5 : 4}
                            className="border-r border-slate-300 py-1.5 px-2 text-slate-600"
                          >
                            Envío / Entrega a domicilio
                          </td>
                          <td className="py-1.5 px-2.5 font-mono tabular-nums text-right text-slate-900 whitespace-nowrap">
                            {formatMoney(quote.deliveryCost, currency)}
                          </td>
                        </tr>
                        <tr className="border-t border-slate-900 bg-slate-50 font-bold">
                          <td className="border-r border-slate-300" />
                          <td
                            colSpan={hasPackageCols ? 5 : 4}
                            className="border-r border-slate-300 py-2 px-2 text-slate-900"
                          >
                            Total final con envío
                          </td>
                          <td className="py-2 px-2.5 font-mono tabular-nums text-right text-[#0F5132] text-sm whitespace-nowrap">
                            {formatMoney(quote.totalPrice, currency)}
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
              {hasPackageCols && (
                <p className="text-[10px] text-slate-500 text-right font-mono">
                  Fórmula: Costo Unitario = Precio x lb ÷ Unidad · Costo en Receta = Cantidad × Costo Unitario
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Descripción</th>
                      <th className="py-2.5 px-3 text-right">Peso</th>
                      <th className="py-2.5 px-4 text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{quote.recipeName}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Sabor: {quote.flavor}
                          {yieldUnits > 0 ? ` · Cantidad: ${yieldUnits} UND` : ''}
                        </p>
                        {quote.notes && (
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">{quote.notes}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatPounds(quote.pounds)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                        {formatMoney(subtotalItem, currency)}
                      </td>
                    </tr>
                    {quote.deliveryCost > 0 && (
                      <tr>
                        <td className="py-2.5 px-4 text-xs text-slate-600" colSpan={2}>
                          Envío / Entrega a domicilio
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                          {formatMoney(quote.deliveryCost, currency)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-baseline justify-between pt-2 border-t border-slate-200">
                <span className="text-sm font-medium text-slate-600">Total cotizado</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-[#0F5132]">
                  {formatMoney(quote.totalPrice, currency)}
                </span>
              </div>
            </>
          )}

          {showSpreadsheet && quote.notes && (
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong className="text-slate-800">Notas:</strong> {quote.notes}
            </p>
          )}

          <p className="text-[11px] text-slate-400 text-center pt-1 leading-relaxed">
            Esta cotización es válida hasta el {formatDateShort(quote.validUntil)}. Precios sujetos a cambios después de esa fecha.
          </p>
        </div>

        {notice && (
          <div
            className={`mx-6 mb-3 px-3.5 py-2 text-xs rounded-lg border print:hidden ${
              notice.tone === 'ok'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-amber-50 text-amber-900 border-amber-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Actions (hidden on print) */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5 print:hidden">
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              onClose();
            }}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors"
          >
            <FileDown className="w-4 h-4" aria-hidden="true" />
            {isClientView ? 'Descargar PDF cliente' : 'Descargar PDF interno'}
          </button>
        </div>
      </div>
    </div>
  );
}
