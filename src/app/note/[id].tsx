import { Feather } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  DialogCardMotion,
  FadeSlideIn,
  PressScale,
} from '@/components/Motion';
import { SmartKeyboardAvoidingView } from '@/components/SmartKeyboardAvoidingView';
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import type { RichBlock, RichBlockType } from '@/types/models';

function makeBlock(text = '', type: RichBlockType = 'p'): RichBlock {
  return {
    id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    text,
  };
}

export default function NoteEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const insets = useSafeAreaInsets();
  const { theme, fs } = useTheme();
  const { t, lang } = useT();
  const c = theme.colors;

  const existing = useHouseStore((s) => (!isNew ? s.notes.find((n) => n.id === id) : undefined));
  const saveNote = useHouseStore((s) => s.saveNote);
  const deleteNote = useHouseStore((s) => s.deleteNote);
  const showToast = useHouseStore((s) => s.showToast);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [blocks, setBlocks] = useState<RichBlock[]>(
    existing?.blocks.length ? existing.blocks : [makeBlock('')],
  );
  const [activeBlockId, setActiveBlockId] = useState<string>(blocks[0].id);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const hydratedIdRef = useRef<string | null>(existing?.id ?? null);

  useEffect(() => {
    if (!existing || hydratedIdRef.current === existing.id) return;
    hydratedIdRef.current = existing.id;
    const nextBlocks = existing.blocks.length ? existing.blocks : [makeBlock('')];
    setTitle(existing.title);
    setPinned(existing.pinned);
    setBlocks(nextBlocks);
    setActiveBlockId(nextBlocks[0].id);
  }, [existing]);

  const inputRefs = useRef<Record<string, React.ComponentRef<typeof TextInput> | null>>({});

  const activeBlock = blocks.find((b) => b.id === activeBlockId) ?? blocks[0];

  // Auto-fit HTML textarea height to exact text lines on Web (eliminates default 2-row gap!)
  const syncWebTextareaHeight = useCallback((blockId: string) => {
    if (Platform.OS !== 'web') return;
    const node = inputRefs.current[blockId] as unknown as HTMLTextAreaElement | null;
    if (node && typeof node.style !== 'undefined') {
      node.rows = 1;
      node.style.height = 'auto';
      node.style.height = `${Math.max(24, node.scrollHeight)}px`;
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const raf = requestAnimationFrame(() => {
      blocks.forEach((b) => syncWebTextareaHeight(b.id));
    });
    return () => cancelAnimationFrame(raf);
  }, [blocks, fs, syncWebTextareaHeight]);

  const focusBlock = (blockId: string) => {
    setActiveBlockId(blockId);
    setTimeout(() => {
      inputRefs.current[blockId]?.focus();
    }, 20);
  };

  const updateBlock = (blockId: string, patch: Partial<RichBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === blockId ? { ...b, ...patch } : b)));
  };

  const insertBlockAfter = (blockId: string, initialText = '', inheritType?: RichBlockType) => {
    const source = blocks.find((b) => b.id === blockId);
    const nextType: RichBlockType =
      inheritType ?? (source?.type === 'li' ? 'li' : 'p');
    const fresh = makeBlock(initialText, nextType);
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === blockId);
      if (idx === -1) return [...prev, fresh];
      const copy = [...prev];
      copy.splice(idx + 1, 0, fresh);
      return copy;
    });
    focusBlock(fresh.id);
  };

  const handleBlockChange = (block: RichBlock, nextVal: string) => {
    if (nextVal.includes('\n')) {
      const [before, ...rest] = nextVal.split('\n');
      const after = rest.join(' ');
      if (block.type === 'li' && before.trim() === '' && after === '') {
        updateBlock(block.id, { type: 'p', text: '' });
        return;
      }
      updateBlock(block.id, { text: before });
      insertBlockAfter(block.id, after);
      return;
    }
    updateBlock(block.id, { text: nextVal });
    requestAnimationFrame(() => syncWebTextareaHeight(block.id));
  };

  const removeBlock = (blockId: string) => {
    setBlocks((prev) => {
      if (prev.length <= 1) return [makeBlock('')];
      const idx = prev.findIndex((b) => b.id === blockId);
      const next = prev.filter((b) => b.id !== blockId);
      const target = next[Math.max(0, idx - 1)] ?? next[0];
      focusBlock(target.id);
      return next;
    });
  };

  const goBackToNotes = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/notes');
    }
  };

  const handleSave = async () => {
    if (saving || (!isNew && !existing)) return;
    setSaving(true);
    const saved = await saveNote({
      id: existing?.id,
      title,
      blocks,
      pinned,
    });
    setSaving(false);
    if (!saved) return;
    showToast(existing ? t.notes.updatedToast : t.notes.savedToast);
    goBackToNotes();
  };

  const handleConfirmDelete = async () => {
    setConfirmDeleteOpen(false);
    if (existing) {
      const ok = await deleteNote(existing.id);
      if (!ok) return;
    }
    goBackToNotes();
  };

  return (
    <SmartKeyboardAvoidingView style={{ flex: 1, backgroundColor: c.ground }}>
      <Stack.Screen
        options={{
          title: isNew ? t.notes.editorNewTitle : t.notes.editorEditTitle,
          headerRight: () => (
            <View style={styles.headerActions}>
              <PressScale
                scaleTo={0.9}
                accessibilityLabel={t.notes.pinToggle}
                onPress={() => setPinned((p) => !p)}
                style={[
                  styles.headerCircleBtn,
                  { backgroundColor: pinned ? c.readySoft : c.surface },
                ]}
              >
                <Feather
                  name="bookmark"
                  size={16}
                  color={pinned ? c.ready : c.inkMuted}
                />
              </PressScale>

              {existing ? (
                <PressScale
                  scaleTo={0.9}
                  accessibilityLabel={t.notes.deleteBtn}
                  onPress={() => setConfirmDeleteOpen(true)}
                  style={[styles.headerCircleBtn, { backgroundColor: c.surface }]}
                >
                  <Feather name="trash-2" size={16} color={c.danger} />
                </PressScale>
              ) : null}

              <PressScale
                scaleTo={0.95}
                disabled={saving}
                onPress={() => void handleSave()}
                style={[
                  styles.headerSaveBtn,
                  { backgroundColor: c.headerBg, opacity: saving ? 0.7 : 1 },
                ]}
              >
                <Feather name="check" size={15} color={c.headerText} />
                <Text style={[styles.headerSaveText, { color: c.headerText }]}>
                  {t.notes.saveBtn}
                </Text>
              </PressScale>
            </View>
          ),
        }}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.editorScroll}
        keyboardShouldPersistTaps="handled"
      >
        <FadeSlideIn distance={8} style={[styles.paperSheet, { backgroundColor: c.surface }]}>
          {/* Editorial Title Input (Clean top — no floating buttons cluttering paper!) */}
          <TextInput
            value={title}
            onChangeText={setTitle}
            returnKeyType="next"
            onSubmitEditing={() => focusBlock(blocks[0].id)}
            placeholder={t.notes.titlePlaceholder}
            placeholderTextColor={c.inkMuted}
            style={[
              styles.titleInput,
              {
                color: c.ink,
                fontSize: fs(23),
              },
            ]}
          />

          {existing ? (
            <Text style={[styles.metaLine, { color: c.inkMuted, fontSize: fs(12) }]}>
              {existing.authorName} • {existing.updatedAt}
              {pinned ? ` • ${t.notes.pinToggle}` : ''}
            </Text>
          ) : null}

          <View style={[styles.titleDivider, { backgroundColor: c.surfaceMuted }]} />

          {/* Tight, Natural Multi-Block Canvas (NO parent Pressable stealing clicks!) */}
          <View style={styles.canvas}>
            {blocks.map((block, index) => {
              const isFocused = block.id === activeBlock?.id;
              const isHeading = block.type === 'h';
              const lineFontSize = isHeading ? fs(18) : fs(15);
              const lineHeight = isHeading ? fs(24) : fs(22);

              return (
                <View
                  key={block.id}
                  style={[
                    styles.blockRow,
                    isHeading && index > 0 ? { marginTop: 8 } : undefined,
                    isFocused
                      ? { borderLeftWidth: 2.5, borderLeftColor: c.wordmarkAccent, paddingLeft: 9 }
                      : { paddingLeft: 11.5 },
                  ]}
                >
                  {block.type === 'li' ? (
                    <Text
                      style={[
                        styles.bulletGlyph,
                        { color: c.wordmarkAccent, fontSize: fs(17), lineHeight },
                      ]}
                    >
                      •
                    </Text>
                  ) : null}
                  <TextInput
                    ref={(el) => {
                      inputRefs.current[block.id] = el;
                    }}
                    value={block.text}
                    onFocus={() => setActiveBlockId(block.id)}
                    onChangeText={(txt) => handleBlockChange(block, txt)}
                    multiline
                    numberOfLines={1}
                    placeholder={index === 0 ? t.notes.blockPlaceholder : ''}
                    placeholderTextColor={c.inkMuted}
                    style={[
                      styles.blockInput,
                      {
                        color: c.ink,
                        fontSize: lineFontSize,
                        lineHeight,
                        fontFamily:
                          isHeading || block.bold ? fonts.extrabold : fonts.semibold,
                        fontStyle: block.italic ? 'italic' : 'normal',
                        backgroundColor: block.highlight ? c.highlight : 'transparent',
                        paddingHorizontal: block.highlight ? 6 : 2,
                      },
                      Platform.OS === 'web'
                        ? ({ overflow: 'hidden', resize: 'none' } as object)
                        : undefined,
                    ]}
                  />
                  {blocks.length > 1 && isFocused && block.text.length === 0 ? (
                    <Pressable onPress={() => removeBlock(block.id)} hitSlop={8} style={styles.removeBtn}>
                      <Feather name="x" size={14} color={c.inkMuted} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>

          {/* Tap ONLY the empty blank space BELOW the text to focus the last line */}
          <Pressable
            onPress={() => focusBlock(blocks[blocks.length - 1].id)}
            style={styles.trailingTapArea}
          />
        </FadeSlideIn>
      </ScrollView>

      {/* Modern Centered Floating Pill Rich-Text Dock */}
      <View
        style={[
          styles.dockOuter,
          {
            backgroundColor: c.ground,
            paddingBottom: Math.max(insets.bottom, 10),
          },
        ]}
      >
        <View style={[styles.toolbarPill, { backgroundColor: c.surface, borderColor: c.border }]}>
          <PressScale
            scaleTo={0.9}
            outerStyle={{ flex: 1 }}
            accessibilityLabel={t.notes.toolbarHeading}
            onPress={() =>
              updateBlock(activeBlock.id, { type: activeBlock.type === 'h' ? 'p' : 'h' })
            }
            style={[
              styles.toolItem,
              activeBlock.type === 'h' ? { backgroundColor: c.headerBg } : undefined,
            ]}
          >
            <Text
              style={[
                styles.toolGlyph,
                { color: activeBlock.type === 'h' ? c.headerText : c.ink },
              ]}
            >
              H
            </Text>
          </PressScale>

          <PressScale
            scaleTo={0.9}
            outerStyle={{ flex: 1 }}
            accessibilityLabel={t.notes.toolbarBullet}
            onPress={() =>
              updateBlock(activeBlock.id, { type: activeBlock.type === 'li' ? 'p' : 'li' })
            }
            style={[
              styles.toolItem,
              activeBlock.type === 'li' ? { backgroundColor: c.headerBg } : undefined,
            ]}
          >
            <Feather
              name="list"
              size={18}
              color={activeBlock.type === 'li' ? c.headerText : c.ink}
            />
          </PressScale>

          <View style={[styles.vSep, { backgroundColor: c.surfaceMuted }]} />

          <PressScale
            scaleTo={0.9}
            outerStyle={{ flex: 1 }}
            accessibilityLabel={t.notes.toolbarBold}
            onPress={() => updateBlock(activeBlock.id, { bold: !activeBlock.bold })}
            style={[
              styles.toolItem,
              activeBlock.bold ? { backgroundColor: c.headerBg } : undefined,
            ]}
          >
            <Text
              style={[
                styles.toolGlyph,
                { color: activeBlock.bold ? c.headerText : c.ink },
              ]}
            >
              B
            </Text>
          </PressScale>

          <PressScale
            scaleTo={0.9}
            outerStyle={{ flex: 1 }}
            accessibilityLabel={t.notes.toolbarItalic}
            onPress={() => updateBlock(activeBlock.id, { italic: !activeBlock.italic })}
            style={[
              styles.toolItem,
              activeBlock.italic ? { backgroundColor: c.headerBg } : undefined,
            ]}
          >
            <Text
              style={[
                styles.toolGlyphItalic,
                { color: activeBlock.italic ? c.headerText : c.ink },
              ]}
            >
              I
            </Text>
          </PressScale>

          <PressScale
            scaleTo={0.9}
            outerStyle={{ flex: 1 }}
            accessibilityLabel={t.notes.toolbarHighlight}
            onPress={() => updateBlock(activeBlock.id, { highlight: !activeBlock.highlight })}
            style={[
              styles.toolItem,
              activeBlock.highlight ? { backgroundColor: c.highlight } : undefined,
            ]}
          >
            <View
              style={[
                styles.highlightDot,
                {
                  backgroundColor: '#FACC15',
                  borderColor: activeBlock.highlight ? c.ink : c.border,
                },
              ]}
            />
          </PressScale>

          <View style={[styles.vSep, { backgroundColor: c.surfaceMuted }]} />

          <PressScale
            scaleTo={0.9}
            outerStyle={{ flex: 1 }}
            accessibilityLabel={t.notes.toolbarAddLine}
            onPress={() => insertBlockAfter(activeBlock.id)}
            style={[styles.toolItem, { backgroundColor: c.surfaceMuted }]}
          >
            <Feather name="corner-down-left" size={17} color={c.wordmarkAccent} />
          </PressScale>
        </View>
      </View>

      {/* Safe Delete Note Confirmation Modal */}
      <Modal
        visible={confirmDeleteOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmDeleteOpen(false)}
      >
        <View style={styles.confirmOverlay}>
          <DialogCardMotion style={[styles.confirmCard, { backgroundColor: c.surface }]}>
            <View style={[styles.confirmIcon, { backgroundColor: c.dangerSoft }]}>
              <Feather name="trash-2" size={22} color={c.danger} />
            </View>
            <Text style={[styles.confirmTitle, { color: c.ink, fontSize: fs(18) }]}>
              {lang === 'en' ? 'Delete this note?' : 'Hapus catatan ini?'}
            </Text>
            <Text style={[styles.confirmSub, { color: c.inkMuted, fontSize: fs(14) }]}>
              {lang === 'en'
                ? 'This note will be removed from Family Notes.'
                : 'Catatan ini bakal dihapus dari Catatan Rumah.'}
            </Text>
            <View style={styles.confirmBtns}>
              <PressScale
                scaleTo={0.96}
                outerStyle={{ flex: 1 }}
                onPress={() => setConfirmDeleteOpen(false)}
                style={[styles.confirmCancelBtn, { backgroundColor: c.ground }]}
              >
                <Text style={[styles.confirmCancelText, { color: c.ink, fontSize: fs(14) }]}>
                  {t.settings.cancelBtn}
                </Text>
              </PressScale>
              <PressScale
                scaleTo={0.96}
                outerStyle={{ flex: 1 }}
                onPress={() => void handleConfirmDelete()}
                style={[styles.confirmDelBtn, { backgroundColor: c.danger }]}
              >
                <Text style={[styles.confirmDelText, { fontSize: fs(14) }]}>
                  {t.notes.deleteBtn}
                </Text>
              </PressScale>
            </View>
          </DialogCardMotion>
        </View>
      </Modal>
    </SmartKeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: 8,
  },
  headerCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  headerSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 999,
  },
  headerSaveText: {
    fontFamily: fonts.extrabold,
    fontSize: 13,
  },
  editorScroll: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 96,
    flexGrow: 1,
  },
  paperSheet: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    flexGrow: 1,
    minHeight: 460,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
    gap: 8,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  titleInput: {
    fontFamily: fonts.extrabold,
    paddingVertical: 2,
    letterSpacing: -0.3,
  },
  metaLine: {
    fontFamily: fonts.semibold,
    marginTop: -2,
  },
  titleDivider: {
    height: 1,
    marginVertical: 6,
  },
  canvas: {
    gap: 4,
  },
  blockRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 2,
    paddingRight: 4,
    gap: 7,
  },
  bulletGlyph: {
    fontFamily: fonts.extrabold,
  },
  blockInput: {
    flex: 1,
    minHeight: 24,
    paddingVertical: 1,
    borderRadius: 6,
  },
  removeBtn: {
    padding: 4,
  },
  trailingTapArea: {
    flex: 1,
    minHeight: 160,
  },
  dockOuter: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  toolbarPill: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 6,
    borderRadius: 20,
    borderWidth: 1,
    gap: 4,
    shadowColor: '#0E241E',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  toolItem: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolGlyph: {
    fontFamily: fonts.extrabold,
    fontSize: 16,
  },
  toolGlyphItalic: {
    fontFamily: fonts.extrabold,
    fontStyle: 'italic',
    fontSize: 16,
  },
  highlightDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
  },
  vSep: {
    width: 1,
    height: 22,
    marginHorizontal: 2,
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 34, 30, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  confirmIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  confirmTitle: {
    fontFamily: fonts.extrabold,
    textAlign: 'center',
  },
  confirmSub: {
    fontFamily: fonts.semibold,
    textAlign: 'center',
    lineHeight: 20,
  },
  confirmBtns: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 8,
  },
  confirmCancelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    fontFamily: fonts.bold,
  },
  confirmDelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDelText: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
  },
});
