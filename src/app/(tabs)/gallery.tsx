import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useMemo, useState } from 'react';
import {
  Modal,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AnimatedNumberPop,
  DialogCardMotion,
  FadeInImage,
  FadeSlideIn,
  PressScale,
  SkeletonCard,
} from '@/components/Motion';
import {
  SmartKeyboardAvoidingView,
  useKeyboardVisible,
} from '@/components/SmartKeyboardAvoidingView';
import { fmt, useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import { radius, space } from '@/theme/tokens';
import type { GalleryPhoto } from '@/types/models';

export default function GalleryTab() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;
  const keyboardVisible = useKeyboardVisible();
  const insets = useSafeAreaInsets();
  const { theme, fs, lh } = useTheme();
  const { t, lang } = useT();
  const c = theme.colors;

  const gallery = useHouseStore((s) => s.gallery);
  const syncStatus = useHouseStore((s) => s.syncStatus);
  const syncRemoteData = useHouseStore((s) => s.syncRemoteData);
  const activeMemberId = useHouseStore((s) => s.activeMemberId);
  const addGalleryPhoto = useHouseStore((s) => s.addGalleryPhoto);
  const deleteGalleryPhoto = useHouseStore((s) => s.deleteGalleryPhoto);
  const toggleLikePhoto = useHouseStore((s) => s.toggleLikePhoto);
  const addPhotoComment = useHouseStore((s) => s.addPhotoComment);
  const showToast = useHouseStore((s) => s.showToast);

  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    await syncRemoteData();
    setRefreshing(false);
  };
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [commentText, setCommentText] = useState('');

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newUri, setNewUri] = useState('');
  const [newCaption, setNewCaption] = useState('');

  const items = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return gallery;
    return gallery.filter((g) => g.caption.toLowerCase().includes(q));
  }, [gallery, searchQuery]);

  const lightboxPhoto = useMemo(
    () => gallery.find((g) => g.id === lightboxId) ?? null,
    [gallery, lightboxId],
  );

  // Build Asymmetric Bento rows: [tall + 2 stacked] or [wide] or [2 side-by-side]
  const bentoRows = useMemo(() => {
    const rows: Array<
      | { kind: 'trio'; lead: GalleryPhoto; right: GalleryPhoto[] }
      | { kind: 'wide'; item: GalleryPhoto }
      | { kind: 'pair'; items: GalleryPhoto[] }
    > = [];

    let i = 0;
    while (i < items.length) {
      if (i % 4 === 0 && i + 2 < items.length) {
        rows.push({ kind: 'trio', lead: items[i], right: [items[i + 1], items[i + 2]] });
        i += 3;
      } else if (items[i].span === 'wide' || i === items.length - 1) {
        rows.push({ kind: 'wide', item: items[i] });
        i += 1;
      } else {
        rows.push({ kind: 'pair', items: items.slice(i, i + 2) });
        i += 2;
      }
    }
    return rows;
  }, [items]);

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: true,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setNewUri(res.assets[0].uri);
    }
  };

  const submitPhoto = async () => {
    if (!newUri || uploading) return;
    setUploading(true);
    const created = await addGalleryPhoto({
      imageUrl: newUri,
      caption: newCaption.trim(),
      kind: 'moment',
    });
    setUploading(false);
    if (!created) return;
    setUploadOpen(false);
    setNewUri('');
    setNewCaption('');
    showToast(t.gallery.uploadedToast);
  };

  const handleConfirmDeletePhoto = async () => {
    if (!lightboxPhoto) return;
    const targetId = lightboxPhoto.id;
    setConfirmDeleteOpen(false);
    const ok = await deleteGalleryPhoto(targetId);
    if (ok) {
      setLightboxId(null);
      showToast(t.gallery.deletedToast);
    }
  };

  const renderTile = (photo: GalleryPhoto, height: number) => {
    const liked = photo.likedBy.includes(activeMemberId);
    return (
      <PressScale
        key={photo.id}
        scaleTo={0.975}
        onPress={() => setLightboxId(photo.id)}
        style={[
          styles.tile,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
          },
        ]}
      >
        <View
          style={[
            styles.tileImgWrap,
            { height, borderRadius: 20, backgroundColor: c.surfaceMuted },
          ]}
        >
          <FadeInImage source={{ uri: photo.imageUrl }} style={styles.tileImg} />
          <View style={styles.likePill}>
            <Feather name="heart" size={12} color={liked ? '#F87171' : '#FFFFFF'} />
            <Text style={styles.likePillText}>{photo.likedBy.length}</Text>
          </View>
          {photo.caption ? (
            <View style={styles.photoScrim}>
              <Text style={[styles.scrimCaption, { fontSize: fs(13) }]} numberOfLines={1}>
                {photo.caption}
              </Text>
            </View>
          ) : null}
        </View>
      </PressScale>
    );
  };

  const isInitialLoading = syncStatus === 'syncing' && gallery.length === 0 && !refreshing;

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: c.ground }}
        contentContainerStyle={[
          styles.scrollContent,
          isDesktop ? styles.scrollContentDesktop : undefined,
        ]}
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
                {lang === 'en' ? 'Family Gallery' : 'Galeri Keluarga'}
              </Text>
              <Text style={[styles.desktopPageSub, { color: c.inkMuted, fontSize: fs(13.5) }]}>
                {lang === 'en'
                  ? 'Shared dishes and everyday family moments'
                  : 'Kumpulan foto masakan dan momen bareng keluarga'}
              </Text>
            </View>
          ) : null}

          {/* Clean Search Bar (Full-width on Mobile; Desktop pairs with Upload CTA) */}
          <View style={styles.topRow}>
            <View
              testID="bh-input-shell"
              style={[
                styles.searchBox,
                { backgroundColor: c.surface, borderColor: c.borderControl, borderWidth: 1 },
              ]}
            >
              <Feather name="search" size={16} color={c.inkMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={t.gallery.searchPlaceholder}
                placeholderTextColor={c.inkMuted}
                style={[
                  styles.searchInput,
                  {
                    color: c.ink,
                    fontSize: Platform.OS === 'web' ? Math.max(fs(15), 16) : fs(15),
                  },
                ]}
              />
              {searchQuery ? (
                <Pressable
                  onPress={() => setSearchQuery('')}
                  hitSlop={10}
                  accessibilityLabel="Clear search"
                >
                  <Feather name="x" size={16} color={c.inkMuted} />
                </Pressable>
              ) : null}
            </View>

            {isDesktop ? (
              <PressScale
                scaleTo={0.96}
                hoverLift
                haptic
                onPress={() => setUploadOpen(true)}
                style={[styles.uploadBtn, { backgroundColor: c.primary }]}
              >
                <Feather name="camera" size={16} color={c.primaryText} />
                <Text style={[styles.uploadBtnText, { color: c.primaryText, fontSize: fs(14) }]}>
                  {t.gallery.uploadBtn.replace(/^\+\s*/, '')}
                </Text>
              </PressScale>
            ) : null}
          </View>

          {/* Asymmetric Bento Grid or Clean Skeleton / Empty State */}
          {isInitialLoading ? (
            <View style={styles.bentoStack}>
              <SkeletonCard surfaceColor={c.surface} shimmerColor={c.surfaceMuted} height={180} lines={2} withMedia />
              <SkeletonCard surfaceColor={c.surface} shimmerColor={c.surfaceMuted} height={140} lines={2} withMedia />
            </View>
          ) : items.length === 0 ? (
            <FadeSlideIn>
              <View style={[styles.emptyBox, { backgroundColor: c.surface }]}>
                <Feather name={searchQuery ? 'search' : 'image'} size={28} color={c.inkMuted} />
                <Text style={[styles.emptyTitle, { color: c.ink, fontSize: fs(17) }]}>
                  {searchQuery
                    ? lang === 'en'
                      ? 'No matching photos found'
                      : 'Foto dengan deskripsi itu belum ketemu'
                    : lang === 'en'
                      ? 'Gallery is still empty'
                      : 'Galeri keluarga masih kosong'}
                </Text>
                <Text style={[styles.emptySub, { color: c.inkMuted, fontSize: fs(14) }]}>
                  {searchQuery
                    ? lang === 'en'
                      ? 'Try another keyword from the photo description.'
                      : 'Coba kata lain yang ada di cerita atau deskripsi fotonya.'
                    : lang === 'en'
                      ? 'Upload a photo to start filling your family Bento gallery.'
                      : 'Upload foto buat mulai ngisi galeri bersama keluarga.'}
                </Text>
              </View>
            </FadeSlideIn>
          ) : (
            <View style={styles.bentoStack}>
              {bentoRows.map((row, idx) => {
                const rowDelay = Math.min(idx * 45, 140);
                if (row.kind === 'trio') {
                  return (
                    <FadeSlideIn key={`trio-${idx}`} delay={rowDelay} distance={8} style={styles.trioRow}>
                      <View style={{ flex: 1.15 }}>{renderTile(row.lead, isDesktop ? 320 : 248)}</View>
                      <View style={styles.trioRight}>
                        {row.right.map((p) => renderTile(p, isDesktop ? 155 : 102))}
                      </View>
                    </FadeSlideIn>
                  );
                }
                if (row.kind === 'wide') {
                  return (
                    <FadeSlideIn key={`wide-${idx}`} delay={rowDelay} distance={8}>
                      {renderTile(row.item, isDesktop ? 260 : 184)}
                    </FadeSlideIn>
                  );
                }
                return (
                  <FadeSlideIn key={`pair-${idx}`} delay={rowDelay} distance={8} style={styles.pairRow}>
                    {row.items.map((p) => (
                      <View key={p.id} style={{ flex: 1 }}>
                        {renderTile(p, isDesktop ? 228 : 156)}
                      </View>
                    ))}
                  </FadeSlideIn>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Mobile Thumb-Zone Primary Upload FAB */}
      {!isDesktop && !keyboardVisible ? (
        <View pointerEvents="box-none" style={styles.fabWrap}>
          <PressScale
            scaleTo={0.94}
            haptic
            accessibilityRole="button"
            accessibilityLabel={t.gallery.uploadBtn.replace(/^\+\s*/, '')}
            onPress={() => setUploadOpen(true)}
            style={[styles.fabBtn, { backgroundColor: c.primary }]}
          >
            <Feather name="camera" size={18} color={c.primaryText} />
            <Text style={[styles.fabText, { color: c.primaryText, fontSize: Math.min(fs(14), 16) }]}>
              {t.gallery.uploadBtn.replace(/^\+\s*/, '')}
            </Text>
          </PressScale>
        </View>
      ) : null}

      {/* Upload Photo Modal */}
      <Modal visible={uploadOpen} animationType="fade" transparent onRequestClose={() => setUploadOpen(false)}>
        <SmartKeyboardAvoidingView style={{ flex: 1 }}>
          <View style={styles.modalOverlay}>
          <DialogCardMotion style={[styles.modalCard, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: c.ink, fontSize: fs(18) }]}>
                {t.gallery.uploadTitle}
              </Text>
              <PressScale scaleTo={0.9} onPress={() => setUploadOpen(false)} hitSlop={10}>
                <Feather name="x" size={22} color={c.ink} />
              </PressScale>
            </View>

            {newUri ? <FadeInImage source={{ uri: newUri }} style={styles.uploadPreview} /> : null}

            <PressScale
              scaleTo={0.97}
              onPress={() => void pickPhoto()}
              style={[styles.pickBtn, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}
            >
              <Feather name="image" size={18} color={c.wordmarkAccent} />
              <Text style={[styles.pickBtnText, { color: c.wordmarkAccent, fontSize: fs(15) }]}>
                {t.gallery.pickPhotoBtn}
              </Text>
            </PressScale>

            <TextInput
              testID="bh-input-field"
              value={newCaption}
              onChangeText={setNewCaption}
              placeholder={t.gallery.captionPlaceholder}
              placeholderTextColor={c.inkMuted}
              style={[
                styles.captionInput,
                { backgroundColor: c.ground, borderColor: c.border, color: c.ink, fontSize: fs(15) },
              ]}
            />

            <PressScale
              disabled={!newUri || uploading}
              scaleTo={0.97}
              onPress={() => void submitPhoto()}
              style={[styles.submitBtn, { backgroundColor: c.primary, opacity: newUri && !uploading ? 1 : 0.45 }]}
            >
              <Text style={[styles.submitBtnText, { color: c.primaryText, fontSize: fs(15) }]}>
                {uploading ? t.settings.savingPhotoBtn : t.gallery.submitPhotoBtn}
              </Text>
            </PressScale>
          </DialogCardMotion>
          </View>
        </SmartKeyboardAvoidingView>
      </Modal>

      {/* Lightbox Modal */}
      <Modal
        visible={Boolean(lightboxPhoto)}
        animationType="fade"
        presentationStyle="fullScreen"
        onRequestClose={() => setLightboxId(null)}
      >
        {lightboxPhoto ? (
          <SmartKeyboardAvoidingView
            style={[
              styles.lightbox,
              {
                backgroundColor: c.ground,
                paddingTop: Math.max(insets.top, 14),
                paddingBottom: Math.max(insets.bottom, 14),
              },
            ]}
          >
            <View style={styles.lightboxBar}>
              <Text style={[styles.lightboxAuthor, { color: c.ink, fontSize: fs(16) }]} numberOfLines={1}>
                {lightboxPhoto.authorName} • {lightboxPhoto.createdAt}
              </Text>
              <View style={styles.lightboxBarActions}>
                <PressScale
                  scaleTo={0.9}
                  accessibilityLabel={t.gallery.deleteBtn}
                  onPress={() => setConfirmDeleteOpen(true)}
                  style={[styles.closeBtn, { backgroundColor: c.dangerSoft, borderColor: c.dangerSoft }]}
                >
                  <Feather name="trash-2" size={18} color={c.danger} />
                </PressScale>
                <PressScale
                  scaleTo={0.91}
                  accessibilityLabel={t.gallery.closeLightbox}
                  onPress={() => setLightboxId(null)}
                  style={[styles.closeBtn, { backgroundColor: c.surface, borderColor: c.border }]}
                >
                  <Feather name="x" size={20} color={c.ink} />
                </PressScale>
              </View>
            </View>

            <ScrollView contentContainerStyle={styles.lightboxBody} keyboardShouldPersistTaps="handled">
              <DialogCardMotion>
                <FadeInImage
                  source={{ uri: lightboxPhoto.imageUrl }}
                  style={[styles.lightboxImg, { backgroundColor: c.surfaceMuted }]}
                />
              </DialogCardMotion>
              <Text style={[styles.lightboxCaption, { color: c.ink, fontSize: fs(17) }]}>
                {lightboxPhoto.caption}
              </Text>

              <View style={styles.lightboxStats}>
                <PressScale
                  scaleTo={0.93}
                  onPress={() => toggleLikePhoto(lightboxPhoto.id)}
                  style={[
                    styles.likeBtn,
                    {
                      backgroundColor: lightboxPhoto.likedBy.includes(activeMemberId)
                        ? c.dangerSoft
                        : c.surface,
                      borderColor: c.border,
                    },
                  ]}
                >
                  <Feather
                    name="heart"
                    size={17}
                    color={lightboxPhoto.likedBy.includes(activeMemberId) ? c.danger : c.inkMuted}
                  />
                  <AnimatedNumberPop
                    value={fmt(t.gallery.likesCount, { n: lightboxPhoto.likedBy.length })}
                    style={[styles.likeBtnText, { color: c.ink, fontSize: fs(14) }]}
                  />
                </PressScale>
                <Text style={[styles.commentCount, { color: c.inkMuted, fontSize: fs(14) }]}>
                  {fmt(t.gallery.commentsCount, { n: lightboxPhoto.comments.length })}
                </Text>
              </View>

              <View style={styles.commentsList}>
                {lightboxPhoto.comments.map((cm) => (
                  <FadeSlideIn key={cm.id} distance={6} duration={180}>
                    <View style={[styles.commentCard, { backgroundColor: c.surface, borderColor: c.border }]}>
                      <Text style={[styles.commentAuthor, { color: c.wordmarkAccent, fontSize: fs(13) }]}>
                        {cm.authorName} • {cm.createdAt}
                      </Text>
                      <Text style={[styles.commentBody, { color: c.ink, fontSize: fs(14) }]}>
                        {cm.body}
                      </Text>
                    </View>
                  </FadeSlideIn>
                ))}
              </View>

              <View style={styles.commentComposer}>
                <TextInput
                  testID="bh-input-field"
                  value={commentText}
                  onChangeText={setCommentText}
                  placeholder={t.gallery.commentPlaceholder}
                  placeholderTextColor={c.inkMuted}
                  style={[
                    styles.commentInput,
                    { backgroundColor: c.surface, borderColor: c.border, color: c.ink, fontSize: fs(14) },
                  ]}
                />
                <PressScale
                  scaleTo={0.95}
                  onPress={() => {
                    if (!commentText.trim()) return;
                    addPhotoComment(lightboxPhoto.id, commentText);
                    setCommentText('');
                  }}
                  style={[styles.commentSendBtn, { backgroundColor: c.headerBg }]}
                >
                  <Text style={[styles.commentSendText, { color: c.headerText, fontSize: fs(14) }]}>
                    {t.gallery.commentSend}
                  </Text>
                </PressScale>
              </View>
            </ScrollView>
          </SmartKeyboardAvoidingView>
        ) : null}

        {/* Safe Delete Photo Confirmation Overlay inside Lightbox */}
        {confirmDeleteOpen ? (
          <View style={styles.confirmOverlay}>
            <DialogCardMotion style={[styles.confirmCard, { backgroundColor: c.surface }]}>
              <View style={[styles.confirmIcon, { backgroundColor: c.dangerSoft }]}>
                <Feather name="trash-2" size={22} color={c.danger} />
              </View>
              <Text style={[styles.confirmTitle, { color: c.ink, fontSize: fs(18) }]}>
                {t.gallery.deleteConfirmTitle}
              </Text>
              <Text style={[styles.confirmSub, { color: c.inkMuted, fontSize: fs(14) }]}>
                {t.gallery.deleteConfirmSub}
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
                  onPress={() => void handleConfirmDeletePhoto()}
                  style={[styles.confirmDelBtn, { backgroundColor: c.danger }]}
                >
                  <Text style={[styles.confirmDelText, { fontSize: fs(14) }]}>
                    {t.recipes.deleteConfirmBtn}
                  </Text>
                </PressScale>
              </View>
            </DialogCardMotion>
          </View>
        ) : null}
      </Modal>
    </>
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
    maxWidth: 760,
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
    minHeight: 42,
    fontFamily: fonts.regular,
  },
  uploadBtn: {
    minHeight: 46,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  uploadBtnText: {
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
  bentoStack: {
    gap: 12,
  },
  emptyBox: {
    borderRadius: 22,
    padding: 32,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontFamily: fonts.extrabold,
  },
  emptySub: {
    fontFamily: fonts.semibold,
    textAlign: 'center',
  },
  trioRow: {
    flexDirection: 'row',
    gap: 10,
  },
  trioRight: {
    flex: 1,
    gap: 10,
  },
  pairRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  tileImgWrap: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  tileImg: {
    width: '100%',
    height: '100%',
  },
  likePill: {
    position: 'absolute',
    right: 10,
    top: 10,
    backgroundColor: 'rgba(17, 34, 30, 0.68)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  likePillText: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
    fontSize: 11,
  },
  photoScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(13, 28, 24, 0.56)',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  scrimCaption: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
  },
  postcardFooter: {
    paddingTop: 7,
    paddingBottom: 4,
    paddingHorizontal: 4,
    gap: 2,
  },
  postcardCaption: {
    fontFamily: fonts.extrabold,
  },
  postcardAuthor: {
    fontFamily: fonts.semibold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 34, 30, 0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontFamily: fonts.extrabold,
  },
  uploadPreview: {
    width: '100%',
    height: 160,
    borderRadius: 12,
  },
  pickBtn: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pickBtnText: {
    fontFamily: fonts.extrabold,
  },
  kindRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kindPill: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindPillText: {
    fontFamily: fonts.bold,
  },
  captionInput: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: fonts.semibold,
  },
  submitBtn: {
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    fontFamily: fonts.extrabold,
  },
  lightbox: {
    flex: 1,
    paddingHorizontal: 16,
  },
  lightboxBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  lightboxBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lightboxAuthor: {
    flex: 1,
    fontFamily: fonts.extrabold,
  },
  confirmOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(17, 34, 30, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    zIndex: 40,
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
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    fontFamily: fonts.bold,
  },
  confirmDelBtn: {
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDelText: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxBody: {
    maxWidth: 700,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
    paddingBottom: 32,
  },
  lightboxImg: {
    width: '100%',
    height: 300,
    borderRadius: 16,
  },
  lightboxCaption: {
    fontFamily: fonts.extrabold,
    lineHeight: 24,
  },
  lightboxStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  likeBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  likeBtnText: {
    fontFamily: fonts.extrabold,
  },
  commentCount: {
    fontFamily: fonts.bold,
  },
  commentsList: {
    gap: 8,
  },
  commentCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 3,
  },
  commentAuthor: {
    fontFamily: fonts.extrabold,
  },
  commentBody: {
    fontFamily: fonts.semibold,
  },
  commentComposer: {
    flexDirection: 'row',
    gap: 8,
  },
  commentInput: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: fonts.semibold,
  },
  commentSendBtn: {
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentSendText: {
    fontFamily: fonts.extrabold,
  },
});
