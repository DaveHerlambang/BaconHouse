import { Feather } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AccessoryIconPreview, BaconSprite } from '@/components/BaconSprite';
import {
  AnimatedNumberPop,
  FadeSlideIn,
  PressScale,
  SlidingSegmentedControl,
  useReducedMotion,
} from '@/components/Motion';
import { PixelCoinIcon } from '@/components/PixelCoinIcon';
import {
  BACON_ACCESSORIES,
  getAccessoryById,
  type BaconAccessory,
  type BaconFrameKey,
  type BaconSlot,
  type EquippedBacon,
} from '@/data/baconWardrobe';
import { fmt, useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

type PoseMode = 'idle' | 'walk' | 'sit';

const POSE_FRAMES: Record<PoseMode, readonly BaconFrameKey[]> = {
  idle: ['idle_0', 'idle_1'],
  walk: ['walk_0', 'walk_1', 'walk_2', 'walk_3'],
  sit: ['sit_0', 'sit_1', 'sit_2', 'sit_3'],
};

export default function RewardsScreen() {
  const { theme, fs, lh } = useTheme();
  const { t, lang } = useT();
  const reducedMotion = useReducedMotion();
  const c = theme.colors;

  const members = useHouseStore((s) => s.members);
  const activeMemberId = useHouseStore((s) => s.activeMemberId);
  const authEmail = useHouseStore((s) => s.authEmail);

  const ownedBaconItems = useHouseStore((s) => s.ownedBaconItems);
  const equippedBacon = useHouseStore((s) => s.equippedBacon);
  const buyBaconAccessory = useHouseStore((s) => s.buyBaconAccessory);
  const equipBaconAccessory = useHouseStore((s) => s.equipBaconAccessory);
  const showToast = useHouseStore((s) => s.showToast);

  const member = members.find((m) => m.id === activeMemberId) ??
    members[0] ?? {
      id: '',
      name: authEmail.split('@')[0] || 'Keluarga',
      roleId: '',
      roleEn: '',
      initial: (authEmail[0] || 'B').toUpperCase(),
      color: c.headerBg,
      points: 0,
      online: true,
    };

  const [activeSlot, setActiveSlot] = useState<BaconSlot>('hat');
  const [poseMode, setPoseMode] = useState<PoseMode>('idle');
  const [frameTick, setFrameTick] = useState(0);

  const [previewOutfit, setPreviewOutfit] = useState<EquippedBacon>(equippedBacon);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [earnGuideOpen, setEarnGuideOpen] = useState(false);

  useEffect(() => {
    setPreviewOutfit(equippedBacon);
  }, [equippedBacon]);

  useEffect(() => {
    setFrameTick(0);
    // Honor OS Reduce Motion by pausing continuous pose sprite loops (taste-skill + impeccable)
    if (reducedMotion) return;
    const intervalMs = poseMode === 'walk' ? 210 : poseMode === 'sit' ? 380 : 520;
    const timer = setInterval(() => {
      setFrameTick((prev) => prev + 1);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [poseMode, reducedMotion]);

  const poseFrames = POSE_FRAMES[poseMode];
  const currentFrame = poseFrames[frameTick % poseFrames.length];

  const slotItems = useMemo(
    () => BACON_ACCESSORIES.filter((item) => item.slot === activeSlot),
    [activeSlot],
  );

  // Pair items into guaranteed 2-column rows so PressScale Animated.View never collapses flexWrap!
  const itemRows = useMemo(() => {
    const rows: Array<[BaconAccessory, BaconAccessory | null]> = [];
    for (let i = 0; i < slotItems.length; i += 2) {
      rows.push([slotItems[i], slotItems[i + 1] ?? null]);
    }
    return rows;
  }, [slotItems]);

  const focusedItem: BaconAccessory | undefined = getAccessoryById(focusedItemId);
  const isFocusedOwned = focusedItem ? ownedBaconItems.includes(focusedItem.id) : false;
  const isFocusedEquipped = focusedItem
    ? equippedBacon[focusedItem.slot] === focusedItem.id
    : false;
  const isPreviewDirty =
    previewOutfit.hat !== equippedBacon.hat ||
    previewOutfit.outfit !== equippedBacon.outfit ||
    previewOutfit.shoes !== equippedBacon.shoes;

  const unownedPreviewItems = useMemo(() => {
    const ids = [previewOutfit.hat, previewOutfit.outfit, previewOutfit.shoes].filter(
      (id): id is string => typeof id === 'string' && !ownedBaconItems.includes(id),
    );
    return ids
      .map((id) => getAccessoryById(id))
      .filter((a): a is BaconAccessory => Boolean(a));
  }, [previewOutfit, ownedBaconItems]);

  const stageBubble = useMemo(() => {
    if (focusedItem) return focusedItem.quoteId;
    const worn =
      getAccessoryById(previewOutfit.hat) ??
      getAccessoryById(previewOutfit.outfit) ??
      getAccessoryById(previewOutfit.shoes);
    if (worn) return worn.quoteId;
    return 'Coba klik topi, baju, atau sepatu di bawah jo, kita mau bergaya!';
  }, [focusedItem, previewOutfit]);

  const handleSelectItem = (item: BaconAccessory) => {
    setFocusedItemId(item.id);
    const isAlreadyInPreview = previewOutfit[item.slot] === item.id;
    const owned = ownedBaconItems.includes(item.id);

    if (isAlreadyInPreview && owned) {
      if (equippedBacon[item.slot] === item.id) {
        equipBaconAccessory(item.slot, null);
        setPreviewOutfit((prev) => ({ ...prev, [item.slot]: null }));
      } else {
        equipBaconAccessory(item.slot, item.id);
        setPreviewOutfit((prev) => ({ ...prev, [item.slot]: item.id }));
      }
      return;
    }

    setPreviewOutfit((prev) => ({
      ...prev,
      [item.slot]: isAlreadyInPreview ? equippedBacon[item.slot] : item.id,
    }));
  };

  const handleBuyFocused = (item: BaconAccessory) => {
    const ok = buyBaconAccessory(item.id);
    if (ok) {
      showToast(
        lang === 'en'
          ? `Nice! Bacon is now rocking ${item.nameEn}!`
          : `Mantap! ${item.nameId} langsung dipakai Bacon!`,
      );
    }
  };

  const handleClearSlot = (slot: BaconSlot) => {
    if (equippedBacon[slot] && previewOutfit[slot] === equippedBacon[slot]) {
      equipBaconAccessory(slot, null);
    }
    setPreviewOutfit((prev) => ({ ...prev, [slot]: null }));
    if (focusedItem?.slot === slot) {
      setFocusedItemId(null);
    }
  };

  const handleResetPreview = () => {
    setPreviewOutfit(equippedBacon);
    setFocusedItemId(null);
  };

  const earnChips =
    lang === 'en'
      ? [
          'Recipe +30',
          'Photo +20',
          'Note +15',
          'Cook +15',
          'Daily Chat +5',
          'Tips & Comment +5',
        ]
      : [
          'Resep +30',
          'Foto +20',
          'Catatan +15',
          'Masak +15',
          'Chat Harian +5',
          'Tips & Komen +5',
        ];

  const slotOptions = useMemo(
    () => [
      { key: 'hat' as const, label: lang === 'en' ? 'Hats (5)' : 'Topi (5)' },
      { key: 'outfit' as const, label: lang === 'en' ? 'Outfits (5)' : 'Baju (5)' },
      { key: 'shoes' as const, label: lang === 'en' ? 'Shoes (5)' : 'Sepatu (5)' },
    ],
    [lang],
  );

  const poseOptions = useMemo(
    () => [
      { key: 'idle' as const, label: lang === 'en' ? 'Stand' : 'Berdiri' },
      { key: 'walk' as const, label: lang === 'en' ? 'Walk' : 'Jalan' },
      { key: 'sit' as const, label: lang === 'en' ? 'Sit' : 'Duduk' },
    ],
    [lang],
  );

  const renderAccessoryCard = (item: BaconAccessory) => {
    const owned = ownedBaconItems.includes(item.id);
    const equipped = equippedBacon[item.slot] === item.id;
    const inPreview = previewOutfit[item.slot] === item.id;
    const isFocused = focusedItemId === item.id;
    const canAfford = member.points >= item.cost;

    return (
      <PressScale
        key={item.id}
        scaleTo={0.97}
        onPress={() => handleSelectItem(item)}
        outerStyle={styles.cardCol}
        style={[
          styles.itemCard,
          {
            backgroundColor: c.surface,
            borderColor:
              isFocused || inPreview
                ? c.primary
                : equipped
                  ? c.ready
                  : 'transparent',
          },
        ]}
      >
        <View style={styles.cardTopRow}>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: equipped
                  ? c.readySoft
                  : owned
                    ? c.surfaceMuted
                    : canAfford
                      ? c.pointsSoft
                      : c.surfaceMuted,
              },
            ]}
          >
            {equipped ? (
              <Feather name="check" size={11} color={c.ready} />
            ) : !owned ? (
              <PixelCoinIcon size={13} />
            ) : null}
            <Text
              style={[
                styles.statusBadgeText,
                {
                  color: equipped
                    ? c.ready
                    : owned
                      ? c.ink
                      : canAfford
                        ? c.points
                        : c.inkMuted,
                  fontSize: fs(11),
                },
              ]}
            >
              {equipped
                ? lang === 'en'
                  ? 'Worn'
                  : 'Dipakai'
                : owned
                  ? lang === 'en'
                    ? 'Owned'
                    : 'Punya'
                  : `${item.cost}`}
            </Text>
          </View>

          {inPreview && !equipped ? (
            <Text style={[styles.tryingTag, { color: c.primary, fontSize: fs(10) }]}>
              {lang === 'en' ? 'Preview' : 'Coba'}
            </Text>
          ) : null}
        </View>

        <View style={[styles.iconTile, { backgroundColor: c.stageTile }]}>
          <AccessoryIconPreview itemId={item.id} slot={item.slot} size={62} />
        </View>

        <Text style={[styles.itemName, { color: c.ink, fontSize: fs(15), lineHeight: lh(20) }]} numberOfLines={1}>
          {lang === 'en' ? item.nameEn : item.nameId}
        </Text>
        <Text
          style={[styles.itemDesc, { color: c.inkMuted, fontSize: fs(12), lineHeight: lh(17) }]}
          numberOfLines={2}
        >
          {lang === 'en' ? item.descEn : item.descId}
        </Text>
      </PressScale>
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.ground }}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.container}>
        {/* 1. Compact Enamel Coin Bar (keeps Bacon Try-On Stage above the fold!) */}
        <FadeSlideIn distance={8}>
          <View style={[styles.walletCard, { backgroundColor: c.headerBg }]}>
            <View style={styles.walletTop}>
              <View style={styles.walletNumRow}>
                <PixelCoinIcon size={24} />
                <AnimatedNumberPop
                  value={member.points}
                  style={[styles.walletNum, { fontSize: fs(26) }]}
                />
                <Text style={[styles.walletUnit, { color: c.headerSub, fontSize: fs(14) }]}>
                  {t.header.pointsShort}
                </Text>
              </View>

              <View style={styles.walletActionsRight}>
                <Pressable
                  onPress={() => setEarnGuideOpen((v) => !v)}
                  style={styles.earnTogglePill}
                  accessibilityRole="button"
                >
                  <Text style={[styles.earnToggleText, { fontSize: fs(11.5) }]}>
                    {lang === 'en' ? 'How to earn' : 'Cara dapat'}
                  </Text>
                  <Feather
                    name={earnGuideOpen ? 'chevron-up' : 'chevron-down'}
                    size={13}
                    color="#FFFFFF"
                  />
                </Pressable>

                <View style={styles.ownedCounter}>
                  <Feather name="shopping-bag" size={14} color="#FDE68A" />
                  <Text style={[styles.ownedCounterText, { fontSize: fs(12) }]}>
                    {ownedBaconItems.length}/15
                  </Text>
                </View>
              </View>
            </View>

            {earnGuideOpen ? (
              <View style={styles.earnRow}>
                {earnChips.map((chip) => (
                  <View key={chip} style={styles.earnPill}>
                    <Text style={[styles.earnPillText, { fontSize: fs(11) }]}>{chip}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </FadeSlideIn>

        {/* 2. Modern Unified Boutique Stage (Edge-to-Edge Studio Canvas + Seamless Inspect Dock) */}
        <FadeSlideIn delay={40} distance={10}>
          <View style={[styles.stageCard, { backgroundColor: c.surface }]}>
            {/* Upper Studio Canvas (No box-inside-box nesting!) */}
            <View style={[styles.studioCanvas, { backgroundColor: c.stageBg }]}>
              <View style={styles.stageTopBar}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stageTitle, { color: c.ink, fontSize: fs(16) }]}>
                    {lang === 'en' ? `${member.name}'s Bacon` : `Bacon • ${member.name}`}
                  </Text>
                  {!previewOutfit.hat && !previewOutfit.outfit && !previewOutfit.shoes ? (
                    <Text style={[styles.stageSub, { color: c.inkMuted, fontSize: fs(12) }]}>
                      {lang === 'en'
                        ? 'Tap any item below to try it on'
                        : 'Klik item di bawah buat coba langsung di Bacon'}
                    </Text>
                  ) : null}
                </View>

                {isPreviewDirty ? (
                  <PressScale
                    scaleTo={0.94}
                    onPress={handleResetPreview}
                    style={[styles.resetPill, { backgroundColor: c.surface }]}
                  >
                    <Feather name="rotate-ccw" size={12} color={c.ink} />
                    <Text style={[styles.resetPillText, { color: c.ink, fontSize: fs(12) }]}>
                      {lang === 'en' ? 'Reset' : 'Reset'}
                    </Text>
                  </PressScale>
                ) : null}
              </View>

              {/* Active Worn / Previewed Mini-Pills (Only shown when wearing items — zero empty grey bars!) */}
              {previewOutfit.hat || previewOutfit.outfit || previewOutfit.shoes ? (
                <View style={styles.wornPillsWrap}>
                  {(['hat', 'outfit', 'shoes'] as const).map((slot) => {
                    const itemId = previewOutfit[slot];
                    const item = getAccessoryById(itemId);
                    if (!item) return null;
                    const isTrial = !ownedBaconItems.includes(item.id);
                    const isSelected = focusedItemId === item.id;
                    return (
                      <Pressable
                        key={slot}
                        onPress={() => setFocusedItemId(item.id)}
                        style={[
                          styles.wornPill,
                          {
                            backgroundColor: c.surface,
                            borderColor: isSelected
                              ? c.primary
                              : isTrial
                                ? c.points
                                : c.border,
                          },
                        ]}
                      >
                        <AccessoryIconPreview itemId={item.id} size={18} />
                        <Text
                          style={[
                            styles.wornPillText,
                            { color: isTrial ? c.points : c.ink, fontSize: fs(12) },
                          ]}
                          numberOfLines={1}
                        >
                          {lang === 'en' ? item.nameEn : item.nameId}
                        </Text>
                        <Pressable
                          onPress={() => handleClearSlot(slot)}
                          hitSlop={8}
                          accessibilityLabel={`Clear ${slot}`}
                          style={[styles.wornPillClose, { backgroundColor: c.surfaceMuted }]}
                        >
                          <Feather name="x" size={12} color={c.inkMuted} />
                        </Pressable>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {/* Center Mascot Stage + Speech Pill */}
              <View style={styles.mascotCenter}>
                <View style={[styles.speechPill, { backgroundColor: c.surface }]}>
                  <Text style={[styles.speechText, { color: c.ink, fontSize: fs(13) }]}>
                    “{stageBubble}”
                  </Text>
                  <View style={[styles.speechTail, { backgroundColor: c.surface }]} />
                </View>

                <View style={styles.baconStageSlot}>
                  <View style={[styles.rugOuter, { backgroundColor: c.stageRug }]} />
                  <View style={styles.plinthShadow} />
                  <BaconSprite
                    frame={currentFrame}
                    equipped={previewOutfit}
                    size={140}
                  />
                </View>
              </View>

              {/* Compact Gliding Pose Toggle */}
              <View style={styles.poseRow}>
                <SlidingSegmentedControl
                  options={poseOptions}
                  value={poseMode}
                  onChange={setPoseMode}
                  trackColor={c.stageTrack}
                  pillColor={c.surface}
                  activeTextColor={c.ink}
                  inactiveTextColor={c.inkMuted}
                  fontSize={fs(12)}
                  itemPaddingHorizontal={14}
                  itemPaddingVertical={6}
                />
              </View>
            </View>

            {/* Seamless Bottom Inspect & Buy Dock (Part of the same card — zero nested grey box!) */}
            {focusedItem ? (
              <View
                style={[
                  styles.inspectDock,
                  { backgroundColor: c.surface, borderTopColor: c.border },
                ]}
              >
                <View style={[styles.inspectIconBox, { backgroundColor: c.stageTile }]}>
                  <AccessoryIconPreview itemId={focusedItem.id} size={38} />
                </View>

                <View style={styles.actionTextCol}>
                  <Text
                    style={[styles.actionName, { color: c.ink, fontSize: fs(15) }]}
                    numberOfLines={1}
                  >
                    {lang === 'en' ? focusedItem.nameEn : focusedItem.nameId}
                  </Text>
                  <Text
                    style={[styles.actionDesc, { color: c.inkMuted, fontSize: fs(12) }]}
                    numberOfLines={1}
                  >
                    {lang === 'en' ? focusedItem.descEn : focusedItem.descId}
                  </Text>
                </View>

                {isFocusedOwned ? (
                  <PressScale
                    scaleTo={0.95}
                    onPress={() => {
                      if (isFocusedEquipped) {
                        equipBaconAccessory(focusedItem.slot, null);
                      } else {
                        equipBaconAccessory(focusedItem.slot, focusedItem.id);
                      }
                    }}
                    style={[
                      styles.dockPillCta,
                      {
                        backgroundColor: isFocusedEquipped ? c.surfaceMuted : c.headerBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.actionCtaText,
                        {
                          color: isFocusedEquipped ? c.ink : c.headerText,
                          fontSize: fs(13),
                        },
                      ]}
                    >
                      {isFocusedEquipped
                        ? lang === 'en'
                          ? 'Take Off'
                          : 'Lepas'
                        : lang === 'en'
                          ? 'Wear'
                          : 'Pakai'}
                    </Text>
                  </PressScale>
                ) : member.points >= focusedItem.cost ? (
                  <PressScale
                    scaleTo={0.95}
                    onPress={() => handleBuyFocused(focusedItem)}
                    style={[styles.dockPillCta, { backgroundColor: c.primary }]}
                  >
                    <PixelCoinIcon size={15} />
                    <Text
                      style={[
                        styles.actionCtaText,
                        { color: c.primaryText, fontSize: fs(13) },
                      ]}
                    >
                      {lang === 'en'
                        ? `Buy • ${focusedItem.cost}`
                        : `Beli • ${focusedItem.cost}`}
                    </Text>
                  </PressScale>
                ) : (
                  <View style={[styles.shortfallPill, { backgroundColor: c.surfaceMuted }]}>
                    <PixelCoinIcon size={14} />
                    <Text
                      style={[
                        styles.shortfallText,
                        { color: c.inkMuted, fontSize: fs(12) },
                      ]}
                    >
                      {fmt(t.rewards.notEnough, {
                        diff: focusedItem.cost - member.points,
                      })}
                    </Text>
                  </View>
                )}
              </View>
            ) : unownedPreviewItems.length > 0 ? (
              <View
                style={[
                  styles.inspectDock,
                  { backgroundColor: c.surface, borderTopColor: c.border },
                ]}
              >
                <Text style={[styles.actionDesc, { color: c.points, fontSize: fs(12), flex: 1 }]}>
                  {lang === 'en'
                    ? 'Tap an item card below to purchase what Bacon is wearing.'
                    : 'Klik kartu item di bawah buat beli aksesoris yang lagi dicoba.'}
                </Text>
              </View>
            ) : null}
          </View>
        </FadeSlideIn>

        {/* 3. Exclusive Bacon Boutique Catalog (Rock-Solid 2-Column Rows) */}
        <FadeSlideIn delay={80} distance={10} style={styles.sectionBlock}>
          <SlidingSegmentedControl
            options={slotOptions}
            value={activeSlot}
            onChange={setActiveSlot}
            trackColor={c.surfaceMuted}
            pillColor={c.surface}
            activeTextColor={c.ink}
            inactiveTextColor={c.inkMuted}
            fontSize={fs(13)}
            itemPaddingVertical={10}
            borderRadius={16}
          />

          <View style={styles.gridRows}>
            {itemRows.map(([leftItem, rightItem]) => (
              <View key={leftItem.id} style={styles.gridRow}>
                {renderAccessoryCard(leftItem)}
                {rightItem ? (
                  renderAccessoryCard(rightItem)
                ) : (
                  <View style={styles.cardColSpacer} />
                )}
              </View>
            ))}
          </View>
        </FadeSlideIn>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 104,
  },
  container: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: 14,
  },
  walletCard: {
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 12,
    gap: 10,
    shadowColor: '#0E241E',
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  walletTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  walletActionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  earnTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  earnToggleText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
  },
  walletNumRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  walletNum: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
    letterSpacing: -0.6,
  },
  walletUnit: {
    fontFamily: fonts.bold,
  },
  ownedCounter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  ownedCounterText: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
  },
  earnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  earnPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.13)',
  },
  earnPillText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
  },
  stageCard: {
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  studioCanvas: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 16,
    gap: 12,
  },
  stageTopBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  stageTitle: {
    fontFamily: fonts.extrabold,
    letterSpacing: -0.2,
  },
  stageSub: {
    fontFamily: fonts.semibold,
    marginTop: 2,
  },
  resetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  resetPillText: {
    fontFamily: fonts.bold,
  },
  wornPillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  wornPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 8,
    paddingRight: 7,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  wornPillText: {
    fontFamily: fonts.bold,
    maxWidth: 132,
  },
  wornPillClose: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascotCenter: {
    alignItems: 'center',
    paddingTop: 2,
    gap: 8,
  },
  speechPill: {
    borderRadius: 16,
    paddingHorizontal: 15,
    paddingVertical: 8,
    maxWidth: '92%',
    position: 'relative',
    shadowColor: '#3A2412',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  speechTail: {
    position: 'absolute',
    bottom: -5,
    alignSelf: 'center',
    left: '50%',
    marginLeft: -5,
    width: 10,
    height: 10,
    transform: [{ rotate: '45deg' }],
  },
  speechText: {
    fontFamily: fonts.bold,
    textAlign: 'center',
    lineHeight: 19,
  },
  baconStageSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 2,
    paddingBottom: 4,
  },
  rugOuter: {
    position: 'absolute',
    bottom: 2,
    width: 132,
    height: 24,
    borderRadius: 999,
  },
  plinthShadow: {
    position: 'absolute',
    bottom: 7,
    width: 88,
    height: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 12, 14, 0.22)',
  },
  poseRow: {
    width: '100%',
    maxWidth: 256,
    alignSelf: 'center',
  },
  inspectDock: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  inspectIconBox: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextCol: {
    flex: 1,
    gap: 2,
  },
  actionName: {
    fontFamily: fonts.extrabold,
  },
  actionDesc: {
    fontFamily: fonts.semibold,
    lineHeight: 16,
  },
  dockPillCta: {
    flexDirection: 'row',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCtaText: {
    fontFamily: fonts.extrabold,
  },
  shortfallPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
  },
  shortfallText: {
    fontFamily: fonts.bold,
  },
  sectionBlock: {
    gap: 12,
  },
  gridRows: {
    gap: 12,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  cardCol: {
    flex: 1,
  },
  cardColSpacer: {
    flex: 1,
  },
  itemCard: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 2,
    padding: 14,
    gap: 10,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontFamily: fonts.extrabold,
  },
  tryingTag: {
    fontFamily: fonts.extrabold,
    textTransform: 'uppercase',
  },
  iconTile: {
    height: 82,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: {
    fontFamily: fonts.extrabold,
  },
  itemDesc: {
    fontFamily: fonts.semibold,
    lineHeight: 17,
  },
});
