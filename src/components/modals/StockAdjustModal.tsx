import { Minus, Plus, RefreshCw, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { StockAdjustInput } from '../../lib/dataService';
import { formatQty } from '../../lib/format';
import { roundQty, todayISO } from '../../lib/validation';
import {
  FIELD_LIMITS,
  PAYMENT_METHOD_LABELS,
  REASON_SUGGESTIONS,
  type CurrencyCode,
  type InventoryItem,
  type MovementType,
  type PaymentMethod,
  type TransactionStatus,
} from '../../types';

interface StockAdjustModalProps {
  open: boolean;
  item: InventoryItem | null;
  initialMode: MovementType;
  currency: CurrencyCode;
  onClose: () => void;
  onConfirm: (item: InventoryItem, input: StockAdjustInput) => Promise<void>;
}

export function StockAdjustModal({
  open,
  item,
  initialMode,
  currency,
  onClose,
  onConfirm,
}: StockAdjustModalProps) {
  const [mode, setMode] = useState<MovementType>(initialMode);
  const [amount, setAmount] = useState('1');
  const [reason, setReason] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');
  const [movementDate, setMovementDate] = useState(todayISO());
  const [logAccounting, setLogAccounting] = useState(false);
  const [txAmount, setTxAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [txStatus, setTxStatus] = useState<TransactionStatus>('pagado');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !item) return;
    setMode(initialMode);
    setAmount(initialMode === 'ajuste' ? String(item.quantity) : '1');
    setReason(REASON_SUGGESTIONS[initialMode][0]);
    setAssignedTo('');
    setNotes('');
    setMovementDate(todayISO());
    setLogAccounting(false);
    setTxAmount('');
    setPaymentMethod('efectivo');
    setTxStatus('pagado');
    setError('');
  }, [open, item, initialMode]);

  if (!open || !item) return null;

  const parsedAmount = Number(amount);
  const validNum = !Number.isNaN(parsedAmount) && parsedAmount >= 0;
  let projectedQty = item.quantity;
  if (validNum) {
    if (mode === 'entrada') projectedQty = roundQty(item.quantity + parsedAmount);
    else if (mode === 'salida') projectedQty = Math.max(0, roundQty(item.quantity - parsedAmount));
    else projectedQty = roundQty(parsedAmount);
  }
  const exceedsStock = mode === 'salida' && validNum && parsedAmount > item.quantity;

  const handleSwitchMode = (next: MovementType) => {
    setMode(next);
    setReason(REASON_SUGGESTIONS[next][0]);
    setAmount(next === 'ajuste' ? String(item.quantity) : '1');
    if (next === 'ajuste') setLogAccounting(false);
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (Number.isNaN(parsedAmount) || (mode === 'ajuste' ? parsedAmount < 0 : parsedAmount <= 0)) {
      setError(
        mode === 'ajuste'
          ? 'Ingresa un conteo físico igual o mayor a 0.'
          : 'Ingresa una cantidad mayor a 0.'
      );
      return;
    }
    if (exceedsStock) {
      setError(`Solo hay ${formatQty(item.quantity)} ${item.unit} disponibles.`);
      return;
    }

    let parsedTxAmount: number | undefined;
    if (logAccounting && mode !== 'ajuste') {
      const n = Number(txAmount);
      if (Number.isNaN(n) || n <= 0) {
        setError('Ingresa un monto contable válido mayor a 0 o desactiva el registro contable.');
        return;
      }
      parsedTxAmount = n;
    }

    setSaving(true);
    try {
      await onConfirm(item, {
        mode,
        amount: parsedAmount,
        reason: reason.trim() || REASON_SUGGESTIONS[mode][0],
        assignedTo: assignedTo.trim(),
        notes: notes.trim(),
        movementDate,
        createTransaction: logAccounting && mode !== 'ajuste',
        transactionAmount: parsedTxAmount,
        paymentMethod,
        transactionStatus: txStatus,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el stock.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="min-w-0">
            <h2 id="stock-modal-title" className="text-lg font-semibold text-slate-900 truncate">
              {item.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {item.sku} · Disponible actual: {formatQty(item.quantity)} {item.unit}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {/* Segmented action selector */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => handleSwitchMode('entrada')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'entrada'
                  ? 'bg-white text-[#0F5132] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Sumar stock
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('salida')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'salida'
                  ? 'bg-white text-red-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              Restar / Asignar
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('ajuste')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'ajuste'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Fijar exacto
            </button>
          </div>

          {error && (
            <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="adj-amount" className="block text-sm font-medium text-slate-700">
                {mode === 'entrada'
                  ? `Cantidad a sumar (${item.unit})`
                  : mode === 'salida'
                  ? `Cantidad a restar (${item.unit})`
                  : `Nuevo stock total (${item.unit})`}
              </label>
              <input
                id="adj-amount"
                type="number"
                step="any"
                min={mode === 'ajuste' ? '0' : '0.001'}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-base font-mono tabular-nums border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>

            <div>
              <label htmlFor="adj-date" className="block text-sm font-medium text-slate-700">
                Fecha
              </label>
              <input
                id="adj-date"
                type="date"
                required
                value={movementDate}
                onChange={(e) => setMovementDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
          </div>

          {/* Projection line */}
          <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-sm">
            <span className="text-slate-600">Stock resultante</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                exceedsStock ? 'text-red-700' : projectedQty <= item.minStock ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {formatQty(item.quantity)} → {exceedsStock ? 'Insuficiente' : `${formatQty(projectedQty)} ${item.unit}`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="adj-reason" className="block text-sm font-medium text-slate-700">
                Motivo
              </label>
              <input
                id="adj-reason"
                list="adj-reasons-list"
                maxLength={FIELD_LIMITS.reason}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
              <datalist id="adj-reasons-list">
                {REASON_SUGGESTIONS[mode].map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="adj-assigned" className="block text-sm font-medium text-slate-700">
                {mode === 'entrada' ? 'Origen / Proveedor (opcional)' : 'Asignado a / Destino (opcional)'}
              </label>
              <input
                id="adj-assigned"
                type="text"
                maxLength={FIELD_LIMITS.assignedTo}
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                placeholder={mode === 'entrada' ? 'Ej. Bodega central' : 'Ej. Cliente, área o pedido'}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="adj-notes" className="block text-sm font-medium text-slate-700">
              Notas (opcional)
            </label>
            <input
              id="adj-notes"
              type="text"
              maxLength={FIELD_LIMITS.notes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Referencia, número de guía o detalle"
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>

          {/* Optional link to accounting */}
          {mode !== 'ajuste' && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={logAccounting}
                  onChange={(e) => setLogAccounting(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#0F5132] focus:ring-[#0F5132]"
                />
                <span className="text-sm text-slate-700">
                  Registrar también en Contabilidad (opcional)
                  <span className="block text-xs text-slate-500">
                    {mode === 'salida'
                      ? 'Crea un ingreso por esta salida si hubo venta.'
                      : 'Crea un gasto por esta reposición si hubo compra.'}
                  </span>
                </span>
              </label>

              {logAccounting && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pl-6">
                  <div>
                    <label htmlFor="adj-tx-amt" className="block text-xs font-medium text-slate-600">
                      Monto total ({currency})
                    </label>
                    <input
                      id="adj-tx-amt"
                      type="number"
                      step="any"
                      min="0.01"
                      value={txAmount}
                      onChange={(e) => setTxAmount(e.target.value)}
                      placeholder="0.00"
                      className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="adj-tx-pm" className="block text-xs font-medium text-slate-600">
                      Medio de pago
                    </label>
                    <select
                      id="adj-tx-pm"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="mt-1 w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white outline-none"
                    >
                      {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                        <option key={pm} value={pm}>
                          {PAYMENT_METHOD_LABELS[pm]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="adj-tx-status" className="block text-xs font-medium text-slate-600">
                      Estado
                    </label>
                    <select
                      id="adj-tx-status"
                      value={txStatus}
                      onChange={(e) => setTxStatus(e.target.value as TransactionStatus)}
                      className="mt-1 w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white outline-none"
                    >
                      <option value="pagado">Pagado</option>
                      <option value="pendiente">Pendiente</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || exceedsStock}
              className={`px-5 py-2 text-sm font-medium text-white disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap ${
                mode === 'salida'
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-[#0F5132] hover:bg-[#0B3D26]'
              }`}
            >
              {saving
                ? 'Aplicando...'
                : mode === 'entrada'
                ? 'Confirmar entrada'
                : mode === 'salida'
                ? 'Confirmar salida'
                : 'Guardar ajuste'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
