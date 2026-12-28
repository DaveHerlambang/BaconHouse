import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { FadeSlideIn, PressScale } from '@/components/Motion';
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import type { FamilyNote } from '@/types/models';

export default function NotesTab() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;
  const gridCols = width >= 1340 ? 3 : width >= 900 ? 2 : 1;

  const { theme, fs } = useTheme();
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
            style={[styles.noteTitle, { color: c.ink, fontSize: fs(17) }]}
            numberOfLines={2}
          >
            {note.title}
          </Text>
          <PressScale
            scaleTo={0.86}
            onPress={() => togglePinNote(note.id)}
            hitSlop={10}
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
                    fontSize: block.type === 'h' ? fs(16) : fs(14.5),
                    fontFamily:
                      block.type === 'h' || block.bold
                        ? fonts.extrabold
                        : fonts.semibold,
                    fontStyle: block.italic ? 'italic' : 'normal',
                    backgroundColor: block.highlight ? c.highlight : 'transparent',
                    paddingHorizontal: block.highlight ? 5 : 0,
                    borderRadius: block.highlight ? 5 : 0,
                  },
                ]}
              >
                {block.text}
              </Text>
            </View>
          ))}
        </View>

        <Text style={[styles.noteFooter, { color: c.inkMuted, fontSize: fs(12) }]}>
          {note.authorName} • {note.updatedAt}
        </Text>
      </View>
    </PressScale>
  );

  return (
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
          <View style={{ gap: 2 }}>
            <Text style={[styles.desktopPageTitle, { color: c.ink, fontSize: fs(26) }]}>
              {lang === 'en' ? 'Family Notes' : 'Catatan Rumah'}
            </Text>
            <Text style={[styles.desktopPageSub, { color: c.inkMuted, fontSize: fs(13.5) }]}>
              {lang === 'en'
                ? 'Grocery lists, reminders, and shared house notes'
                : 'Daftar belanja, pesan rumah, dan catatan penting keluarga'}
            </Text>
          </View>
        ) : null}

        <View style={styles.topRow}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: c.surface, borderColor: c.border, borderWidth: isDesktop ? 1 : 0 },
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
                  fontSize: Platform.OS === 'web' ? Math.max(fs(14), 16) : fs(15),
                },
              ]}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Feather name="x" size={17} color={c.inkMuted} />
              </Pressable>
            ) : null}
          </View>

          <PressScale
            scaleTo={0.95}
            onPress={() => router.push('/note/new')}
            style={[styles.addBtn, { backgroundColor: c.primary }]}
          >
            <Feather name="edit-3" size={16} color={c.primaryText} />
            <Text style={[styles.addBtnText, { color: c.primaryText, fontSize: fs(14) }]}>
              {t.notes.newNoteBtn.replace(/^\+\s*/, '')}
            </Text>
          </PressScale>
        </View>

        {isInitialLoading ? (
          <View style={[styles.emptyBox, { backgroundColor: c.surface }]}>
            <ActivityIndicator size="small" color={c.wordmarkAccent} />
            <Text style={[styles.emptySub, { color: c.inkMuted, fontSize: fs(14) }]}>
              {lang === 'en' ? 'Loading family notes...' : 'Memuat catatan rumah...'}
            </Text>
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
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 112,
  },
  scrollContentDesktop: {
    paddingHorizontal: 32,
    paddingTop: 26,
    paddingBottom: 48,
  },
  container: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    gap: 14,
  },
  containerDesktop: {
    maxWidth: 1140,
    gap: 18,
  },
  desktopPageTitle: {
    fontFamily: fonts.extrabold,
    letterSpacing: -0.4,
  },
  desktopPageSub: {
    fontFamily: fonts.semibold,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchBox: {
    flex: 1,
    minHeight: 46,
    borderRadius: 999,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#0E241E',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.semibold,
    paddingVertical: 9,
  },
  addBtn: {
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addBtnText: {
    fontFamily: fonts.extrabold,
  },
  desktopGrid: {
    gap: 14,
  },
  desktopGridRow: {
    flexDirection: 'row',
    gap: 14,
  },
  listGap: {
    gap: 12,
  },
  noteCard: {
    flex: 1,
    borderRadius: 22,
    overflow: 'hidden',
    flexDirection: 'row',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 14,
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
