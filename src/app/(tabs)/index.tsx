import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { FadeSlideIn, PressScale, SkeletonCard } from '@/components/Motion';
import { RecipeArt } from '@/components/RecipeArt';
import { useKeyboardVisible } from '@/components/SmartKeyboardAvoidingView';
import { FRIDGE_FILTERS } from '@/data/seedData';
import { fmt, useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import { radius, space } from '@/theme/tokens';
import type { Recipe, RecipeIngredient } from '@/types/models';

const PRESET_SYNONYMS: Record<string, string[]> = {
  babi: ['babi', 'pork', 'samcan', 'kapsim', 'bakut', 'bacon', 'chasiu', 'siobak', 'lapchiong'],
  ayam: ['ayam', 'chicken', 'fillet', 'sayap', 'ceker', 'dada ayam', 'paha ayam'],
  sapi: ['sapi', 'beef', 'rendang', 'rawon', 'sandung lamur', 'has dalam', 'kornet', 'iga sapi', 'buntut'],
  ikan: [
    'ikan',
    'fish',
    'cakalang',
    'tuna',
    'salmon',
    'kembung',
    'tongkol',
    'gurame',
    'lele',
    'udang',
    'shrimp',
    'cumi',
    'squid',
    'kerang',
    'kepiting',
    'seafood',
  ],
  telur: ['telur', 'telor', 'egg'],
  tahu: ['tahu', 'tempe', 'tofu', 'tempeh'],
  sayur: [
    'sayur',
    'bayam',
    'kangkung',
    'wortel',
    'kol',
    'kubis',
    'tauge',
    'sawi',
    'buncis',
    'brokoli',
    'terong',
    'bunga pepaya',
    'daun ubi',
    'daun singkong',
    'jamur',
    'veg',
  ],
};

function ingredientMatchesPreset(ing: RecipeIngredient, key: string): boolean {
  if (ing.fridgeKey === key) return true;
  const lower = ing.name.toLowerCase();
  const terms = PRESET_SYNONYMS[key] ?? [key];
  return terms.some((term) => lower.includes(term));
}

function recipeMatchesPreset(recipe: Recipe, key: string): boolean {
  if (recipe.ingredients.some((i) => ingredientMatchesPreset(i, key))) return true;
  const titleLower = recipe.title.toLowerCase();
  const terms = PRESET_SYNONYMS[key] ?? [key];
  return terms.some((term) => titleLower.includes(term));
}

function recipeMatchesCustomTerm(recipe: Recipe, term: string): boolean {
  return (
    recipe.ingredients.some((i) => i.name.toLowerCase().includes(term)) ||
    recipe.title.toLowerCase().includes(term)
  );
}

type GridEntry = { kind: 'recipe'; recipe: Recipe } | { kind: 'add_card' };

export default function RecipesTab() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;
  const keyboardVisible = useKeyboardVisible();
  // Support 2-column grid starting on iPad / tablet portrait (744px+)
  const gridCols = width >= 1340 ? 3 : width >= 744 ? 2 : 1;

  const { theme, fs, lh } = useTheme();
  const { t, lang } = useT();
  const recipes = useHouseStore((s) => s.recipes);
  const syncStatus = useHouseStore((s) => s.syncStatus);
  const syncRemoteData = useHouseStore((s) => s.syncRemoteData);
  const c = theme.colors;

  const [query, setQuery] = useState('');
  const [selectedFridge, setSelectedFridge] = useState<string[]>([]);
  const [customFridge, setCustomFridge] = useState<string[]>([]);
  const [fridgeSearchOpen, setFridgeSearchOpen] = useState(false);
  const [fridgeQuery, setFridgeQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const fridgeInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    await syncRemoteData();
    setRefreshing(false);
  };

  const toggleFridge = (key: string) => {
    setSelectedFridge((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const addCustomFridgeTerm = () => {
    const clean = fridgeQuery.trim().toLowerCase();
    if (!clean) return;
    setCustomFridge((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setFridgeQuery('');
  };

  const removeCustomFridgeTerm = (term: string) => {
    setCustomFridge((prev) => prev.filter((x) => x !== term));
  };

  const clearAllFridge = () => {
    setSelectedFridge([]);
    setCustomFridge([]);
    setFridgeQuery('');
  };

  const toggleFridgeSearch = () => {
    setFridgeSearchOpen((open) => {
      const next = !open;
      if (next) {
        setTimeout(() => fridgeInputRef.current?.focus(), 60);
      } else {
        setFridgeQuery('');
      }
      return next;
    });
  };

  const liveFridgeTerm = fridgeQuery.trim().toLowerCase();
  const activeCustomTerms = useMemo(() => {
    if (!liveFridgeTerm || customFridge.includes(liveFridgeTerm)) return customFridge;
    return [...customFridge, liveFridgeTerm];
  }, [customFridge, liveFridgeTerm]);

  const hasAnyFridgeFilter = selectedFridge.length > 0 || activeCustomTerms.length > 0;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => {
      const matchesQuery =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q));
      if (!matchesQuery) return false;
      if (!hasAnyFridgeFilter) return true;

      const matchesPreset = selectedFridge.some((key) => recipeMatchesPreset(r, key));
      const matchesCustom = activeCustomTerms.some((term) => recipeMatchesCustomTerm(r, term));
      return matchesPreset || matchesCustom;
    });
  }, [recipes, query, hasAnyFridgeFilter, selectedFridge, activeCustomTerms]);

  const desktopGridRows = useMemo(() => {
    if (gridCols <= 1) return [];
    const entries: GridEntry[] = filtered.map((recipe) => ({ kind: 'recipe', recipe }));
    // Keep desktop grid balanced & inviting when household only has a few recipes yet
    if (!query.trim() && !hasAnyFridgeFilter && entries.length > 0 && entries.length < gridCols * 2) {
      entries.push({ kind: 'add_card' });
    }
    const rows: Array<Array<GridEntry | null>> = [];
    for (let i = 0; i < entries.length; i += gridCols) {
      const row: Array<GridEntry | null> = entries.slice(i, i + gridCols);
      while (row.length < gridCols) row.push(null);
      rows.push(row);
    }
    return rows;
  }, [filtered, gridCols, query, hasAnyFridgeFilter]);

  const isInitialLoading = syncStatus === 'syncing' && recipes.length === 0 && !refreshing;

  return (
    <View style={{ flex: 1, backgroundColor: c.ground }}>
    <ScrollView
      style={{ flex: 1, backgroundColor: c.ground }}
      contentContainerStyle={[
        styles.scrollContent,
        isDesktop ? styles.scrollContentDesktop : undefined,
      ]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void handleRefresh()}
          tintColor={c.wordmarkAccent}
          colors={[c.primary]}
        />
      }
    >
      <View style={[styles.container, isDesktop ? styles.containerDesktop : undefined]}>
        {/* Editorial Desktop Page Title */}
        {isDesktop ? (
          <View style={styles.desktopHeaderRow}>
            <View style={{ gap: 4 }}>
              <Text style={[styles.desktopPageTitle, { color: c.ink, fontSize: fs(26), lineHeight: lh(32) }]}>
                {lang === 'en' ? 'Family Recipes' : 'Resep Keluarga'}
              </Text>
              <Text style={[styles.desktopPageSub, { color: c.inkMuted, fontSize: fs(13), lineHeight: lh(19) }]}>
                {lang === 'en'
                  ? `${recipes.length} saved home dishes — pick what to cook today`
                  : `${recipes.length} resep rumahan tersimpan — pilih mau masak apa hari ini`}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Modern Pill Search (Full-width on Mobile; Desktop pairs with Add CTA) */}
        <View style={styles.topRow}>
          <View testID="bh-input-shell" style={[styles.searchBox, { backgroundColor: c.surface, borderColor: c.borderControl, borderWidth: 1 }]}>
            <Feather name="search" size={17} color={c.inkMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t.recipes.searchPlaceholder}
              placeholderTextColor={c.inkMuted}
              style={[
                styles.searchInput,
                {
                  color: c.ink,
                  fontSize: Platform.OS === 'web' ? Math.max(fs(15), 16) : fs(15),
                },
              ]}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear search">
                <Feather name="x" size={17} color={c.inkMuted} />
              </Pressable>
            ) : null}
          </View>

          {isDesktop ? (
            <PressScale
              scaleTo={0.96}
              hoverLift
              haptic
              onPress={() => router.push('/recipe/new')}
              style={[styles.addBtn, { backgroundColor: c.primary }]}
            >
              <Feather name="plus" size={17} color={c.primaryText} />
              <Text style={[styles.addBtnText, { color: c.primaryText, fontSize: fs(14) }]}>
                {t.recipes.newRecipeBtn.replace(/^\+\s*/, '')}
              </Text>
            </PressScale>
          ) : null}
        </View>

        {/* Compact Single-Rail Fridge Ingredient Filter */}
        <View style={styles.fridgeSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            <PressScale
              scaleTo={0.95}
              onPress={clearAllFridge}
              style={[
                styles.chip,
                {
                  backgroundColor: !hasAnyFridgeFilter ? c.headerBg : c.surface,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color: !hasAnyFridgeFilter ? c.headerText : c.ink,
                    fontSize: fs(13),
                  },
                ]}
              >
                {t.recipes.fridgeAll}
              </Text>
            </PressScale>

            {customFridge.map((term) => (
              <PressScale
                key={`custom-${term}`}
                scaleTo={0.95}
                onPress={() => removeCustomFridgeTerm(term)}
                style={[styles.chip, styles.customChip, { backgroundColor: c.primary }]}
              >
                <Text style={[styles.chipText, { color: c.primaryText, fontSize: fs(13) }]}>
                  {term}
                </Text>
                <Feather name="x" size={13} color={c.primaryText} />
              </PressScale>
            ))}

            {FRIDGE_FILTERS.map((item) => {
              const active = selectedFridge.includes(item.key);
              return (
                <PressScale
                  key={item.key}
                  scaleTo={0.95}
                  onPress={() => toggleFridge(item.key)}
                  style={[
                    styles.chip,
                    { backgroundColor: active ? c.headerBg : c.surface },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? c.headerText : c.ink, fontSize: fs(13) },
                    ]}
                  >
                    {lang === 'en' ? item.labelEn : item.labelId}
                  </Text>
                </PressScale>
              );
            })}

            <PressScale
              scaleTo={0.95}
              onPress={toggleFridgeSearch}
              style={[
                styles.chip,
                styles.customChip,
                {
                  backgroundColor:
                    fridgeSearchOpen || activeCustomTerms.length > 0 ? c.headerBg : c.surface,
                  borderWidth: 1,
                  borderColor:
                    fridgeSearchOpen || activeCustomTerms.length > 0 ? c.headerBg : c.border,
                },
              ]}
            >
              <Feather
                name={fridgeSearchOpen ? 'x' : 'plus'}
                size={13}
                color={
                  fridgeSearchOpen || activeCustomTerms.length > 0
                    ? c.headerText
                    : c.wordmarkAccent
                }
              />
              <Text
                style={[
                  styles.chipText,
                  {
                    color:
                      fridgeSearchOpen || activeCustomTerms.length > 0
                        ? c.headerText
                        : c.wordmarkAccent,
                    fontSize: fs(13),
                  },
                ]}
              >
                {t.recipes.fridgeSearchBtn}
              </Text>
            </PressScale>
          </ScrollView>

          {fridgeSearchOpen ? (
            <FadeSlideIn distance={6} duration={180}>
              <View
                testID="bh-input-shell"
                style={[
                  styles.fridgeSearchBar,
                  { backgroundColor: c.surface, borderColor: c.border },
                ]}
              >
                <Feather name="search" size={16} color={c.inkMuted} />
                <TextInput
                  ref={fridgeInputRef}
                  value={fridgeQuery}
                  onChangeText={setFridgeQuery}
                  onSubmitEditing={addCustomFridgeTerm}
                  returnKeyType="search"
                  placeholder={t.recipes.fridgeSearchPlaceholder}
                  placeholderTextColor={c.inkMuted}
                  style={[
                    styles.fridgeSearchInput,
                    {
                      color: c.ink,
                      fontSize: Platform.OS === 'web' ? Math.max(fs(14), 16) : fs(14),
                    },
                  ]}
                />
                {fridgeQuery.trim().length > 0 ? (
                  <PressScale
                    scaleTo={0.92}
                    onPress={addCustomFridgeTerm}
                    style={[styles.fridgeAddPill, { backgroundColor: c.headerBg }]}
                  >
                    <Feather name="plus" size={14} color={c.headerText} />
                    <Text style={[styles.fridgeAddText, { color: c.headerText, fontSize: fs(12) }]}>
                      {t.recipes.fridgeAddBtn}
                    </Text>
                  </PressScale>
                ) : null}
              </View>
            </FadeSlideIn>
          ) : null}
        </View>

        {/* Clean Modern Recipe Feed (Multi-Column Visual Cards on Tablet/Desktop, Compact List on Mobile) */}
        {isInitialLoading ? (
          <View style={styles.listGap}>
            <SkeletonCard surfaceColor={c.surface} shimmerColor={c.surfaceMuted} withMedia lines={2} />
            <SkeletonCard surfaceColor={c.surface} shimmerColor={c.surfaceMuted} withMedia lines={2} />
            <SkeletonCard surfaceColor={c.surface} shimmerColor={c.surfaceMuted} withMedia lines={2} />
          </View>
        ) : filtered.length === 0 ? (
          <FadeSlideIn>
            <View style={[styles.emptyBox, { backgroundColor: c.surface }]}>
              <Feather name="book-open" size={28} color={c.inkMuted} />
              <Text style={[styles.emptyTitle, { color: c.ink, fontSize: fs(17) }]}>
                {t.recipes.emptyTitle}
              </Text>
              <Text style={[styles.emptySub, { color: c.inkMuted, fontSize: fs(14) }]}>
                {t.recipes.emptySub}
              </Text>
            </View>
          </FadeSlideIn>
        ) : gridCols > 1 ? (
          <View style={styles.desktopGrid}>
            {desktopGridRows.map((row, rIdx) => (
              <View key={`row-${rIdx}`} style={styles.desktopGridRow}>
                {row.map((entry, cIdx) => {
                  if (!entry) {
                    return <View key={`empty-${rIdx}-${cIdx}`} style={{ flex: 1 }} />;
                  }
                  if (entry.kind === 'add_card') {
                    return (
                      <PressScale
                        key="add-recipe-card"
                        scaleTo={0.98}
                        outerStyle={{ flex: 1 }}
                        onPress={() => router.push('/recipe/new')}
                        style={[
                          styles.addInviteCard,
                          { backgroundColor: c.surface, borderColor: c.border },
                        ]}
                      >
                        <View style={[styles.addInviteOrb, { backgroundColor: c.surfaceMuted }]}>
                          <Feather name="plus" size={22} color={c.wordmarkAccent} />
                        </View>
                        <Text style={[styles.addInviteTitle, { color: c.ink, fontSize: fs(15) }]}>
                          {lang === 'en' ? 'Add a Family Recipe' : 'Catet Resep Baru'}
                        </Text>
                        <Text style={[styles.addInviteSub, { color: c.inkMuted, fontSize: fs(12.5) }]}>
                          {lang === 'en'
                            ? 'Save ingredients, steps & timers (+30 Coin)'
                            : 'Simpan bahan, langkah & timer (+30 Coin)'}
                        </Text>
                      </PressScale>
                    );
                  }
                  const { recipe } = entry;
                  const matchCount = hasAnyFridgeFilter
                    ? recipe.ingredients.filter(
                        (i) =>
                          selectedFridge.some((key) => ingredientMatchesPreset(i, key)) ||
                          activeCustomTerms.some((term) => i.name.toLowerCase().includes(term)),
                      ).length
                    : 0;
                  return (
                    <PressScale
                      key={recipe.id}
                      scaleTo={0.985}
                      hoverLift
                      outerStyle={{ flex: 1 }}
                      onPress={() => router.push(`/recipe/${recipe.id}`)}
                      style={[
                        styles.desktopRecipeCard,
                        { backgroundColor: c.surface, borderColor: c.border },
                      ]}
                    >
                      <RecipeArt
                        recipe={recipe}
                        style={[styles.desktopCover, { backgroundColor: c.surfaceMuted }]}
                        variant="hero"
                      />
                      <View style={styles.desktopCardBody}>
                        <Text
                          style={[styles.recipeTitle, { color: c.ink, fontSize: fs(17), lineHeight: lh(23) }]}
                          numberOfLines={2}
                        >
                          {recipe.title}
                        </Text>
                        <Text style={[styles.metaMuted, { color: c.inkMuted, fontSize: fs(13), lineHeight: lh(18) }]}>
                          {recipe.authorName} •{' '}
                          {fmt(t.recipes.servingsShort, { n: recipe.baseServings })} •{' '}
                          {lang === 'en'
                            ? `${recipe.steps.length} steps`
                            : `${recipe.steps.length} langkah`}
                        </Text>
                        {matchCount > 0 ? (
                          <View style={styles.readyLine}>
                            <View style={[styles.readyDot, { backgroundColor: c.ready }]} />
                            <Text style={[styles.readyText, { color: c.ready, fontSize: fs(12) }]}>
                              {fmt(t.recipes.matchCount, { n: matchCount })}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </PressScale>
                  );
                })}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.listGap}>
            {filtered.map((recipe, idx) => {
              const matchCount = hasAnyFridgeFilter
                ? recipe.ingredients.filter(
                    (i) =>
                      selectedFridge.some((key) => ingredientMatchesPreset(i, key)) ||
                      activeCustomTerms.some((term) => i.name.toLowerCase().includes(term)),
                  ).length
                : 0;
              return (
                <FadeSlideIn key={recipe.id} delay={Math.min(idx * 35, 140)} distance={8}>
                  <PressScale
                    scaleTo={0.985}
                    hoverLift
                    onPress={() => router.push(`/recipe/${recipe.id}`)}
                    style={[styles.recipeCard, { backgroundColor: c.surface }]}
                  >
                    <RecipeArt
                      recipe={recipe}
                      style={[styles.recipeThumb, { backgroundColor: c.surfaceMuted }]}
                      variant="thumb"
                    />
                    <View style={styles.recipeInfo}>
                      <Text
                        style={[styles.recipeTitle, { color: c.ink, fontSize: fs(17), lineHeight: lh(23) }]}
                        numberOfLines={2}
                      >
                        {recipe.title}
                      </Text>
                      <Text style={[styles.metaMuted, { color: c.inkMuted, fontSize: fs(13), lineHeight: lh(18) }]}>
                        {recipe.authorName} •{' '}
                        {fmt(t.recipes.servingsShort, { n: recipe.baseServings })}
                      </Text>
                      {matchCount > 0 ? (
                        <View style={styles.readyLine}>
                          <View style={[styles.readyDot, { backgroundColor: c.ready }]} />
                          <Text style={[styles.readyText, { color: c.ready, fontSize: fs(12) }]}>
                            {fmt(t.recipes.matchCount, { n: matchCount })}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={[styles.chevPill, { backgroundColor: c.ground }]}>
                      <Feather name="chevron-right" size={18} color={c.inkMuted} />
                    </View>
                  </PressScale>
                </FadeSlideIn>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>

    {/* Mobile Thumb-Zone Primary Create FAB (Easy 1-hand reach; hides with keyboard; Bacon respects right clearance) */}
    {!isDesktop && !keyboardVisible ? (
      <View pointerEvents="box-none" style={styles.fabWrap}>
        <PressScale
          scaleTo={0.94}
          haptic
          accessibilityRole="button"
          accessibilityLabel={t.recipes.newRecipeBtn.replace(/^\+\s*/, '')}
          onPress={() => router.push('/recipe/new')}
          style={[styles.fabBtn, { backgroundColor: c.primary }]}
        >
          <Feather name="plus" size={20} color={c.primaryText} />
          <Text style={[styles.fabText, { color: c.primaryText, fontSize: Math.min(fs(14), 16) }]}>
            {t.recipes.newRecipeBtn.replace(/^\+\s*/, '')}
          </Text>
        </PressScale>
      </View>
    ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    paddingBottom: 96,
  },
  scrollContentDesktop: {
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: 76,
  },
  container: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    gap: space.md,
  },
  containerDesktop: {
    maxWidth: 1140,
    gap: space.lg,
  },
  desktopHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  desktopPageTitle: {
    fontFamily: fonts.extrabold,
    letterSpacing: -0.3,
  },
  desktopPageSub: {
    fontFamily: fonts.regular,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  searchBox: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.full,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    shadowColor: '#0E241E',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    paddingVertical: space.xs,
  },
  addBtn: {
    minHeight: 46,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  addBtnText: {
    fontFamily: fonts.bold,
  },
  fabWrap: {
    position: 'absolute',
    right: space.md,
    bottom: 14,
    zIndex: 55,
  },
  fabBtn: {
    minHeight: 50,
    paddingHorizontal: 18,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    shadowColor: '#0E241E',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  fabText: {
    fontFamily: fonts.extrabold,
  },
  fridgeSection: {
    gap: space.xs,
  },
  fridgeSearchBar: {
    minHeight: 46,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingLeft: space.sm,
    paddingRight: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    shadowColor: '#0E241E',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  fridgeSearchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    paddingVertical: space.xs,
  },
  fridgeAddPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xxs,
    paddingHorizontal: space.sm,
    minHeight: 36,
    borderRadius: radius.md,
  },
  fridgeAddText: {
    fontFamily: fonts.bold,
  },
  customChip: {
    flexDirection: 'row',
    gap: space.xxs,
  },
  chipsRow: {
    gap: space.xs,
    paddingRight: space.xs,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 42,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  chipText: {
    fontFamily: fonts.semibold,
  },
  desktopGrid: {
    gap: space.md,
  },
  desktopGridRow: {
    flexDirection: 'row',
    gap: space.md,
  },
  desktopRecipeCard: {
    flex: 1,
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  desktopCover: {
    width: '100%',
    height: 172,
  },
  desktopCardBody: {
    padding: space.md,
    gap: space.xxs,
  },
  addInviteCard: {
    flex: 1,
    minHeight: 248,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    padding: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  addInviteOrb: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  addInviteTitle: {
    fontFamily: fonts.extrabold,
    textAlign: 'center',
  },
  addInviteSub: {
    fontFamily: fonts.semibold,
    textAlign: 'center',
  },
  listGap: {
    gap: 11,
  },
  recipeCard: {
    borderRadius: 20,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  recipeThumb: {
    width: 78,
    height: 78,
    borderRadius: 15,
  },
  recipeInfo: {
    flex: 1,
    gap: 3,
  },
  recipeTitle: {
    fontFamily: fonts.extrabold,
    lineHeight: 22,
  },
  metaMuted: {
    fontFamily: fonts.semibold,
  },
  readyLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  readyDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  readyText: {
    fontFamily: fonts.bold,
  },
  chevPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    borderRadius: 22,
    padding: 32,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontFamily: fonts.extrabold,
    textAlign: 'center',
  },
  emptySub: {
    fontFamily: fonts.semibold,
    textAlign: 'center',
  },
});
