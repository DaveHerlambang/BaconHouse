import React, { useRef } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Pattern,
  Polygon,
  Rect,
  Stop,
} from 'react-native-svg';
import { FadeInImage } from '@/components/Motion';
import type { Recipe } from '@/types/models';

export type DishCategory =
  | 'egg'
  | 'pork'
  | 'chicken'
  | 'beef'
  | 'seafood'
  | 'tofu'
  | 'veggie'
  | 'soup'
  | 'noodle'
  | 'rice'
  | 'dessert'
  | 'general';

const COMPOUND_TITLE_OVERRIDES: Array<{ phrase: string; category: DishCategory }> = [
  { phrase: 'telur mata sapi', category: 'egg' },
  { phrase: 'telor mata sapi', category: 'egg' },
  { phrase: 'mata sapi', category: 'egg' },
  { phrase: 'sayur asem', category: 'soup' },
  { phrase: 'sayur sop', category: 'soup' },
  { phrase: 'sayur lodeh', category: 'soup' },
  { phrase: 'nasi goreng', category: 'rice' },
  { phrase: 'mie goreng', category: 'noodle' },
  { phrase: 'mi goreng', category: 'noodle' },
  { phrase: 'pisang goreng', category: 'dessert' },
  { phrase: 'kue bolu', category: 'dessert' },
];

const CATEGORY_KEYWORDS: Array<{ key: DishCategory; words: string[] }> = [
  {
    key: 'egg',
    words: ['telur', 'telor', 'egg', 'dadar', 'omelet', 'omelette', 'ceplok', 'orak arik', 'fuyunghai'],
  },
  {
    key: 'pork',
    words: [
      'babi',
      'pork',
      'samcan',
      'kapsim',
      'bakut',
      'ba kut',
      'chasiu',
      'char siu',
      'siobak',
      'saksang',
      'lapchiong',
      'bacon',
      'ham',
    ],
  },
  {
    key: 'chicken',
    words: ['ayam', 'chicken', 'opor', 'katsu', 'karaage', 'karage', 'ceker', 'sayap'],
  },
  {
    key: 'beef',
    words: [
      'sapi',
      'beef',
      'rendang',
      'rawon',
      'empal',
      'steak',
      'buntut',
      'dendeng',
      'sandung lamur',
      'kornet',
      'wagyu',
      'iga',
    ],
  },
  {
    key: 'seafood',
    words: [
      'ikan',
      'fish',
      'cakalang',
      'tuna',
      'salmon',
      'kembung',
      'tongkol',
      'gurame',
      'lele',
      'nila',
      'udang',
      'shrimp',
      'prawn',
      'cumi',
      'squid',
      'kerang',
      'kepiting',
      'seafood',
      'teri',
    ],
  },
  {
    key: 'tofu',
    words: ['tahu', 'tempe', 'tofu', 'tempeh', 'orek', 'bacem'],
  },
  {
    key: 'veggie',
    words: [
      'sayur',
      'kangkung',
      'bayam',
      'capcay',
      'tumis',
      'bunga pepaya',
      'daun ubi',
      'daun singkong',
      'brokoli',
      'buncis',
      'terong',
      'sawi',
      'kol',
      'tauge',
      'pecel',
      'gado',
      'jamur',
      'wortel',
    ],
  },
  {
    key: 'soup',
    words: [
      'sup',
      'sop',
      'soto',
      'bakso',
      'kuah',
      'brenebon',
      'coto',
      'konro',
      'ramen',
      'tomyam',
      'tom yum',
      'laksa',
      'tinutuan',
      'bubur',
    ],
  },
  {
    key: 'noodle',
    words: [
      'mie',
      'bakmi',
      'kwetiau',
      'bihun',
      'pasta',
      'spaghetti',
      'carbonara',
      'bolognese',
      'udon',
      'soun',
      'sohun',
    ],
  },
  {
    key: 'rice',
    words: ['nasi', 'nasgor', 'fried rice', 'donburi', 'risotto', 'bibimbap', 'lontong'],
  },
  {
    key: 'dessert',
    words: [
      'kue',
      'cake',
      'pisang',
      'bolu',
      'puding',
      'pudding',
      'brownies',
      'cookies',
      'pancake',
      'waffle',
      'donat',
      'dessert',
      'kolak',
      'klepon',
      'klappertaart',
      'panada',
      'roti',
    ],
  },
];

function findWordIndex(haystack: string, word: string): number {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[^a-z])${escaped}(?:$|[^a-z])`, 'i');
  const m = re.exec(haystack);
  if (m) return m.index;
  return haystack.indexOf(word);
}

export function detectDishCategory(recipe: Pick<Recipe, 'title' | 'ingredients'>): DishCategory {
  const title = recipe.title.toLowerCase().trim();

  for (const ov of COMPOUND_TITLE_OVERRIDES) {
    if (title.includes(ov.phrase)) return ov.category;
  }

  let bestCategory: DishCategory | null = null;
  let bestPos = Number.POSITIVE_INFINITY;

  for (const rule of CATEGORY_KEYWORDS) {
    for (const w of rule.words) {
      const idx = findWordIndex(title, w);
      if (idx !== -1 && idx < bestPos) {
        bestPos = idx;
        bestCategory = rule.key;
      }
    }
  }
  if (bestCategory) return bestCategory;

  const ingText = recipe.ingredients
    .map((i) => `${i.fridgeKey ?? ''} ${i.name}`)
    .join(' ')
    .toLowerCase();

  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.words.some((w) => findWordIndex(ingText, w) !== -1)) {
      return rule.key;
    }
  }

  return 'general';
}

const INK = '#2A1D17';

const THEME_PALETTE: Record<
  DishCategory,
  { tableA: string; tableB: string; cloth: string; clothCheck: string; accent: string }
> = {
  egg: { tableA: '#F6DFB7', tableB: '#E7C187', cloth: '#FFF4D4', clothCheck: '#F4CE7C', accent: '#FFB703' },
  pork: { tableA: '#F0CFA8', tableB: '#DDA975', cloth: '#FDE4D8', clothCheck: '#F3B498', accent: '#C2410C' },
  chicken: { tableA: '#F4D8AF', tableB: '#E2B478', cloth: '#FFF0D6', clothCheck: '#F4C98B', accent: '#E76F51' },
  beef: { tableA: '#E9CAA7', tableB: '#D2A272', cloth: '#F2E0D5', clothCheck: '#DBB7A1', accent: '#7F321B' },
  seafood: { tableA: '#DFECE9', tableB: '#C3DDD6', cloth: '#EBF8F5', clothCheck: '#B3DCD1', accent: '#14746F' },
  tofu: { tableA: '#F3DAB2', tableB: '#E0BA81', cloth: '#FAF0D7', clothCheck: '#E9CC93', accent: '#D97706' },
  veggie: { tableA: '#E5EFE3', tableB: '#C9DFC5', cloth: '#F1F8EE', clothCheck: '#BDDFB7', accent: '#2D6A4F' },
  soup: { tableA: '#F2D6B0', tableB: '#DFB37B', cloth: '#FFF2DC', clothCheck: '#F0C78B', accent: '#14453D' },
  noodle: { tableA: '#F4D4AC', tableB: '#E3B076', cloth: '#FEF0DC', clothCheck: '#F4C68E', accent: '#E07A2F' },
  rice: { tableA: '#F2D9B3', tableB: '#E0B87F', cloth: '#FBF1DD', clothCheck: '#EECF9B', accent: '#D96B27' },
  dessert: { tableA: '#F8E3EB', tableB: '#EBC4D3', cloth: '#FFF3F7', clothCheck: '#F4C5D6', accent: '#DB2777' },
  general: { tableA: '#E9EFE7', tableB: '#CFE0CE', cloth: '#F5F7F2', clothCheck: '#C6D9C7', accent: '#C2410C' },
};

// Rich full-bleed tabletop canvas with woven placemat, napkin corner, sunlit beam & utensil props
function TabletopStage({
  category,
  idPrefix,
  hasChopsticks,
  hasSpoon,
  hasSambal,
}: {
  category: DishCategory;
  idPrefix: string;
  hasChopsticks?: boolean;
  hasSpoon?: boolean;
  hasSambal?: boolean;
}) {
  const pal = THEME_PALETTE[category];
  return (
    <>
      <Defs>
        <LinearGradient id={`${idPrefix}-bg`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor={pal.tableA} />
          <Stop offset="100%" stopColor={pal.tableB} />
        </LinearGradient>
        <LinearGradient id={`${idPrefix}-sun`} x1="0" y1="0" x2="0.8" y2="1">
          <Stop offset="0%" stopColor="#FFFDF5" stopOpacity="0.52" />
          <Stop offset="100%" stopColor="#FFFDF5" stopOpacity="0" />
        </LinearGradient>
        <Pattern id={`${idPrefix}-gingham`} width="20" height="20" patternUnits="userSpaceOnUse">
          <Rect x="0" y="0" width="20" height="20" fill={pal.cloth} />
          <Rect x="0" y="0" width="10" height="10" fill={pal.clothCheck} fillOpacity="0.55" />
          <Rect x="10" y="10" width="10" height="10" fill={pal.clothCheck} fillOpacity="0.55" />
        </Pattern>
      </Defs>

      {/* Warm wooden tabletop + subtle grain planks */}
      <Rect x="0" y="0" width="320" height="240" fill={`url(#${idPrefix}-bg)`} />
      <Line x1="0" y1="54" x2="320" y2="54" stroke={INK} strokeOpacity="0.09" strokeWidth="2" />
      <Line x1="0" y1="118" x2="320" y2="118" stroke={INK} strokeOpacity="0.09" strokeWidth="2" />
      <Line x1="0" y1="184" x2="320" y2="184" stroke={INK} strokeOpacity="0.09" strokeWidth="2" />

      {/* Gingham café placemat filling most of the tabletop */}
      <Rect
        x="18"
        y="22"
        width="284"
        height="196"
        rx="24"
        fill={`url(#${idPrefix}-gingham)`}
        stroke={INK}
        strokeWidth="3.5"
      />
      <Rect
        x="26"
        y="30"
        width="268"
        height="180"
        rx="18"
        fill="none"
        stroke={INK}
        strokeOpacity="0.16"
        strokeWidth="2"
        strokeDasharray="6 6"
      />

      {/* Diagonal warm morning sunlight */}
      <Polygon points="0,0 165,0 245,240 65,240" fill={`url(#${idPrefix}-sun)`} />

      {/* Folded linen napkin tucked in top-left corner */}
      <G transform="rotate(-14 48 48)">
        <Rect x="10" y="12" width="70" height="54" rx="10" fill="#FFFDF8" stroke={INK} strokeWidth="3.2" />
        <Line x1="18" y1="22" x2="72" y2="22" stroke={pal.accent} strokeWidth="3" strokeLinecap="round" />
        <Line x1="18" y1="54" x2="72" y2="54" stroke={pal.accent} strokeOpacity="0.45" strokeWidth="2.5" strokeDasharray="4 4" />
      </G>

      {/* Resting chopsticks (bottom-right) */}
      {hasChopsticks ? (
        <G>
          <Rect x="242" y="190" width="22" height="10" rx="5" fill="#FFFDF8" stroke={INK} strokeWidth="2.8" />
          <Line x1="210" y1="208" x2="306" y2="168" stroke={INK} strokeWidth="8.5" strokeLinecap="round" />
          <Line x1="210" y1="208" x2="306" y2="168" stroke="#C98A52" strokeWidth="4" strokeLinecap="round" />
          <Line x1="218" y1="218" x2="310" y2="182" stroke={INK} strokeWidth="8.5" strokeLinecap="round" />
          <Line x1="218" y1="218" x2="310" y2="182" stroke="#D9A066" strokeWidth="4" strokeLinecap="round" />
        </G>
      ) : null}

      {/* Cozy wooden / ceramic spoon (right side) */}
      {hasSpoon ? (
        <G transform="rotate(16 280 132)">
          <Ellipse cx="282" cy="84" rx="14" ry="20" fill="#D49A64" stroke={INK} strokeWidth="3.2" />
          <Ellipse cx="280" cy="84" rx="7" ry="12" fill="#E8B884" />
          <Rect x="277" y="102" width="10" height="86" rx="5" fill="#C4854D" stroke={INK} strokeWidth="3.2" />
        </G>
      ) : null}

      {/* Tiny side condiment / sambal saucer (top-right) */}
      {hasSambal ? (
        <G>
          <Circle cx="272" cy="52" r="24" fill="#5A391C" fillOpacity="0.16" />
          <Circle cx="270" cy="48" r="23" fill="#FFFDF8" stroke={INK} strokeWidth="3.2" />
          <Circle cx="270" cy="48" r="15" fill="#DC2626" stroke={INK} strokeWidth="2.4" />
          <Circle cx="265" cy="44" r="3.5" fill="#FBBF24" />
          <Circle cx="274" cy="52" r="2.8" fill="#FCA5A5" />
          <Circle cx="275" cy="43" r="2.2" fill="#40916C" />
        </G>
      ) : null}

      {/* Soft table shadow under main dish */}
      <Ellipse cx="156" cy="144" rx="96" ry="56" fill="#4E3119" fillOpacity="0.18" />
    </>
  );
}

function RichDoodleDishSvg({ category, idPrefix }: { category: DishCategory; idPrefix: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 240" preserveAspectRatio="xMidYMid slice">
      <TabletopStage
        category={category}
        idPrefix={idPrefix}
        hasChopsticks={category === 'pork' || category === 'noodle' || category === 'tofu' || category === 'veggie'}
        hasSpoon={category === 'beef' || category === 'soup' || category === 'rice' || category === 'general'}
        hasSambal={category === 'chicken' || category === 'seafood' || category === 'pork' || category === 'tofu'}
      />

      {category === 'egg' ? (
        <G>
          {/* Side toast slice peek (bottom-left) */}
          <G transform="rotate(-12 50 184)">
            <Rect x="22" y="158" width="56" height="50" rx="12" fill="#D9944A" stroke={INK} strokeWidth="3.2" />
            <Rect x="28" y="164" width="44" height="38" rx="8" fill="#FBE5B8" />
            <Rect x="42" y="176" width="16" height="14" rx="3" fill="#FACC15" stroke={INK} strokeWidth="2.2" />
          </G>
          {/* Cast-iron skillet handle + body */}
          <Path d="M234 150 L302 178" stroke={INK} strokeWidth="20" strokeLinecap="round" />
          <Path d="M234 150 L302 178" stroke="#475057" strokeWidth="12" strokeLinecap="round" />
          <Circle cx="294" cy="175" r="4" fill="#FFF4D4" />
          <Ellipse cx="156" cy="128" rx="96" ry="64" fill="#32393F" stroke={INK} strokeWidth="4.5" />
          <Ellipse cx="156" cy="124" rx="84" ry="54" fill="#4B555E" stroke={INK} strokeWidth="3.2" />
          {/* Ruffled crispy-edged fried egg whites (Telur Mata Sapi!) */}
          <Path
            d="M84 118 C78 96, 102 74, 130 82 C148 70, 182 74, 192 94 C216 90, 236 110, 228 134 C222 158, 186 168, 158 158 C132 170, 86 154, 84 118 Z"
            fill="#F5C06A"
            stroke={INK}
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <Path
            d="M90 118 C85 98, 106 80, 130 87 C148 76, 178 80, 188 98 C210 95, 228 112, 221 132 C215 153, 184 162, 158 152 C134 163, 93 150, 90 118 Z"
            fill="#FFFFFF"
            stroke="#E7CFA3"
            strokeWidth="2"
          />
          {/* Glossy golden yolk #1 */}
          <Circle cx="128" cy="116" r="22" fill="#F59E0B" stroke={INK} strokeWidth="3.8" />
          <Circle cx="125" cy="113" r="16" fill="#FFB703" />
          <Path d="M116 106 A11 11 0 0 1 130 101" stroke="#FFFDF5" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <Circle cx="137" cy="105" r="2.8" fill="#FFFDF5" />
          {/* Glossy golden yolk #2 */}
          <Circle cx="188" cy="130" r="20" fill="#EA580C" stroke={INK} strokeWidth="3.8" />
          <Circle cx="186" cy="127" r="15" fill="#FB923C" />
          <Path d="M178 121 A10 10 0 0 1 190 117" stroke="#FFFDF5" strokeWidth="4" strokeLinecap="round" fill="none" />
          {/* Scallions, chili rings & pepper specks */}
          <Circle cx="158" cy="106" r="5.5" fill="#2D936C" stroke={INK} strokeWidth="2.4" />
          <Circle cx="158" cy="106" r="2" fill="#B7E4C7" />
          <Circle cx="150" cy="142" r="5" fill="#2D936C" stroke={INK} strokeWidth="2.4" />
          <Circle cx="170" cy="100" r="4.5" fill="#DC2626" stroke={INK} strokeWidth="2.2" />
          <Circle cx="104" cy="136" r="4.5" fill="#2D936C" stroke={INK} strokeWidth="2.2" />
          <Circle cx="206" cy="112" r="4" fill="#DC2626" stroke={INK} strokeWidth="2" />
          <Ellipse cx="156" cy="126" rx="5" ry="2.5" fill="#A16207" />
          <Ellipse cx="114" cy="96" rx="4.5" ry="2.2" fill="#A16207" />
        </G>
      ) : category === 'pork' ? (
        <G>
          {/* Rustic ceramic bowl */}
          <Path d="M62 124 C62 182, 102 196, 156 196 C210 196, 250 182, 250 124 Z" fill="#B83B14" stroke={INK} strokeWidth="4.2" />
          <Path d="M74 156 Q156 174 238 156" stroke="#F6C46A" strokeWidth="5" strokeLinecap="round" fill="none" />
          <Ellipse cx="156" cy="120" rx="94" ry="44" fill="#FFF7EA" stroke={INK} strokeWidth="4.2" />
          <Ellipse cx="156" cy="122" rx="82" ry="36" fill="#6F2B16" />
          {/* Rich soy glaze pool shine */}
          <Ellipse cx="156" cy="126" rx="68" ry="26" fill="#8C381E" />
          {/* Marbled braised pork belly slices (Babi Kecap / Samcan) */}
          <G transform="rotate(-10 112 108)">
            <Rect x="84" y="88" width="54" height="36" rx="10" fill="#9E3B1D" stroke={INK} strokeWidth="3.8" />
            <Rect x="88" y="99" width="46" height="8" rx="3" fill="#F8D2B0" />
            <Rect x="88" y="110" width="46" height="6" rx="3" fill="#C9643B" />
            <Line x1="94" y1="93" x2="120" y2="93" stroke="#FFD6AE" strokeWidth="3" strokeLinecap="round" />
          </G>
          <G transform="rotate(8 196 106)">
            <Rect x="166" y="86" width="54" height="36" rx="10" fill="#8D3318" stroke={INK} strokeWidth="3.8" />
            <Rect x="170" y="97" width="46" height="8" rx="3" fill="#F8D2B0" />
            <Rect x="170" y="108" width="46" height="6" rx="3" fill="#C9643B" />
            <Line x1="176" y1="91" x2="202" y2="91" stroke="#FFD6AE" strokeWidth="3" strokeLinecap="round" />
          </G>
          <G>
            <Rect x="124" y="106" width="60" height="40" rx="11" fill="#A94020" stroke={INK} strokeWidth="4" />
            <Rect x="129" y="119" width="50" height="9" rx="3.5" fill="#FBE0C4" />
            <Rect x="129" y="131" width="50" height="6" rx="3" fill="#D16B41" />
            <Line x1="136" y1="112" x2="168" y2="112" stroke="#FFE2C2" strokeWidth="3.5" strokeLinecap="round" />
          </G>
          {/* Red chili slices & scallions & coriander */}
          <Ellipse cx="152" cy="108" rx="9" ry="5.5" fill="#EF4444" stroke={INK} strokeWidth="2.6" />
          <Circle cx="152" cy="108" r="2.2" fill="#FDE047" />
          <Ellipse cx="196" cy="126" rx="8" ry="5" fill="#EF4444" stroke={INK} strokeWidth="2.4" />
          <Circle cx="114" cy="134" r="5.5" fill="#2D936C" stroke={INK} strokeWidth="2.4" />
          <Circle cx="168" cy="138" r="5" fill="#2D936C" stroke={INK} strokeWidth="2.4" />
          <Circle cx="136" cy="96" r="5" fill="#40916C" stroke={INK} strokeWidth="2.4" />
        </G>
      ) : category === 'chicken' ? (
        <G>
          {/* Handmade stoneware dinner plate */}
          <Ellipse cx="154" cy="130" rx="98" ry="56" fill="#FFFDF8" stroke={INK} strokeWidth="4.2" />
          <Ellipse cx="154" cy="130" rx="78" ry="43" fill="#F6EBD8" stroke="#D9C3A3" strokeWidth="2.5" />
          {/* Fresh basil leaves bed */}
          <Ellipse cx="96" cy="144" rx="22" ry="12" fill="#40916C" stroke={INK} strokeWidth="3.2" />
          <Ellipse cx="206" cy="112" rx="20" ry="11" fill="#52B788" stroke={INK} strokeWidth="3.2" />
          {/* Crispy Drumstick 1 (back) */}
          <G transform="rotate(-18 164 102)">
            <Path d="M188 100 L226 92" stroke={INK} strokeWidth="15" strokeLinecap="round" />
            <Path d="M188 100 L226 92" stroke="#FFFDF5" strokeWidth="8.5" strokeLinecap="round" />
            <Circle cx="230" cy="88" r="6.5" fill="#FFFDF5" stroke={INK} strokeWidth="3" />
            <Circle cx="232" cy="97" r="6.5" fill="#FFFDF5" stroke={INK} strokeWidth="3" />
            <Ellipse cx="152" cy="104" rx="46" ry="27" fill="#D97724" stroke={INK} strokeWidth="4" />
            <Path d="M124 94 C136 86, 156 85, 170 92" stroke="#FCD38D" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          </G>
          {/* Crispy Drumstick 2 (front hero!) */}
          <G transform="rotate(10 144 138)">
            <Path d="M184 140 L224 148" stroke={INK} strokeWidth="16" strokeLinecap="round" />
            <Path d="M184 140 L224 148" stroke="#FFFDF5" strokeWidth="9" strokeLinecap="round" />
            <Circle cx="228" cy="143" r="7" fill="#FFFDF5" stroke={INK} strokeWidth="3" />
            <Circle cx="226" cy="153" r="7" fill="#FFFDF5" stroke={INK} strokeWidth="3" />
            <Ellipse cx="140" cy="138" rx="50" ry="30" fill="#EA8C2A" stroke={INK} strokeWidth="4.2" />
            <Ellipse cx="136" cy="132" rx="34" ry="17" fill="#F5A63E" />
            <Path d="M110 124 C124 116, 146 116, 162 123" stroke="#FFE4A8" strokeWidth="5" strokeLinecap="round" fill="none" />
            <Circle cx="122" cy="144" r="3" fill="#9A3412" />
            <Circle cx="152" cy="146" r="3.5" fill="#9A3412" />
          </G>
          {/* Fresh lime wedge & red chili */}
          <Path d="M74 128 A22 22 0 0 1 108 112 L94 140 Z" fill="#84CC16" stroke={INK} strokeWidth="3.2" strokeLinejoin="round" />
          <Path d="M82 126 A14 14 0 0 1 102 117 L94 134 Z" fill="#ECFCCB" />
          <Ellipse cx="176" cy="166" rx="9" ry="5" fill="#EF4444" stroke={INK} strokeWidth="2.5" />
          <Circle cx="130" cy="162" r="5" fill="#2D936C" stroke={INK} strokeWidth="2.4" />
        </G>
      ) : category === 'beef' ? (
        <G>
          {/* Heavy dark earthenware claypot */}
          <Circle cx="56" cy="126" r="14" fill="none" stroke={INK} strokeWidth="6" />
          <Circle cx="248" cy="126" r="14" fill="none" stroke={INK} strokeWidth="6" />
          <Path d="M62 122 C62 184, 102 196, 152 196 C202 196, 242 184, 242 122 Z" fill="#47312B" stroke={INK} strokeWidth="4.5" />
          <Ellipse cx="152" cy="118" rx="92" ry="44" fill="#6B4B41" stroke={INK} strokeWidth="4.5" />
          <Ellipse cx="152" cy="120" rx="80" ry="36" fill="#522214" />
          {/* Simmering dark spiced rendang / semur chunks */}
          <Rect x="94" y="96" width="42" height="32" rx="10" fill="#7C2D12" stroke={INK} strokeWidth="3.8" />
          <Path d="M102 104 H126" stroke="#D97742" strokeWidth="3.5" strokeLinecap="round" />
          <Rect x="142" y="90" width="46" height="34" rx="10" fill="#8E3518" stroke={INK} strokeWidth="3.8" />
          <Path d="M150 98 H176" stroke="#E58B55" strokeWidth="3.5" strokeLinecap="round" />
          <Rect x="178" y="108" width="40" height="30" rx="10" fill="#6F2610" stroke={INK} strokeWidth="3.8" />
          <Rect x="116" y="114" width="46" height="32" rx="10" fill="#863116" stroke={INK} strokeWidth="3.8" />
          <Path d="M124 122 H152" stroke="#E58B55" strokeWidth="3.5" strokeLinecap="round" />
          {/* Star anise, kaffir lime leaves & crispy shallots */}
          <Ellipse cx="106" cy="128" rx="14" ry="8" fill="#2D936C" stroke={INK} strokeWidth="2.8" />
          <Ellipse cx="198" cy="96" rx="13" ry="7.5" fill="#40916C" stroke={INK} strokeWidth="2.8" />
          <Circle cx="164" cy="116" r="9" fill="#5C200E" stroke={INK} strokeWidth="2.6" />
          <Circle cx="164" cy="116" r="3" fill="#F59E0B" />
          <Ellipse cx="140" cy="108" rx="5" ry="2.5" fill="#FBBF24" />
          <Ellipse cx="148" cy="134" rx="5.5" ry="2.5" fill="#FBBF24" />
        </G>
      ) : category === 'seafood' ? (
        <G>
          {/* Oval ceramic platter + lush banana leaf */}
          <Ellipse cx="154" cy="132" rx="104" ry="58" fill="#FFFDF8" stroke={INK} strokeWidth="4.2" />
          <Ellipse cx="154" cy="132" rx="92" ry="48" fill="#40916C" stroke={INK} strokeWidth="3.6" />
          <Path d="M72 132 H236 M110 92 L124 172 M154 84 L168 180 M198 92 L208 172" stroke="#2D6A4F" strokeWidth="2.2" />
          {/* Whole crispy grilled fish */}
          <Polygon points="212,112 248,92 242,134" fill="#D98A3C" stroke={INK} strokeWidth="3.8" strokeLinejoin="round" />
          <Ellipse cx="148" cy="112" rx="68" ry="29" fill="#E9A24B" stroke={INK} strokeWidth="4.2" />
          <Ellipse cx="144" cy="105" rx="48" ry="14" fill="#F6C373" />
          {/* Grill score marks */}
          <Path d="M122 94 L114 128 M146 90 L138 132 M170 92 L162 130" stroke="#8C4218" strokeWidth="4.5" strokeLinecap="round" />
          <Circle cx="100" cy="108" r="5" fill={INK} />
          <Circle cx="99" cy="106" r="1.8" fill="#FFFFFF" />
          {/* Two plump curled orange shrimp */}
          <Path d="M150 154 C172 140, 196 146, 192 164 C186 176, 162 176, 156 166" fill="#FB7142" stroke={INK} strokeWidth="3.8" strokeLinecap="round" />
          <Path d="M110 156 C128 144, 148 150, 144 166 C138 176, 118 176, 114 166" fill="#FF8552" stroke={INK} strokeWidth="3.8" strokeLinecap="round" />
          {/* Fresh lime & cucumber */}
          <Circle cx="212" cy="154" r="13" fill="#84CC16" stroke={INK} strokeWidth="3.2" />
          <Circle cx="212" cy="154" r="8" fill="#ECFCCB" />
        </G>
      ) : category === 'tofu' ? (
        <G>
          {/* Ceramic bowl filled with crispy golden tahu & tempe */}
          <Ellipse cx="154" cy="134" rx="94" ry="52" fill="#FFFDF8" stroke={INK} strokeWidth="4.2" />
          <Ellipse cx="154" cy="134" rx="78" ry="42" fill="#8C4A22" />
          {/* Golden puffed tofu cubes */}
          <Rect x="88" y="98" width="46" height="38" rx="9" fill="#F6BE4F" stroke={INK} strokeWidth="3.8" />
          <Rect x="95" y="105" width="22" height="9" rx="4" fill="#FFF2C6" />
          <Rect x="142" y="88" width="46" height="38" rx="9" fill="#ECA936" stroke={INK} strokeWidth="3.8" />
          <Rect x="149" y="95" width="22" height="9" rx="4" fill="#FFF2C6" />
          {/* Caramelized tempeh strips with soybean speckles */}
          <G transform="rotate(14 196 130)">
            <Rect x="166" y="112" width="56" height="32" rx="9" fill="#C67432" stroke={INK} strokeWidth="3.8" />
            <Circle cx="178" cy="124" r="3.2" fill="#FDE7C5" />
            <Circle cx="192" cy="120" r="3.2" fill="#FDE7C5" />
            <Circle cx="204" cy="128" r="3.2" fill="#FDE7C5" />
            <Circle cx="186" cy="133" r="3.2" fill="#FDE7C5" />
          </G>
          <Rect x="114" y="122" width="48" height="36" rx="9" fill="#F6BE4F" stroke={INK} strokeWidth="3.8" />
          <Rect x="121" y="129" width="22" height="8" rx="4" fill="#FFF2C6" />
          {/* Green bean bits, chili & sesame */}
          <Rect x="158" y="144" width="18" height="9" rx="4.5" fill="#40916C" stroke={INK} strokeWidth="2.6" />
          <Ellipse cx="136" cy="118" rx="8" ry="5" fill="#EF4444" stroke={INK} strokeWidth="2.6" />
          <Circle cx="182" cy="108" r="5" fill="#40916C" stroke={INK} strokeWidth="2.4" />
        </G>
      ) : category === 'veggie' ? (
        <G>
          {/* Wide ceramic serving dish */}
          <Ellipse cx="154" cy="132" rx="98" ry="54" fill="#FFFDF8" stroke={INK} strokeWidth="4.2" />
          <Ellipse cx="154" cy="132" rx="82" ry="44" fill="#DCEBD8" />
          {/* Lush layered stir-fried greens */}
          <Ellipse cx="106" cy="120" rx="34" ry="21" fill="#40916C" stroke={INK} strokeWidth="3.6" />
          <Ellipse cx="156" cy="106" rx="38" ry="24" fill="#2D6A4F" stroke={INK} strokeWidth="3.6" />
          <Ellipse cx="202" cy="122" rx="32" ry="20" fill="#40916C" stroke={INK} strokeWidth="3.6" />
          <Ellipse cx="150" cy="136" rx="44" ry="22" fill="#52B788" stroke={INK} strokeWidth="3.6" />
          <Path d="M126 132 Q152 122 178 134" stroke="#B7E4C7" strokeWidth="4" strokeLinecap="round" fill="none" />
          {/* Scalloped bright carrot wheels */}
          <Circle cx="114" cy="140" r="14" fill="#F97316" stroke={INK} strokeWidth="3.2" />
          <Circle cx="114" cy="140" r="5" fill="#FDE047" />
          <Circle cx="196" cy="138" r="13" fill="#F97316" stroke={INK} strokeWidth="3.2" />
          <Circle cx="196" cy="138" r="4.5" fill="#FDE047" />
          {/* Cute sliced mushrooms & chili */}
          <Path d="M140 116 C140 94, 174 94, 174 116 Z" fill="#C69C72" stroke={INK} strokeWidth="3.5" />
          <Rect x="151" y="114" width="12" height="14" rx="4" fill="#FAF0E4" stroke={INK} strokeWidth="3" />
          <Ellipse cx="136" cy="132" rx="8" ry="5" fill="#EF4444" stroke={INK} strokeWidth="2.5" />
          <Ellipse cx="174" cy="146" rx="8" ry="5" fill="#EF4444" stroke={INK} strokeWidth="2.5" />
        </G>
      ) : category === 'soup' ? (
        <G>
          {/* Deep patterned soto/bakso bowl */}
          <Path d="M62 122 C62 184, 102 198, 152 198 C202 198, 242 184, 242 122 Z" fill="#14453D" stroke={INK} strokeWidth="4.4" />
          <Path d="M74 156 Q152 172 230 156" stroke="#F4D35E" strokeWidth="6" strokeLinecap="round" fill="none" />
          <Ellipse cx="152" cy="118" rx="92" ry="44" fill="#FFFDF8" stroke={INK} strokeWidth="4.4" />
          <Ellipse cx="152" cy="120" rx="80" ry="36" fill="#E89D2C" />
          <Ellipse cx="152" cy="122" rx="68" ry="27" fill="#F5B841" />
          {/* Plump bakso meatballs */}
          <Circle cx="114" cy="122" r="19" fill="#9A5B3C" stroke={INK} strokeWidth="3.8" />
          <Path d="M104 114 Q114 108 122 114" stroke="#D19879" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <Circle cx="152" cy="134" r="18" fill="#874D31" stroke={INK} strokeWidth="3.8" />
          <Path d="M144 126 Q152 122 160 126" stroke="#C58B6D" strokeWidth="3" strokeLinecap="round" fill="none" />
          {/* Soft-boiled egg half */}
          <Ellipse cx="192" cy="116" rx="22" ry="16" fill="#FFFFFF" stroke={INK} strokeWidth="3.5" />
          <Circle cx="192" cy="116" r="9.5" fill="#F97316" />
          <Circle cx="189" cy="113" r="3" fill="#FFFDF5" />
          {/* Scallions, lime & noodles */}
          <Path d="M98 102 Q132 92 166 102" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" fill="none" />
          <Circle cx="140" cy="108" r="5.5" fill="#2D936C" stroke={INK} strokeWidth="2.4" />
          <Circle cx="174" cy="136" r="5" fill="#2D936C" stroke={INK} strokeWidth="2.4" />
          <Circle cx="132" cy="144" r="4.5" fill="#EF4444" stroke={INK} strokeWidth="2.2" />
        </G>
      ) : category === 'noodle' ? (
        <G>
          {/* Warm stoneware plate */}
          <Ellipse cx="154" cy="134" rx="98" ry="52" fill="#FFFDF8" stroke={INK} strokeWidth="4.2" />
          {/* Springy amber noodle heap */}
          <Ellipse cx="154" cy="124" rx="74" ry="38" fill="#E8933C" stroke={INK} strokeWidth="4.2" />
          <Path d="M96 122 C116 100, 140 138, 166 112 C186 94, 206 116, 214 128" stroke="#F8C66D" strokeWidth="6" strokeLinecap="round" fill="none" />
          <Path d="M104 138 C130 118, 162 152, 202 132" stroke="#C4661F" strokeWidth="5.5" strokeLinecap="round" fill="none" />
          <Path d="M112 108 C138 94, 168 118, 196 104" stroke="#B45309" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          {/* Sunny fried egg perched on top */}
          <Ellipse cx="156" cy="106" rx="28" ry="18" fill="#FFFFFF" stroke={INK} strokeWidth="3.6" />
          <Circle cx="156" cy="104" r="11" fill="#FFB703" stroke={INK} strokeWidth="3" />
          <Circle cx="152" cy="100" r="3" fill="#FFFDF5" />
          {/* Pakcoy leaves & chili */}
          <Ellipse cx="102" cy="136" rx="16" ry="9" fill="#40916C" stroke={INK} strokeWidth="3" />
          <Ellipse cx="204" cy="136" rx="15" ry="8.5" fill="#52B788" stroke={INK} strokeWidth="3" />
          <Circle cx="190" cy="108" r="5.5" fill="#EF4444" stroke={INK} strokeWidth="2.4" />
        </G>
      ) : category === 'rice' ? (
        <G>
          {/* Classic Indonesian Nasi Goreng plate */}
          <Ellipse cx="154" cy="134" rx="100" ry="54" fill="#FFFDF8" stroke={INK} strokeWidth="4.2" />
          {/* Generous mound of golden fried rice */}
          <Path d="M84 136 C84 72, 210 72, 210 136 Z" fill="#DF893C" stroke={INK} strokeWidth="4.2" strokeLinejoin="round" />
          <Path d="M98 128 C102 90, 192 90, 196 128" fill="#EC9E4F" />
          {/* Little rice/scallion/chili confetti dots */}
          <Circle cx="116" cy="116" r="4" fill="#2D936C" />
          <Circle cx="144" cy="126" r="4" fill="#EF4444" />
          <Circle cx="176" cy="120" r="4" fill="#2D936C" />
          <Circle cx="132" cy="104" r="3.5" fill="#FDE047" />
          {/* Sunny-side-up egg crown */}
          <Ellipse cx="148" cy="92" rx="32" ry="17" fill="#FFFFFF" stroke={INK} strokeWidth="3.8" />
          <Circle cx="148" cy="90" r="12" fill="#FFB703" stroke={INK} strokeWidth="3.2" />
          <Circle cx="144" cy="86" r="3.2" fill="#FFFDF5" />
          {/* Crispy kerupuk cracker, cucumber & tomato */}
          <Ellipse cx="82" cy="140" rx="24" ry="16" fill="#FCE5B6" stroke={INK} strokeWidth="3.6" />
          <Path d="M72 136 Q82 130 92 142" stroke="#D9A760" strokeWidth="3" strokeLinecap="round" fill="none" />
          <Circle cx="218" cy="130" r="16" fill="#40916C" stroke={INK} strokeWidth="3.4" />
          <Circle cx="218" cy="130" r="10" fill="#D8F3DC" />
          <Circle cx="200" cy="150" r="13" fill="#EF4444" stroke={INK} strokeWidth="3.2" />
        </G>
      ) : category === 'dessert' ? (
        <G>
          {/* Scalloped pastry plate */}
          <Ellipse cx="140" cy="144" rx="88" ry="44" fill="#FFFDF8" stroke={INK} strokeWidth="4.2" />
          {/* Layered Pandan Sponge Cake Slice */}
          <Polygon points="82,152 178,152 178,94 82,110" fill="#52B788" stroke={INK} strokeWidth="4.2" strokeLinejoin="round" />
          <Polygon points="82,110 178,94 148,70 72,88" fill="#FFF8E8" stroke={INK} strokeWidth="4.2" strokeLinejoin="round" />
          <Line x1="85" y1="130" x2="175" y2="120" stroke="#FFFDF7" strokeWidth="8" />
          <Line x1="85" y1="130" x2="175" y2="120" stroke="#FBCFE8" strokeWidth="3" />
          {/* Whipped cream swirl & glossy red cherry */}
          <Circle cx="126" cy="84" r="13" fill="#FFFDF8" stroke={INK} strokeWidth="3.2" />
          <Circle cx="126" cy="72" r="11" fill="#E11D48" stroke={INK} strokeWidth="3.4" />
          <Circle cx="122" cy="68" r="3" fill="#FFFDF5" />
          <Path d="M126 61 C128 50, 140 48, 144 54" stroke="#2D6A4F" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          {/* Cozy warm teacup beside */}
          <Ellipse cx="248" cy="142" rx="34" ry="14" fill="#FFFDF8" stroke={INK} strokeWidth="3.5" />
          <Path d="M222 104 H274 V134 C274 146, 222 146, 222 134 Z" fill="#F4A261" stroke={INK} strokeWidth="3.8" />
          <Path d="M274 112 C288 112, 288 130, 274 130" fill="none" stroke={INK} strokeWidth="3.8" />
          <Ellipse cx="248" cy="104" rx="26" ry="8" fill="#FFF8EC" stroke={INK} strokeWidth="3.2" />
          <Ellipse cx="248" cy="104" rx="20" ry="5" fill="#92400E" />
        </G>
      ) : (
        <G>
          {/* General cozy home-cooked bubbling claypot */}
          <Circle cx="62" cy="132" r="13" fill="none" stroke={INK} strokeWidth="5.5" />
          <Circle cx="242" cy="132" r="13" fill="none" stroke={INK} strokeWidth="5.5" />
          <Path d="M68 124 C68 184, 102 196, 152 196 C202 196, 236 184, 236 124 Z" fill="#C2410C" stroke={INK} strokeWidth="4.4" />
          <Path d="M80 156 Q152 172 224 156" stroke="#FDE68A" strokeWidth="5" strokeLinecap="round" fill="none" />
          {/* Slightly popped lid showing savory warmth */}
          <G transform="rotate(-7 152 110)">
            <Path d="M66 118 C82 78, 222 78, 238 118 Z" fill="#EA580C" stroke={INK} strokeWidth="4.4" strokeLinejoin="round" />
            <Path d="M96 98 Q152 84 202 98" stroke="#FDBA74" strokeWidth="4.5" strokeLinecap="round" fill="none" />
            <Circle cx="152" cy="82" r="10" fill="#FACC15" stroke={INK} strokeWidth="3.8" />
          </G>
          {/* Fresh herb sprigs around base */}
          <Ellipse cx="88" cy="192" rx="14" ry="7" fill="#40916C" stroke={INK} strokeWidth="2.8" />
          <Ellipse cx="216" cy="190" rx="14" ry="7" fill="#52B788" stroke={INK} strokeWidth="2.8" />
        </G>
      )}
      {/* Crisp static cartoony steam wisps & food-glint sparkle (zero continuous CPU timers) */}
      <G>
        <Path d="M126 56 C118 44, 134 34, 126 20" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="6" strokeLinecap="round" fill="none" />
        <Path d="M126 56 C118 44, 134 34, 126 20" stroke={INK} strokeOpacity="0.34" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <Path d="M156 58 C148 44, 164 32, 156 16" stroke="#FFFFFF" strokeOpacity="0.9" strokeWidth="6.5" strokeLinecap="round" fill="none" />
        <Path d="M156 58 C148 44, 164 32, 156 16" stroke={INK} strokeOpacity="0.38" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        <Path d="M186 56 C178 44, 194 34, 186 22" stroke="#FFFFFF" strokeOpacity="0.82" strokeWidth="6" strokeLinecap="round" fill="none" />
        <Path d="M186 56 C178 44, 194 34, 186 22" stroke={INK} strokeOpacity="0.32" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <Path
          d="M286 106 L289 114 L297 117 L289 120 L286 128 L283 120 L275 117 L283 114 Z"
          fill="#FACC15"
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <Path
          d="M44 106 L46 111 L51 113 L46 115 L44 120 L42 115 L37 113 L42 111 Z"
          fill="#FFFDF5"
          stroke={INK}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </G>
    </Svg>
  );
}

let dishInstanceSeq = 0;

interface RecipeArtProps {
  recipe: Pick<Recipe, 'title' | 'photoUrl' | 'ingredients'>;
  style?: StyleProp<ViewStyle>;
  variant?: 'hero' | 'thumb' | 'mini';
}

export function RecipeArt({ recipe, style }: RecipeArtProps) {
  const idPrefixRef = useRef<string | null>(null);
  if (!idPrefixRef.current) {
    idPrefixRef.current = `dish-${++dishInstanceSeq}`;
  }

  if (recipe.photoUrl) {
    return (
      <View style={[styles.wrap, style]}>
        <FadeInImage source={{ uri: recipe.photoUrl }} style={styles.fill} resizeMode="cover" />
      </View>
    );
  }

  const category = detectDishCategory(recipe);
  const bg = THEME_PALETTE[category].tableA;

  return (
    <View style={[styles.wrap, { backgroundColor: bg }, style]}>
      <RichDoodleDishSvg category={category} idPrefix={idPrefixRef.current} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#F6DFB7',
    position: 'relative',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
});
