import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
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
import { useKeyboardVisible } from '@/components/SmartKeyboardAvoidingView';
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import { radius, space } from '@/theme/tokens';
import type { FamilyNote } from '@/types/models';

export default function NotesTab() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;
  const keyboardVisible = useKeyboardVisible();
  // Support 2-column grid starting on iPad / tablet portrait (744px+)
  const gridCols = width >= 1340 ? 3 : width >= 744 ? 2 : 1;

  const { theme, fs, lh } = useTheme();
  const { t, lang } = useT();
  const notes = useHouseStore((s) => s.notes);
  const syncStatus = useHouseStore((s) => s.syncStatus);
  const syncRemoteData = useHouseStore((s) => s.syncRemoteData);
  const togglePinNote = useHouseStore((s) => s.togglePinNote);
  const c = theme.colors;

  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    await syncRemoteData();
    setRefreshing(false);
  };

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.blocks.some((b) => b.text.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [notes, query]);

  const noteRows = useMemo(() => {
    if (gridCols <= 1) return [];
    const rows: Array<Array<FamilyNote | null>> = [];
    for (let i = 0; i < sorted.length; i += gridCols) {
      const row: Array<FamilyNote | null> = sorted.slice(i, i + gridCols);
      while (row.length < gridCols) row.push(null);
      rows.push(row);
    }
    return rows;
  }, [sorted, gridCols]);

  const isInitialLoading = syncStatus === 'syncing' && notes.length === 0 && !refreshing;

  const renderNoteCard = (note: FamilyNote) => (
    <PressScale
      key={note.id}
      scaleTo={0.985}
      hoverLift
      outerStyle={gridCols > 1 ? { flex: 1 } : undefined}
      onPress={() => router.push(`/note/${note.id}`)}
      style={[
        styles.noteCard,
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          borderWidth: isDesktop ? 1 : 0,
        },
      ]}
    >
      {note.pinned ? (
        <View style={[styles.pinStrip, { backgroundColor: c.wordmarkAccent }]} />
      ) : null}
      <View style={styles.noteInner}>
        <View style={styles.noteHeader}>
          <Text
            style={[styles.noteTitle, { color: c.ink, fontSize: fs(17), lineHeight: lh(23) }]}
            numberOfLines={2}
          >
            {note.title}
          </Text>
          <PressScale
            scaleTo={0.88}
            haptic
            onPress={() => togglePinNote(note.id)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t.notes.pinToggle}
            style={[
              styles.pinBtn,
              { backgroundColor: note.pinned ? c.readySoft : c.ground },
            ]}
          >
            <Feather
              name="bookmark"
              size={15}
              color={note.pinned ? c.ready : c.inkMuted}
            />
          </PressScale>
        </View>

        <View style={styles.blocksWrap}>
          {note.blocks.slice(0, 5).map((block) => (
            <View key={block.id} style={styles.blockRow}>
              {block.type === 'li' ? (
                <Text
                  style={[
                    styles.bullet,
                    { color: c.wordmarkAccent, fontSize: fs(15) },
                  ]}
                >
                  •
                </Text>
              ) : null}
              <Text
                style={[
                  styles.blockText,
                  {
                    color: c.ink,
                    fontSize: block.type === 'h' ? fs(16) : fs(15),
                    lineHeight: block.type === 'h' ? lh(22) : lh(21),
                    fontFamily:
                      block.type === 'h' || block.bold
                        ? fonts.bold
                        : fonts.regular,
                    fontStyle: block.italic ? 'italic' : 'normal',
                    backgroundColor: block.highlight ? c.highlight : 'transparent',
                    paddingHorizontal: block.highlight ? 6 : 0,
                    borderRadius: block.highlight ? 6 : 0,
                  },
                ]}
              >
                {block.text}
              </Text>
            </View>
          ))}
        </View>

        <Text style={[styles.noteFooter, { color: c.inkMuted, fontSize: fs(12), lineHeight: lh(16) }]}>
          {note.authorName} • {note.updatedAt}
        </Text>
      </View>
    </PressScale>
  );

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
        {isDesktop ? (
          <View style={{ gap: 4 }}>
            <Text style={[styles.desktopPageTitle, { color: c.ink, fontSize: fs(26), lineHeight: lh(32) }]}>
              {lang === 'en' ? 'Family Notes' : 'Catatan Rumah'}
            </Text>
            <Text style={[styles.desktopPageSub, { color: c.inkMuted, fontSize: fs(13), lineHeight: lh(19) }]}>
              {lang === 'en'
                ? 'Grocery lists, reminders, and shared house notes'
                : 'Daftar belanja, pesan rumah, dan catatan penting keluarga'}
            </Text>
          </View>
        ) : null}

        <View style={styles.topRow}>
          <View
            testID="bh-input-shell"
            style={[
              styles.searchBox,
              { backgroundColor: c.surface, borderColor: c.borderControl, borderWidth: 1 },
            ]}
          >
            <Feather name="search" size={17} color={c.inkMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t.notes.searchPlaceholder}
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
              onPress={() => router.push('/note/new')}
              style={[styles.addBtn, { backgroundColor: c.primary }]}
            >
              <Feather name="edit-3" size={16} color={c.primaryText} />
              <Text style={[styles.addBtnText, { color: c.primaryText, fontSize: fs(14) }]}>
                {t.notes.newNoteBtn.replace(/^\+\s*/, '')}
              </Text>
            </PressScale>
          ) : null}
        </View>

        {isInitialLoading ? (
          <View style={styles.listGap}>
            <SkeletonCard surfaceColor={c.surface} shimmerColor={c.surfaceMuted} lines={3} />
            <SkeletonCard surfaceColor={c.surface} shimmerColor={c.surfaceMuted} lines={2} />
          </View>
        ) : sorted.length === 0 ? (
          <FadeSlideIn>
            <View style={[styles.emptyBox, { backgroundColor: c.surface }]}>
              <Feather name="file-text" size={28} color={c.inkMuted} />
              <Text style={[styles.emptyTitle, { color: c.ink, fontSize: fs(17) }]}>
                {t.notes.emptyTitle}
              </Text>
              <Text style={[styles.emptySub, { color: c.inkMuted, fontSize: fs(14) }]}>
                {t.notes.emptySub}
              </Text>
            </View>
          </FadeSlideIn>
        ) : gridCols > 1 ? (
          <View style={styles.desktopGrid}>
            {noteRows.map((row, rIdx) => (
              <View key={`nrow-${rIdx}`} style={styles.desktopGridRow}>
                {row.map((note, cIdx) =>
                  note ? (
                    renderNoteCard(note)
                  ) : (
                    <View key={`nempty-${rIdx}-${cIdx}`} style={{ flex: 1 }} />
                  ),
                )}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.listGap}>
            {sorted.map((note, idx) => (
              <FadeSlideIn key={note.id} delay={Math.min(idx * 35, 140)} distance={8}>
                {renderNoteCard(note)}
              </FadeSlideIn>
            ))}
          </View>
        )}
      </View>
    </ScrollView>

    {!isDesktop && !keyboardVisible ? (
      <View pointerEvents="box-none" style={styles.fabWrap}>
        <PressScale
          scaleTo={0.94}
          haptic
          accessibilityRole="button"
          accessibilityLabel={t.notes.newNoteBtn.replace(/^\+\s*/, '')}
          onPress={() => router.push('/note/new')}
          style={[styles.fabBtn, { backgroundColor: c.primary }]}
        >
          <Feather name="edit-3" size={18} color={c.primaryText} />
          <Text style={[styles.fabText, { color: c.primaryText, fontSize: Math.min(fs(14), 16) }]}>
            {t.notes.newNoteBtn.replace(/^\+\s*/, '')}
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
  desktopGrid: {
    gap: space.md,
  },
  desktopGridRow: {
    flexDirection: 'row',
    gap: space.md,
  },
  listGap: {
    gap: space.sm,
  },
  noteCard: {
    flex: 1,
    borderRadius: radius.xl,
    overflow: 'hidden',
    flexDirection: 'row',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  pinStrip: {
    width: 4,
  },
  noteInner: {
    flex: 1,
    padding: 16,
    gap: 9,
  },
  noteHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  noteTitle: {
    flex: 1,
    fontFamily: fonts.extrabold,
    lineHeight: 23,
  },
  pinBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blocksWrap: {
    gap: 5,
    flex: 1,
  },
  blockRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bullet: {
    fontFamily: fonts.extrabold,
    lineHeight: 21,
  },
  blockText: {
    flex: 1,
    lineHeight: 21,
  },
  noteFooter: {
    fontFamily: fonts.semibold,
    marginTop: 2,
  },
  emptyBox: {
    borderRadius: 22,
    padding: 32,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontFamily: fonts.extrabold,
  },
  emptySub: {
    fontFamily: fonts.semibold,
    textAlign: 'center',
  },
});
