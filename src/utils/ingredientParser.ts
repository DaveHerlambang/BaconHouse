import type { RecipeIngredient } from '@/types/models';

const KNOWN_UNITS = new Set([
  'gram',
  'gr',
  'g',
  'kg',
  'ons',
  'ml',
  'l',
  'liter',
  'sdm',
  'sdt',
  'tbsp',
  'tsp',
  'cup',
  'cups',
  'gelas',
  'butir',
  'buah',
  'siung',
  'lembar',
  'batang',
  'potong',
  'ekor',
  'bungkus',
  'bks',
  'sachet',
  'papan',
  'ikat',
  'sendok',
  'pcs',
  'pc',
  'biji',
  'ruas',
  'jempol',
  'cm',
  'slice',
  'slices',
  'clove',
  'cloves',
  'stalk',
  'stalks',
  'piece',
  'pieces',
  'pack',
  'packs',
  'can',
  'cans',
  'kaleng',
  'botol',
  'kotak',
  'blok',
  'ons',
  'liter',
  'piring',
  'mangkuk',
]);

export function detectFridgeKey(name: string): string | undefined {
  const lower = name.toLowerCase();
  if (
    lower.includes('babi') ||
    lower.includes('pork') ||
    lower.includes('samcan') ||
    lower.includes('kapsim') ||
    lower.includes('bacon') ||
    lower.includes('lapchiong')
  ) {
    return 'babi';
  }
  if (lower.includes('ayam') || lower.includes('chicken')) return 'ayam';
  if (
    lower.includes('sapi') ||
    lower.includes('beef') ||
    lower.includes('sandung lamur') ||
    lower.includes('has dalam') ||
    lower.includes('kornet')
  ) {
    return 'sapi';
  }
  if (
    lower.includes('ikan') ||
    lower.includes('fish') ||
    lower.includes('cakalang') ||
    lower.includes('tuna') ||
    lower.includes('salmon') ||
    lower.includes('udang') ||
    lower.includes('shrimp') ||
    lower.includes('cumi') ||
    lower.includes('squid') ||
    lower.includes('seafood')
  ) {
    return 'ikan';
  }
  if (lower.includes('telur') || lower.includes('telor') || lower.includes('egg')) return 'telur';
  if (lower.includes('tahu') || lower.includes('tempe') || lower.includes('tofu')) return 'tahu';
  if (
    lower.includes('sayur') ||
    lower.includes('bayam') ||
    lower.includes('kangkung') ||
    lower.includes('wortel') ||
    lower.includes('kol') ||
    lower.includes('tauge') ||
    lower.includes('sawi') ||
    lower.includes('buncis') ||
    lower.includes('brokoli') ||
    lower.includes('bunga pepaya') ||
    lower.includes('daun ubi') ||
    lower.includes('daun bawang')
  ) {
    return 'sayur';
  }
  return undefined;
}

function parseNumberToken(raw: string): number | null {
  const trimmed = raw.trim();
  // Mixed fraction e.g. "1 1/2"
  const mixed = trimmed.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const den = Number(mixed[3]);
    return den > 0 ? Number(mixed[1]) + Number(mixed[2]) / den : null;
  }
  // Simple fraction e.g. "1/2"
  const frac = trimmed.match(/^(\d+)\/(\d+)$/);
  if (frac) {
    const den = Number(frac[2]);
    return den > 0 ? Number(frac[1]) / den : null;
  }
  const num = Number(trimmed.replace(',', '.'));
  return Number.isFinite(num) ? num : null;
}

/**
 * Parses a single human-written ingredient line into { amount, unit, name, fridgeKey }.
 * Supports all real-world formats:
 * - "150 gram daging sapi" -> { amount: 150, unit: 'gram', name: 'daging sapi' }
 * - "150gr daging sapi"    -> { amount: 150, unit: 'gr', name: 'daging sapi' }
 * - "1 telur"              -> { amount: 1, unit: '', name: 'telur' }
 * - "1 telur ayam"         -> { amount: 1, unit: '', name: 'telur ayam' }
 * - "1 butir telur ayam"   -> { amount: 1, unit: 'butir', name: 'telur ayam' }
 * - "1/2 sdt garam"        -> { amount: 0.5, unit: 'sdt', name: 'garam' }
 * - "Telur 1"              -> { amount: 1, unit: '', name: 'Telur' }
 * - "Ayam 500 gram"        -> { amount: 500, unit: 'gram', name: 'Ayam' }
 */
export function parseIngredientLine(rawLine: string): RecipeIngredient {
  const line = rawLine.replace(/^[-•*]\s*/, '').trim();
  if (!line) {
    return { name: '', amount: null, unit: '' };
  }

  // Pattern 1: Leading number attached directly to unit (e.g. "150gr daging sapi", "2sdm kecap")
  const attachedMatch = line.match(/^(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)\s+(.+)$/);
  if (attachedMatch) {
    const amount = parseNumberToken(attachedMatch[1]);
    const maybeUnit = attachedMatch[2].trim();
    const rest = attachedMatch[3].trim();
    if (amount !== null) {
      if (KNOWN_UNITS.has(maybeUnit.toLowerCase())) {
        return {
          amount,
          unit: maybeUnit,
          name: rest,
          fridgeKey: detectFridgeKey(rest),
        };
      }
      // Second word is NOT a unit (e.g. "1 telur ayam") -> treat whole text as name, unit = ''
      const fullName = `${maybeUnit} ${rest}`.trim();
      return {
        amount,
        unit: '',
        name: fullName,
        fridgeKey: detectFridgeKey(fullName),
      };
    }
  }

  // Pattern 2: Leading fraction or decimal/integer + space + rest (e.g. "1/2 sdt garam", "1 1/2 sdm kecap", "1 telur")
  const leadNumMatch = line.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s+(.+)$/);
  if (leadNumMatch) {
    const amount = parseNumberToken(leadNumMatch[1]);
    const rest = leadNumMatch[2].trim();
    if (amount !== null && rest) {
      const parts = rest.split(/\s+/);
      if (parts.length >= 2 && KNOWN_UNITS.has(parts[0].toLowerCase())) {
        const unit = parts[0];
        const name = parts.slice(1).join(' ');
        return {
          amount,
          unit,
          name,
          fridgeKey: detectFridgeKey(name),
        };
      }
      return {
        amount,
        unit: '',
        name: rest,
        fridgeKey: detectFridgeKey(rest),
      };
    }
  }

  // Pattern 3: Trailing quantity after name (e.g. "Telur 1", "Daging sapi 150 gram", "Bawang putih 3 siung")
  const trailUnitMatch = line.match(/^(.+?)\s+(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)?$/);
  if (trailUnitMatch) {
    const name = trailUnitMatch[1].trim();
    const amount = parseNumberToken(trailUnitMatch[2]);
    const unit = (trailUnitMatch[3] ?? '').trim();
    if (name && amount !== null && (!unit || KNOWN_UNITS.has(unit.toLowerCase()))) {
      return {
        amount,
        unit,
        name,
        fridgeKey: detectFridgeKey(name),
      };
    }
  }

  return {
    name: line,
    amount: null,
    unit: '',
    fridgeKey: detectFridgeKey(line),
  };
}

export function parseIngredientsText(raw: string): RecipeIngredient[] {
  const lines = raw
    .split('\n')
    .map((l) => l.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return [{ name: 'Bahan sesuai selera', amount: null, unit: '' }];
  }

  return lines.map(parseIngredientLine);
}

/**
 * Ensures even previously-saved recipes with `{ amount: null, name: "1 telur" }`
 * scale cleanly on the fly without needing manual re-editing!
 */
export function resolveScalableIngredient(ing: RecipeIngredient): RecipeIngredient {
  if (ing.amount != null) return ing;
  const parsed = parseIngredientLine(ing.name);
  if (parsed.amount != null) {
    return {
      ...ing,
      amount: parsed.amount,
      unit: ing.unit || parsed.unit,
      name: parsed.name || ing.name,
    };
  }
  return ing;
}
