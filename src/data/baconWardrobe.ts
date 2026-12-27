export type BaconSlot = 'hat' | 'outfit' | 'shoes';

export interface EquippedBacon {
  hat: string | null;
  outfit: string | null;
  shoes: string | null;
}

export interface BaconAccessory {
  id: string;
  slot: BaconSlot;
  nameId: string;
  nameEn: string;
  descId: string;
  descEn: string;
  cost: number;
  quoteId: string;
  quoteEn: string;
}

/**
 * Balanced Cozy Family Point Economy (based on real weekly human behavior):
 * - Catet Resep (+30) • Upload Foto (+20) • Catatan Rumah (+15) • Beres Masak (+15)
 * - Obrolan Harian (+5/hari) • Tips Resep (+5) • Komentar Galeri (+5)
 * Realistic weekly velocity: ~80 Poin (santai) to ~225 Poin (aktif), rata-rata ~140 Poin/minggu.
 *
 * Tiers:
 * - Tier 1 Starter (120–140 Poin): ~4–6 hari pemakaian aktif campuran
 * - Tier 2 Signature (160–200 Poin): ~1–1.5 minggu
 * - Tier 3 Boutique (230–280 Poin): ~1.5–2 minggu
 * - Tier 4 Prestige (300–420 Poin): ~2–3 minggu tabungan spesial
 */
export const BACON_ACCESSORIES: readonly BaconAccessory[] = [
  // === 5 TOPI (HATS) — sorted by progression tier ===
  {
    id: 'hat_cap',
    slot: 'hat',
    nameId: 'Topi Cap Santai',
    nameEn: 'Pandan Sport Cap',
    descId: 'Topi baseball hijau pandan-terakota biar tampil santai.',
    descEn: 'Relaxed pandan-and-terracotta baseball cap for playful days.',
    cost: 140,
    quoteId: 'Keren to kita pake topi begini?',
    quoteEn: 'Keren to kita pake topi begini?',
  },
  {
    id: 'hat_chef',
    slot: 'hat',
    nameId: 'Topi Koki Mini',
    nameEn: 'Mini Chef Hat',
    descId: 'Topi koki putih empuk biar Bacon resmi jadi mandor dapur.',
    descEn: 'Fluffy white toque so Bacon officially supervises the kitchen.',
    cost: 160,
    quoteId: 'Kita so jadi chef ini! Mana ayam buat kita cicip?',
    quoteEn: 'Kita so jadi chef ini! Mana ayam buat kita cicip?',
  },
  {
    id: 'hat_straw',
    slot: 'hat',
    nameId: 'Topi Jerami Pantai',
    nameEn: 'Straw Sun Hat',
    descId: 'Topi jerami pita merah hangat buat jalan sore.',
    descEn: 'Warm woven straw hat with a crimson ribbon for afternoon strolls.',
    cost: 190,
    quoteId: 'Panas-panas begini pake topi jerami keren to.',
    quoteEn: 'Panas-panas begini pake topi jerami keren to.',
  },
  {
    id: 'hat_beret',
    slot: 'hat',
    nameId: 'Baret Merah Kafe',
    nameEn: 'Crimson Beret',
    descId: 'Baret merah klasik di antara kuping floppy Bacon.',
    descEn: 'Cozy crimson beret perched neatly between Bacon’s fluffy ears.',
    cost: 230,
    quoteId: 'Kita so ganteng begini, kasih snack ekstra jo.',
    quoteEn: 'Kita so ganteng begini, kasih snack ekstra jo.',
  },
  {
    id: 'hat_crown',
    slot: 'hat',
    nameId: 'Mahkota Emas',
    nameEn: 'Golden Crown',
    descId: 'Mahkota emas permata khusus pangeran kesayangan Mama.',
    descEn: 'A jeweled golden crown made for Mama’s spoiled favorite boy.',
    cost: 420,
    quoteId: 'Nah begini baru pas, raja di BaconHouse!',
    quoteEn: 'Nah begini baru pas, raja di BaconHouse!',
  },

  // === 5 BAJU (OUTFITS) — sorted by progression tier ===
  {
    id: 'outfit_bandana',
    slot: 'outfit',
    nameId: 'Bandana Merah',
    nameEn: 'Crimson Bandana',
    descId: 'Syal segitiga merah motif polkadot krem pas di bawah dagu.',
    descEn: 'Classic polka-dot red neckerchief tucked snugly under Bacon’s chin.',
    cost: 120,
    quoteId: 'Simpel tapi tetap paling manis di rumah.',
    quoteEn: 'Simpel tapi tetap paling manis di rumah.',
  },
  {
    id: 'outfit_apron',
    slot: 'outfit',
    nameId: 'Celemek Koki',
    nameEn: 'Kitchen Apron',
    descId: 'Celemek hijau pandan bertali krem dengan kantong depan.',
    descEn: 'Cozy pandan-green kitchen apron tied neatly around Bacon’s waist.',
    cost: 180,
    quoteId: 'Sini kita bantuin cicip masakan Mama!',
    quoteEn: 'Sini kita bantuin cicip masakan Mama!',
  },
  {
    id: 'outfit_sweater',
    slot: 'outfit',
    nameId: 'Sweater Garis',
    nameEn: 'Striped Knit',
    descId: 'Sweater rajut belang biru-krem empuk yang pas di badan.',
    descEn: 'Soft blue-and-cream striped knit sweater tailored for cool nights.',
    cost: 260,
    quoteId: 'Sweater ini bikin bulu kita makin empuk.',
    quoteEn: 'Sweater ini bikin bulu kita makin empuk.',
  },
  {
    id: 'outfit_hoodie',
    slot: 'outfit',
    nameId: 'Hoodie Kuning',
    nameEn: 'Sunny Hoodie',
    descId: 'Hoodie kuning mustard hangat lengkap dengan kupluk & tali.',
    descEn: 'Snug mustard-yellow dog hoodie with a folded hood and drawstrings.',
    cost: 280,
    quoteId: 'Enak banget ini hangat, cocok buat tidur siang.',
    quoteEn: 'Enak banget ini hangat, cocok buat tidur siang.',
  },
  {
    id: 'outfit_tux',
    slot: 'outfit',
    nameId: 'Jas Dasi Kupu-Kupu',
    nameEn: 'Bowtie Tuxedo',
    descId: 'Jas biru dongker rapi dengan kemeja putih & dasi kupu-kupu.',
    descEn: 'Tailored navy tuxedo and crisp red bowtie for fancy family dinners.',
    cost: 340,
    quoteId: 'Mau makan malam spesial to? Kita so siap!',
    quoteEn: 'Mau makan malam spesial to? Kita so siap!',
  },

  // === 5 SEPATU (SHOES) — sorted by progression tier ===
  {
    id: 'shoes_socks',
    slot: 'shoes',
    nameId: 'Kaos Kaki Belang',
    nameEn: 'Striped Socks',
    descId: 'Kaos kaki rumah rajut belang pandan-terakota.',
    descEn: 'Cozy pandan-striped indoor socks for chilly kitchen floors.',
    cost: 120,
    quoteId: 'Lantai dingin so nggak terasa lagi.',
    quoteEn: 'Lantai dingin so nggak terasa lagi.',
  },
  {
    id: 'shoes_sneakers',
    slot: 'shoes',
    nameId: 'Sepatu Kets Merah',
    nameEn: 'Red Sneakers',
    descId: 'Sneakers kanvas merah sol karet putih sporty.',
    descEn: 'Sporty red canvas sneakers with crisp white toe caps.',
    cost: 170,
    quoteId: 'Lari keliling rumah jadi makin ngebut ini!',
    quoteEn: 'Lari keliling rumah jadi makin ngebut ini!',
  },
  {
    id: 'shoes_rainboots',
    slot: 'shoes',
    nameId: 'Bot Hujan Kuning',
    nameEn: 'Yellow Rain Boots',
    descId: 'Boots karet kuning mengilap buat jalan habis hujan.',
    descEn: 'Glossy yellow rain booties to keep Bacon’s paws dry and cozy.',
    cost: 200,
    quoteId: 'Becek-becek nggak takut, kaki kita tetap kering!',
    quoteEn: 'Becek-becek nggak takut, kaki kita tetap kering!',
  },
  {
    id: 'shoes_slippers',
    slot: 'shoes',
    nameId: 'Sandal Kelinci',
    nameEn: 'Bunny Slippers',
    descId: 'Sandal rumah empuk pink bertelinga kelinci super manja.',
    descEn: 'Plush pink bunny house slippers for maximum pampering.',
    cost: 240,
    quoteId: 'Empuk banget! Mama, liat kita pe sandal baru!',
    quoteEn: 'Empuk banget! Mama, liat kita pe sandal baru!',
  },
  {
    id: 'shoes_loafers',
    slot: 'shoes',
    nameId: 'Loafer Cokelat',
    nameEn: 'Classic Loafers',
    descId: 'Sepatu kulit cokelat gesper emas pasangan jas tuxedo.',
    descEn: 'Polished cognac loafers with gold buckles for dressy occasions.',
    cost: 300,
    quoteId: 'Rapi begini, siap ikut makan di luar!',
    quoteEn: 'Rapi begini, siap ikut makan di luar!',
  },
] as const;

export function getAccessoryById(id: string | null | undefined): BaconAccessory | undefined {
  if (!id) return undefined;
  return BACON_ACCESSORIES.find((a) => a.id === id);
}

export const BACON_FRAMES = [
  'idle_0',
  'idle_1',
  'walk_0',
  'walk_1',
  'walk_2',
  'walk_3',
  'happy_0',
  'sit_0',
  'sit_1',
  'sit_2',
  'sit_3',
  'drag_0',
  'snooze_0',
] as const;

export type BaconFrameKey = (typeof BACON_FRAMES)[number];
