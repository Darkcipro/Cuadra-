import { roundQty } from './validation';

type UnitFamily = 'weight' | 'volume' | 'other';

interface UnitInfo {
  family: UnitFamily;
  factor: number; // relative to g (weight) or ml (volume)
}

function normUnit(u: string): string {
  return u
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function getUnitInfo(unit: string): UnitInfo {
  const n = normUnit(unit);
  if (n === 'g' || n === 'gr' || n === 'gramo' || n === 'gramos') {
    return { family: 'weight', factor: 1 };
  }
  if (n === 'kg' || n === 'kilo' || n === 'kilos' || n === 'kilogramo' || n === 'kilogramos') {
    return { family: 'weight', factor: 1000 };
  }
  if (n === 'lb' || n === 'libra' || n === 'libras') {
    return { family: 'weight', factor: 454 };
  }
  if (n === 'oz' || n === 'onza' || n === 'onzas') {
    return { family: 'weight', factor: 28.35 };
  }
  if (n === 'ml' || n === 'mililitro' || n === 'mililitros' || n === 'cc') {
    return { family: 'volume', factor: 1 };
  }
  if (n === 'l' || n === 'lt' || n === 'litro' || n === 'litros') {
    return { family: 'volume', factor: 1000 };
  }
  if (n === 'taza' || n === 'tazas') {
    return { family: 'volume', factor: 240 };
  }
  if (n === 'cda' || n === 'cucharada' || n === 'cucharadas') {
    return { family: 'volume', factor: 15 };
  }
  if (n === 'cdta' || n === 'cucharadita' || n === 'cucharaditas') {
    return { family: 'volume', factor: 5 };
  }
  return { family: 'other', factor: 1 };
}

export function convertQuantity(amount: number, fromUnit: string, toUnit: string): number {
  const fromNorm = normUnit(fromUnit);
  const toNorm = normUnit(toUnit);
  if (fromNorm === toNorm) return roundQty(amount);

  const f = getUnitInfo(fromUnit);
  const t = getUnitInfo(toUnit);

  if (f.family !== 'other' && f.family === t.family) {
    return roundQty((amount * f.factor) / t.factor);
  }
  return roundQty(amount);
}

export function formatWeightHint(qty: number, unit: string): string | null {
  const n = normUnit(unit);
  if ((n === 'g' || n === 'gramo' || n === 'gramos') && qty >= 227) {
    const lbs = qty / 454;
    return `${lbs.toFixed(lbs % 1 === 0 ? 0 : 2)} lb`;
  }
  if ((n === 'ml' || n === 'mililitro' || n === 'mililitros') && qty >= 1000) {
    const lts = qty / 1000;
    return `${lts.toFixed(lts % 1 === 0 ? 0 : 2)} L`;
  }
  return null;
}

export function formatPounds(lbs: number): string {
  const rounded = Math.round(lbs * 100) / 100;
  if (Math.abs(rounded - 0.25) < 0.005) return '1/4 lb';
  if (Math.abs(rounded - 0.5) < 0.005) return '1/2 lb';
  if (Math.abs(rounded - 0.75) < 0.005) return '3/4 lb';
  if (Math.abs(rounded - 1.5) < 0.005) return '1 1/2 lb';
  return `${rounded} lb`;
}

export function resolveTierPricing(
  tiers: { pounds: number; cost: number; price: number }[] | undefined,
  targetPounds: number
): { cost: number; price: number; exact: boolean } {
  if (!tiers || tiers.length === 0 || targetPounds <= 0) {
    return { cost: 0, price: 0, exact: false };
  }

  const exact = tiers.find((t) => Math.abs(t.pounds - targetPounds) < 0.01);
  if (exact) {
    return {
      cost: Math.round(exact.cost * 100) / 100,
      price: Math.round(exact.price * 100) / 100,
      exact: true,
    };
  }

  // Fallback: scale linearly from 1 lb tier if defined, else from the largest configured tier
  const oneLb = tiers.find((t) => Math.abs(t.pounds - 1) < 0.01);
  const ref = oneLb || [...tiers].sort((a, b) => b.pounds - a.pounds)[0];
  if (!ref || ref.pounds <= 0) return { cost: 0, price: 0, exact: false };

  const factor = targetPounds / ref.pounds;
  return {
    cost: Math.round(ref.cost * factor * 100) / 100,
    price: Math.round(ref.price * factor * 100) / 100,
    exact: false,
  };
}

export function generateInvoiceNumber(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `FAC-${y}${m}${d}-${rand}`;
}

export function generateQuoteNumber(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `COT-${y}${m}${d}-${rand}`;
}
