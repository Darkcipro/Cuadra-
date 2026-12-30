import { Download, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { exportMovementsToExcel } from '../lib/excel';
import { formatDateShort, formatQty } from '../lib/format';
import { MOVEMENT_TYPE_LABELS, type MovementType, type StockMovement } from '../types';

interface MovementsViewProps {
  movements: StockMovement[];
  loading: boolean;
  onDelete: (movement: StockMovement) => void;
}

type FilterType = 'todos' | MovementType;

export function MovementsView({ movements, loading, onDelete }: MovementsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<FilterType>('todos');

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== 'todos' && m.type !== typeFilter) return false;
      if (!term) return true;
      return (
        m.itemName.toLowerCase().includes(term) ||
        m.itemSku.toLowerCase().includes(term) ||
        m.reason.toLowerCase().includes(term) ||
        (m.assignedTo || '').toLowerCase().includes(term) ||
        (m.notes || '').toLowerCase().includes(term)
      );
    });
  }, [movements, search, typeFilter]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 animate-pulse">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-11 bg-slate-100 rounded-md" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar artículo, motivo o destinatario..."
              aria-label="Buscar movimientos"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-[#0F5132] outline-none"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                ['todos', 'Todos'],
                ['entrada', 'Entradas'],
                ['salida', 'Salidas'],
                ['ajuste', 'Ajustes'],
              ] as [FilterType, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => exportMovementsToExcel(filtered)}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Exportar Kardex
        </button>
      </div>

      {movements.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900">Sin movimientos registrados</h3>
          <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
            Cada vez que sumes, restes, asignes o ajustes cantidades en Inventario, aquí quedará guardado el historial automático con fecha, motivo y saldo.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No hay movimientos que coincidan con tu búsqueda.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 whitespace-nowrap">Fecha</th>
                  <th className="py-3 px-4">Artículo</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tipo</th>
                  <th className="py-3 px-4">Motivo / Destino</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Anterior</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Variación</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Nuevo</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatDateShort(m.movementDate)}
                    </td>
                    <td className="py-3 px-4 min-w-[180px]">
                      <p className="font-medium text-slate-900">{m.itemName}</p>
                      <p className="text-xs font-mono text-slate-400">{m.itemSku}</p>
                    </td>
                    <td
                      className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${
                        m.type === 'entrada'
                          ? 'text-[#0F5132]'
                          : m.type === 'salida'
                          ? 'text-red-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {MOVEMENT_TYPE_LABELS[m.type]}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                      <p>{m.reason}</p>
                      {(m.assignedTo || m.notes) && (
                        <p className="text-slate-400 truncate">
                          {[m.assignedTo, m.notes].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {formatQty(m.previousQuantity)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        m.quantityDelta > 0
                          ? 'text-[#0F5132]'
                          : m.quantityDelta < 0
                          ? 'text-red-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${formatQty(m.quantityDelta)}` : formatQty(m.quantityDelta)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                      {formatQty(m.newQuantity)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onDelete(m)}
                        title="Eliminar registro del historial"
                        aria-label="Eliminar registro del historial"
                        className="inline-flex items-center justify-center w-8 h-8 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
