import { FileDown, Printer, X } from 'lucide-react';
import { useState } from 'react';
import { formatDateShort, formatMoney } from '../../lib/format';
import { downloadInvoicePdf } from '../../lib/pdf';
import { formatPounds } from '../../lib/units';
import type { CurrencyCode, ProductionBatch } from '../../types';

interface InvoiceModalProps {
  open: boolean;
  batch: ProductionBatch | null;
  businessName: string;
  currency: CurrencyCode;
  onClose: () => void;
}

export function InvoiceModal({
  open,
  batch,
  businessName,
  currency,
  onClose,
}: InvoiceModalProps) {
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'info' } | null>(null);

  if (!open || !batch) return null;

  const isPaid = batch.paymentStatus === 'pagado';
  const saleAmount = batch.salePrice || 0;

  const handleDownloadPdf = () => {
    setNotice(null);
    try {
      downloadInvoicePdf(batch, businessName, currency);
      setNotice({
        text: `PDF "${batch.invoiceNumber || 'factura'}.pdf" descargado.`,
        tone: 'ok',
      });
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
      aria-labelledby="invoice-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden my-auto print:border-0 print:rounded-none print:max-w-none print:w-full">
        {/* Top bar (hidden on print) */}
        <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between print:hidden">
          <h2 id="invoice-modal-title" className="text-sm font-semibold text-slate-900">
            Comprobante de facturación
          </h2>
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

        {/* Printable Invoice Body */}
        <div className="p-8 space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <h3 className="text-xl font-bold text-slate-900">{businessName}</h3>
              <p className="text-xs text-slate-500 mt-1">Repostería artesanal · Producción por libra</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-xs text-slate-500 uppercase tracking-wider">Factura</p>
              <p className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                {batch.invoiceNumber || 'SIN-NUM'}
              </p>
              <p className="font-mono text-xs text-slate-500 mt-1">
                {formatDateShort(batch.productionDate)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-slate-500">Cliente / Pedido</p>
              <p className="font-medium text-slate-900 mt-0.5">
                {batch.customerOrOrder || 'Cliente de mostrador'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-slate-500">Estado de pago</p>
              <p
                className={`font-semibold mt-0.5 uppercase tracking-wide ${
                  isPaid ? 'text-[#0F5132]' : 'text-amber-700'
                }`}
              >
                {isPaid ? 'PAGADO' : 'PENDIENTE DE PAGO'}
              </p>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Descripción</th>
                  <th className="py-2.5 px-3 text-right">Peso</th>
                  <th className="py-2.5 px-4 text-right">Importe</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-slate-900">{batch.recipeName}</p>
                    <p className="text-xs text-slate-500 mt-0.5">Sabor: {batch.flavor}</p>
                    {batch.notes && (
                      <p className="text-xs text-slate-400 mt-0.5">{batch.notes}</p>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatPounds(batch.pounds)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                    {formatMoney(saleAmount, currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="flex items-baseline justify-between pt-2 border-t border-slate-200">
            <span className="text-sm font-medium text-slate-600">Total</span>
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatMoney(saleAmount, currency)}
            </span>
          </div>

          <p className="text-[11px] text-slate-400 text-center pt-2">
            Comprobante generado automáticamente desde Cuadra · Gracias por tu pedido.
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
            Descargar PDF
          </button>
        </div>
      </div>
    </div>
  );
}
