import type { CurrencyCode, InventoryItem } from '../types';

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const zeroDecimals = currency === 'COP' || currency === 'CLP';
  if (currency === 'DOP') {
    const formatted = new Intl.NumberFormat('es-DO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
    return `RD$ ${formatted}`;
  }
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
      minimumFractionDigits: zeroDecimals ? 0 : 2,
      maximumFractionDigits: zeroDecimals ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(zeroDecimals ? 0 : 2)}`;
  }
}

export function formatQty(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(value);
}

export function formatDateShort(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatMonthLabel(monthKey: string): string {
  // monthKey: YYYY-MM
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  const text = new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1).replace('.', '');
}

export function getStockStatus(item: InventoryItem): 'sin_stock' | 'bajo' | 'normal' {
  if (item.quantity <= 0) return 'sin_stock';
  if (item.minStock > 0 && item.quantity <= item.minStock) return 'bajo';
  return 'normal';
}

export function getStockStatusLabel(status: 'sin_stock' | 'bajo' | 'normal'): string {
  if (status === 'sin_stock') return 'Agotado';
  if (status === 'bajo') return 'Stock bajo';
  return 'Disponible';
}
