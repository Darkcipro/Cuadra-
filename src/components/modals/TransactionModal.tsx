import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { TransactionFormInput } from '../../lib/dataService';
import { todayISO } from '../../lib/validation';
import {
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  INCOME_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  type CurrencyCode,
  type PaymentMethod,
  type Transaction,
  type TransactionStatus,
  type TransactionType,
} from '../../types';

interface TransactionModalProps {
  open: boolean;
  editingTx: Transaction | null;
  initialType: TransactionType;
  currency: CurrencyCode;
  onClose: () => void;
  onSave: (input: TransactionFormInput) => Promise<void>;
}

export function TransactionModal({
  open,
  editingTx,
  initialType,
  currency,
  onClose,
  onSave,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>(initialType);
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [status, setStatus] = useState<TransactionStatus>('pagado');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTx) {
      setType(editingTx.type);
      setDate(editingTx.date);
      setCategory(editingTx.category);
      setDescription(editingTx.description);
      setAmount(String(editingTx.amount));
      setPaymentMethod(editingTx.paymentMethod);
      setStatus(editingTx.status);
      setReference(editingTx.reference || '');
      setNotes(editingTx.notes || '');
    } else {
      setType(initialType);
      setDate(todayISO());
      setCategory(initialType === 'ingreso' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
      setDescription('');
      setAmount('');
      setPaymentMethod('efectivo');
      setStatus('pagado');
      setReference('');
      setNotes('');
    }
    setError('');
  }, [open, editingTx, initialType]);

  if (!open) return null;

  const categoryOptions = type === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (next: TransactionType) => {
    setType(next);
    const list = next === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!list.includes(category)) {
      setCategory(list[0]);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const amt = Number(amount);
    if (Number.isNaN(amt) || amt <= 0) {
      setError('Ingresa un monto mayor a cero.');
      return;
    }
    if (!description.trim()) {
      setError('Escribe un concepto o descripción.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        type,
        date,
        category: category.trim() || categoryOptions[0],
        description: description.trim(),
        amount: amt,
        paymentMethod,
        status,
        reference: reference.trim(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el registro contable.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="tx-modal-title" className="text-lg font-semibold text-slate-900">
            {editingTx ? 'Editar movimiento contable' : 'Nuevo registro contable'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => handleTypeChange('ingreso')}
              className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                type === 'ingreso'
                  ? 'bg-white text-[#0F5132] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ingreso (+)
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('gasto')}
              className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                type === 'gasto'
                  ? 'bg-white text-red-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Gasto (−)
            </button>
          </div>

          {error && (
            <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-amount" className="block text-sm font-medium text-slate-700">
                Monto ({currency})
              </label>
              <input
                id="tx-amount"
                type="number"
                step="any"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="mt-1 w-full px-3 py-2 text-base font-mono tabular-nums border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-sm font-medium text-slate-700">
                Fecha
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tx-desc" className="block text-sm font-medium text-slate-700">
              Descripción / Concepto
            </label>
            <input
              id="tx-desc"
              type="text"
              required
              maxLength={FIELD_LIMITS.description}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={type === 'ingreso' ? 'Ej. Venta directa en mostrador' : 'Ej. Pago factura de proveedor'}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-category" className="block text-sm font-medium text-slate-700">
                Categoría
              </label>
              <input
                id="tx-category"
                list="tx-cat-list"
                maxLength={FIELD_LIMITS.category}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
              <datalist id="tx-cat-list">
                {categoryOptions.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="tx-method" className="block text-sm font-medium text-slate-700">
                Medio de pago
              </label>
              <select
                id="tx-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                  <option key={pm} value={pm}>
                    {PAYMENT_METHOD_LABELS[pm]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-status" className="block text-sm font-medium text-slate-700">
                Estado
              </label>
              <select
                id="tx-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:border-[#0F5132] outline-none"
              >
                <option value="pagado">Pagado</option>
                <option value="pendiente">Pendiente ({type === 'ingreso' ? 'por cobrar' : 'por pagar'})</option>
              </select>
            </div>

            <div>
              <label htmlFor="tx-ref" className="block text-sm font-medium text-slate-700">
                Referencia / Factura (opcional)
              </label>
              <input
                id="tx-ref"
                type="text"
                maxLength={FIELD_LIMITS.reference}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ej. FAC-042"
                className="mt-1 w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tx-notes" className="block text-sm font-medium text-slate-700">
              Notas (opcional)
            </label>
            <textarea
              id="tx-notes"
              rows={2}
              maxLength={FIELD_LIMITS.notes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none resize-none"
            />
          </div>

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
              disabled={saving}
              className={`px-5 py-2 text-sm font-medium text-white disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap ${
                type === 'gasto'
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-[#0F5132] hover:bg-[#0B3D26]'
              }`}
            >
              {saving ? 'Guardando...' : editingTx ? 'Guardar cambios' : 'Registrar movimiento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
