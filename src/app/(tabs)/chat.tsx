import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  DialogCardMotion,
  FadeSlideIn,
  MOTION,
  PressScale,
  PulseDot,
  USE_NATIVE_DRIVER,
  useReducedMotion,
} from '@/components/Motion';
import { RecipeArt } from '@/components/RecipeArt';
import { SmartKeyboardAvoidingView } from '@/components/SmartKeyboardAvoidingView';
import { fmt, useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import type { ChatMessage, ChatReplyRef } from '@/types/models';

const SWIPE_TRIGGER_PX = 50;
const SWIPE_MAX_PX = 76;

function SwipeableMessageRow({
  mine,
  onTriggerReply,
  replyLabel,
  accentColor,
  surfaceMuted,
  isDesktopWeb,
  children,
}: {
  mine: boolean;
  onTriggerReply: () => void;
  replyLabel: string;
  accentColor: string;
  surfaceMuted: string;
  isDesktopWeb: boolean;
  children: React.ReactNode;
}) {
  const dragX = useRef(new Animated.Value(0)).current;
  const triggeredRef = useRef(false);
  const onReplyRef = useRef(onTriggerReply);
  onReplyRef.current = onTriggerReply;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) =>
        g.dx > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderGrant: () => {
        triggeredRef.current = false;
      },
      onPanResponderMove: (_, g) => {
        if (g.dx <= 0) {
          dragX.setValue(0);
          return;
        }
        // Smooth rubber-band damping past threshold
        const clamped =
          g.dx <= SWIPE_TRIGGER_PX
            ? g.dx
            : SWIPE_TRIGGER_PX + (g.dx - SWIPE_TRIGGER_PX) * 0.35;
        const limited = Math.min(SWIPE_MAX_PX, clamped);
        dragX.setValue(limited);

        if (!triggeredRef.current && g.dx >= SWIPE_TRIGGER_PX) {
          triggeredRef.current = true;
          if (Platform.OS !== 'web') {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          }
        }
      },
      onPanResponderRelease: () => {
        const shouldReply = triggeredRef.current;
        triggeredRef.current = false;
        Animated.spring(dragX, {
          toValue: 0,
          speed: 26,
          bounciness: 3,
          useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
        if (shouldReply) {
          onReplyRef.current();
        }
      },
      onPanResponderTerminate: () => {
        triggeredRef.current = false;
        Animated.spring(dragX, {
          toValue: 0,
          speed: 26,
          bounciness: 2,
          useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
      },
    }),
  ).current;

  return (
    <View style={styles.swipeOuter}>
      {/* Left WhatsApp-style Reply Indicator Revealed on Right Slide */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.swipeReplyBadge,
          {
            backgroundColor: surfaceMuted,
            opacity: dragX.interpolate({
              inputRange: [6, 24, SWIPE_TRIGGER_PX],
              outputRange: [0, 0.75, 1],
              extrapolate: 'clamp',
            }),
            transform: [
              {
                scale: dragX.interpolate({
                  inputRange: [0, SWIPE_TRIGGER_PX],
                  outputRange: [0.65, 1.06],
                  extrapolate: 'clamp',
                }),
              },
              {
                translateX: dragX.interpolate({
                  inputRange: [0, SWIPE_MAX_PX],
                  outputRange: [-12, 8],
                  extrapolate: 'clamp',
                }),
              },
            ],
          },
        ]}
      >
        <Feather name="corner-up-left" size={16} color={accentColor} />
      </Animated.View>

      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.swipeRowContent,
          mine ? styles.swipeRowRight : styles.swipeRowLeft,
          { transform: [{ translateX: dragX }] },
        ]}
      >
        {mine && isDesktopWeb ? (
          <Pressable
            onPress={onTriggerReply}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={replyLabel}
            style={[styles.desktopReplyBtn, { backgroundColor: surfaceMuted, opacity: 0.78 }]}
          >
            <Feather name="corner-up-left" size={14} color={accentColor} />
          </Pressable>
        ) : null}

        {children}

        {!mine && isDesktopWeb ? (
          <Pressable
            onPress={onTriggerReply}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={replyLabel}
            style={[styles.desktopReplyBtn, { backgroundColor: surfaceMuted, opacity: 0.78 }]}
          >
            <Feather name="corner-up-left" size={14} color={accentColor} />
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

function ChatBubbleEntry({
  animate,
  children,
  style,
}: {
  animate: boolean;
  children: React.ReactNode;
  style?: object;
}) {
  const reduced = useReducedMotion();
  // Capture mount-time animate flag and ALWAYS return <Animated.View> so React never unmounts/flickers the bubble!
  const shouldAnimate = useRef(animate).current;
  const anim = useRef(new Animated.Value(shouldAnimate ? 0 : 1)).current;

  useEffect(() => {
    if (!shouldAnimate) return;
    Animated.timing(anim, {
      toValue: 1,
      duration: reduced ? MOTION.duration.reducedFade : 200,
      easing: MOTION.easing.easeOut,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [shouldAnimate, reduced, anim]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform:
            !shouldAnimate || reduced
              ? []
              : [
                  {
                    translateY: anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [8, 0],
                    }),
                  },
                ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function CallPulseAvatar({
  iconName,
  pulsing,
}: {
  iconName: keyof typeof Feather.glyphMap;
  pulsing: boolean;
}) {
  const reduced = useReducedMotion();
  const ring = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!pulsing || reduced) {
      ring.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(ring, {
        toValue: 1,
        duration: 1500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulsing, reduced, ring]);

  return (
    <View style={styles.callAvatarWrap}>
      {pulsing && !reduced ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.callRing,
            {
              opacity: ring.interpolate({
                inputRange: [0, 0.25, 1],
                outputRange: [0, 0.45, 0],
              }),
              transform: [
                {
                  scale: ring.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.55],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
      <View style={styles.callAvatar}>
        <Feather name={iconName} size={38} color="#FFFFFF" />
      </View>
    </View>
  );
}

function WebMediaPreview({
  stream,
  muted,
  isVideo,
  style,
}: {
  stream: unknown;
  muted?: boolean;
  isVideo?: boolean;
  style?: React.CSSProperties;
}) {
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = mediaRef.current;
    if (el && stream) {
      el.srcObject = stream as MediaStream;
      void el.play().catch(() => {});
    }
  }, [stream]);

  if (Platform.OS !== 'web' || !stream) return null;

  if (isVideo) {
    return React.createElement('video', {
      ref: mediaRef,
      autoPlay: true,
      playsInline: true,
      muted: Boolean(muted),
      style: {
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        borderRadius: 18,
        ...style,
      },
    });
  }

  return React.createElement('audio', {
    ref: mediaRef,
    autoPlay: true,
    muted: Boolean(muted),
  });
}

const SENDER_COLORS_LIGHT = ['#1D6FA5', '#BE185D', '#B45309', '#0F766E'] as const;
const SENDER_COLORS_DARK = ['#60A5FA', '#F472B6', '#FBBF24', '#5EEAD4'] as const;
// High-contrast pastel variants when rendered inside the user's dark headerBg outgoing bubble
const SENDER_COLORS_ON_MINE = ['#93C5FD', '#F9A8D4', '#FDE68A', '#99F6E4'] as const;

function getMemberColorIndex(
  members: Array<{ id: string; name: string }>,
  memberId?: string,
  memberName?: string,
): number {
  const cleanName = (memberName ?? '').trim().toLowerCase();
  const idx = members.findIndex(
    (m) => (memberId && m.id === memberId) || (cleanName && m.name.trim().toLowerCase() === cleanName),
  );
  if (idx >= 0) return idx % 4;
  const seed = cleanName || memberId || 'bacon';
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % 4;
}

function getMemberAccentColor(
  members: Array<{ id: string; name: string }>,
  opts: { memberId?: string; memberName?: string; isDark: boolean; onMineBubble?: boolean },
): string {
  const slot = getMemberColorIndex(members, opts.memberId, opts.memberName);
  if (opts.onMineBubble) return SENDER_COLORS_ON_MINE[slot];
  return (opts.isDark ? SENDER_COLORS_DARK : SENDER_COLORS_LIGHT)[slot];
}

export default function ChatTab() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;
  const isDesktopWeb = Platform.OS === 'web' && width >= 768;

  const { theme, isDark, fs, lh } = useTheme();
  const { t, lang } = useT();
  const c = theme.colors;

  const members = useHouseStore((s) => s.members);
  const activeMemberId = useHouseStore((s) => s.activeMemberId);
  const recipes = useHouseStore((s) => s.recipes);
  const messages = useHouseStore((s) => s.messages);
  const syncStatus = useHouseStore((s) => s.syncStatus);
  const hasHydratedRemote = useHouseStore((s) => s.hasHydratedRemote);
  const webrtcStatus = useHouseStore((s) => s.webrtcStatus);
  const activeCall = useHouseStore((s) => s.activeCall);
  const localMediaStream = useHouseStore((s) => s.localMediaStream);
  const remoteMediaStream = useHouseStore((s) => s.remoteMediaStream);
  const syncRemoteData = useHouseStore((s) => s.syncRemoteData);
  const sendChatMessage = useHouseStore((s) => s.sendChatMessage);
  const startCall = useHouseStore((s) => s.startCall);
  const acceptCall = useHouseStore((s) => s.acceptCall);
  const toggleCallMute = useHouseStore((s) => s.toggleCallMute);
  const toggleCallCamera = useHouseStore((s) => s.toggleCallCamera);
  const endCall = useHouseStore((s) => s.endCall);

  useFocusEffect(
    useCallback(() => {
      void syncRemoteData();
      // Gentle fallback sync while Chat is open in case a mobile/incognito socket drops silently
      const pollId = setInterval(() => {
        void syncRemoteData();
      }, 10000);
      return () => clearInterval(pollId);
    }, [syncRemoteData]),
  );

  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatReplyRef | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const isNearBottomRef = useRef(true);
  const didInitialScrollRef = useRef(false);
  const prevCountRef = useRef(messages.length);

  const seenIdsRef = useRef<Set<string> | null>(null);
  if (seenIdsRef.current === null) {
    seenIdsRef.current = new Set(messages.map((m) => m.id));
  }
  const initialSeenSnapshot = seenIdsRef.current;

  useEffect(() => {
    messages.forEach((m) => seenIdsRef.current?.add(m.id));
    if (messages.length > prevCountRef.current && isNearBottomRef.current) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    }
    prevCountRef.current = messages.length;
  }, [messages]);

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const distanceFromBottom =
      contentSize.height - (contentOffset.y + layoutMeasurement.height);
    isNearBottomRef.current = distanceFromBottom <= 140;
  }, []);

  const onlineMembers = useMemo(() => {
    const active = members.filter((m) => m.online);
    if (active.length > 0) return active;
    return members.filter((m) => m.id === activeMemberId);
  }, [members, activeMemberId]);

  const statusLabel =
    webrtcStatus.mode === 'local-preview' ? t.chat.statusLocal : t.chat.statusReady;

  const beginReply = useCallback(
    (msg: ChatMessage, isRecipeDeleted: boolean) => {
      const previewBody =
        msg.kind === 'recipe_card'
          ? isRecipeDeleted
            ? t.chat.recipeDeleted
            : `🍳 ${msg.body}`
          : msg.body;
      setReplyingTo({
        id: msg.id,
        senderName: msg.senderName,
        body: previewBody,
      });
      setTimeout(() => inputRef.current?.focus(), 60);
    },
    [t.chat.recipeDeleted],
  );

  const jumpToMessage = useCallback(
    (targetId: string) => {
      if (!targetId) return;
      const idx = messages.findIndex((m) => m.id === targetId);
      if (idx >= 0) {
        try {
          listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
        } catch {
          // Ignore if target item height hasn't been measured yet
        }
      }
    },
    [messages],
  );

  const handleSend = (text?: string) => {
    const val = (text ?? draft).trim();
    if (!val) return;
    isNearBottomRef.current = true;
    sendChatMessage(val, 'text', undefined, replyingTo ?? undefined);
    if (!text) setDraft('');
    setReplyingTo(null);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const renderMessage = useCallback(
    ({ item: msg }: { item: ChatMessage }) => {
      const mine = msg.senderMemberId === activeMemberId;
      const isNew = !initialSeenSnapshot.has(msg.id);
      const isRecipeCard = msg.kind === 'recipe_card';
      const sharedRecipe =
        isRecipeCard && msg.recipeId
          ? recipes.find((r) => r.id === msg.recipeId)
          : undefined;
      const isRecipeDeleted = isRecipeCard && !sharedRecipe && hasHydratedRemote;
      const incomingBubbleBg = isDesktop ? c.surfaceMuted : c.surface;
      const incomingQuoteBg = isDesktop ? c.surface : c.surfaceMuted;
      const senderAccent = getMemberAccentColor(members, {
        memberId: msg.senderMemberId,
        memberName: msg.senderName,
        isDark,
      });
      const quoteAccent = msg.replyTo
        ? getMemberAccentColor(members, {
            memberName: msg.replyTo.senderName,
            isDark,
            onMineBubble: mine,
          })
        : '#FDE68A';
      const inlineTimeColor = mine ? 'rgba(255,255,255,0.72)' : c.inkMuted;

      return (
        <SwipeableMessageRow
          mine={mine}
          onTriggerReply={() => beginReply(msg, isRecipeDeleted)}
          replyLabel={t.chat.replyBtnA11y}
          accentColor={c.wordmarkAccent}
          surfaceMuted={c.surfaceMuted}
          isDesktopWeb={isDesktopWeb}
        >
          <ChatBubbleEntry
            animate={isNew}
            style={[styles.msgRow, mine ? styles.msgRight : styles.msgLeft]}
          >
            {isRecipeCard ? (
              isRecipeDeleted ? (
                /* Deleted Recipe Tombstone Card (non-clickable, zero broken navigation) */
                <View
                  style={[
                    styles.deletedRecipeCard,
                    mine ? styles.bubbleMine : styles.bubbleOther,
                    {
                      backgroundColor: mine ? c.surfaceMuted : incomingBubbleBg,
                      borderColor: c.border,
                    },
                  ]}
                >
                  {!mine ? (
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.senderInCard,
                        { color: senderAccent, fontSize: fs(12.5) },
                      ]}
                    >
                      {msg.senderName}
                    </Text>
                  ) : null}
                  <View style={styles.deletedRecipeRow}>
                    <View style={[styles.deletedIconCircle, { backgroundColor: c.ground }]}>
                      <Feather name="slash" size={16} color={c.inkMuted} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[styles.deletedTitle, { color: c.inkMuted, fontSize: fs(14) }]}
                        numberOfLines={1}
                      >
                        {t.chat.recipeDeleted}
                      </Text>
                      {msg.body ? (
                        <Text
                          style={[styles.deletedSub, { color: c.inkMuted, fontSize: fs(12) }]}
                          numberOfLines={1}
                        >
                          {msg.body}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.cardTimeRight,
                      { color: c.inkMuted, fontSize: fs(10.5) },
                    ]}
                  >
                    {msg.createdAt}
                  </Text>
                </View>
              ) : (
                <PressScale
                  scaleTo={0.98}
                  onPress={() => {
                    if (msg.recipeId) router.push(`/recipe/${msg.recipeId}`);
                  }}
                  style={[
                    styles.recipeEmbedCard,
                    mine ? styles.bubbleMine : styles.bubbleOther,
                    {
                      backgroundColor: mine ? c.headerBg : incomingBubbleBg,
                      borderColor: mine ? 'transparent' : c.border,
                      borderWidth: mine ? 0 : 1,
                    },
                  ]}
                >
                  {!mine ? (
                    <View style={styles.recipeEmbedSenderHeader}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.senderInCard,
                          { color: senderAccent, fontSize: fs(12.5) },
                        ]}
                      >
                        {msg.senderName}
                      </Text>
                    </View>
                  ) : null}
                  <View
                    style={[styles.recipeEmbedMediaWrap, { backgroundColor: c.surfaceMuted }]}
                  >
                    <RecipeArt
                      recipe={
                        sharedRecipe ?? {
                          title: msg.body,
                          photoUrl: '',
                          ingredients: [],
                        }
                      }
                      style={styles.recipeEmbedMedia}
                      variant="thumb"
                    />
                  </View>

                  <View style={styles.recipeEmbedBody}>
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.recipeBubbleTitle,
                        { color: mine ? '#FFFFFF' : c.ink, fontSize: fs(15) },
                      ]}
                    >
                      {sharedRecipe?.title ?? msg.body}
                    </Text>

                    {sharedRecipe ? (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.recipeEmbedMeta,
                          { color: mine ? c.headerSub : c.inkMuted, fontSize: fs(12) },
                        ]}
                      >
                        {lang === 'en'
                          ? `${sharedRecipe.ingredients.length} ingredients • ${sharedRecipe.steps.length} steps`
                          : `${sharedRecipe.ingredients.length} bahan • ${sharedRecipe.steps.length} langkah`}
                      </Text>
                    ) : null}

                    <View
                      style={[
                        styles.recipeEmbedCta,
                        {
                          backgroundColor: mine ? 'rgba(255,255,255,0.16)' : incomingQuoteBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.recipeEmbedCtaText,
                          { color: mine ? '#FFFFFF' : c.wordmarkAccent, fontSize: fs(13) },
                        ]}
                      >
                        {t.chat.recipeCardTap.replace(/\s*→$/, '')}
                      </Text>
                      <Feather
                        name="arrow-right"
                        size={14}
                        color={mine ? '#FFFFFF' : c.wordmarkAccent}
                      />
                    </View>

                    <Text
                      style={[
                        styles.cardTimeRight,
                        { color: inlineTimeColor, fontSize: fs(10.5) },
                      ]}
                    >
                      {msg.createdAt}
                    </Text>
                  </View>
                </PressScale>
              )
            ) : (
              <View
                style={[
                  styles.bubble,
                  msg.replyTo ? styles.bubbleWithQuote : undefined,
                  mine ? styles.bubbleMine : styles.bubbleOther,
                  {
                    backgroundColor: mine ? c.headerBg : incomingBubbleBg,
                    borderColor: mine ? 'transparent' : c.border,
                    borderWidth: mine ? 0 : 1,
                  },
                ]}
              >
                {!mine ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.senderInBubble,
                      msg.replyTo ? styles.senderInQuoteBubble : undefined,
                      { color: senderAccent, fontSize: fs(12.5) },
                    ]}
                  >
                    {msg.senderName}
                  </Text>
                ) : null}

                {msg.replyTo ? (
                  <Pressable
                    onPress={() => jumpToMessage(msg.replyTo!.id)}
                    style={[
                      styles.quoteBox,
                      {
                        backgroundColor: mine ? 'rgba(0,0,0,0.22)' : incomingQuoteBg,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.quoteAccentBar,
                        { backgroundColor: quoteAccent },
                      ]}
                    />
                    <View style={styles.quoteContent}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.quoteSender,
                          {
                            color: quoteAccent,
                            fontSize: fs(11.5),
                          },
                        ]}
                      >
                        {msg.replyTo.senderName}
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.quoteBody,
                          {
                            color: mine ? 'rgba(255,255,255,0.88)' : c.inkMuted,
                            fontSize: fs(12),
                          },
                        ]}
                      >
                        {msg.replyTo.body}
                      </Text>
                    </View>
                  </Pressable>
                ) : null}

                <View
                  style={[
                    styles.bubbleBodyRow,
                    msg.replyTo ? styles.bubbleBodyRowWithQuote : undefined,
                  ]}
                >
                  <Text
                    style={[
                      styles.bubbleText,
                      { color: mine ? '#FFFFFF' : c.ink, fontSize: fs(15), lineHeight: lh(21) },
                    ]}
                  >
                    {msg.body}
                  </Text>
                  <Text
                    style={[
                      styles.inlineTimeLabel,
                      { color: inlineTimeColor, fontSize: fs(11), lineHeight: lh(15) },
                    ]}
                  >
                    {msg.createdAt}
                  </Text>
                </View>
              </View>
            )}
          </ChatBubbleEntry>
        </SwipeableMessageRow>
      );
    },
    [
      activeMemberId,
      beginReply,
      c,
      fs,
      hasHydratedRemote,
      initialSeenSnapshot,
      isDark,
      isDesktop,
      isDesktopWeb,
      jumpToMessage,
      lang,
      members,
      recipes,
      t.chat.recipeCardTap,
      t.chat.recipeDeleted,
      t.chat.replyBtnA11y,
    ],
  );

  const isInitialLoading = syncStatus === 'syncing' && messages.length === 0;

  return (
    <SmartKeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.ground }}
      onKeyboardOpen={() => {
        if (isNearBottomRef.current) {
          setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 90);
        }
      }}
    >
      <View
        style={[
          styles.wrapper,
          isDesktop
            ? [
                styles.desktopWrapper,
                { backgroundColor: c.surface, borderColor: c.border },
              ]
            : undefined,
        ]}
      >
        {/* Clean Friendly Presence Pill + Circular Call Buttons */}
        <View
          style={[
            styles.statusBar,
            { backgroundColor: isDesktop ? c.ground : c.surface },
          ]}
        >
          <View style={styles.avatarRow}>
            {onlineMembers.map((m, idx) => (
              <View
                key={m.id}
                style={[
                  styles.memberBadge,
                  {
                    backgroundColor: m.color,
                    borderColor: isDesktop ? c.ground : c.surface,
                    marginLeft: idx === 0 ? 0 : -8,
                  },
                ]}
              >
                {m.avatarUrl ? (
                  <Image source={{ uri: m.avatarUrl }} style={styles.memberAvatarImg} />
                ) : (
                  <Text style={styles.memberInitial}>{m.initial}</Text>
                )}
              </View>
            ))}
          </View>

          <View style={styles.rtcRow}>
            <PulseDot
              color={c.ready}
              size={8}
              active={webrtcStatus.mode !== 'local-preview'}
            />
            <Text style={[styles.onlineTitle, { color: c.ink, fontSize: fs(14) }]} numberOfLines={1}>
              {statusLabel}
            </Text>
          </View>

          <View style={styles.callBtns}>
            <PressScale
              scaleTo={0.91}
              accessibilityLabel={t.chat.voiceCallBtn}
              onPress={() => void startCall('audio')}
              style={[styles.callCircle, { backgroundColor: c.readySoft }]}
            >
              <Feather name="phone" size={17} color={c.ready} />
            </PressScale>
            <PressScale
              scaleTo={0.91}
              accessibilityLabel={t.chat.videoCallBtn}
              onPress={() => void startCall('video')}
              style={[styles.callCircle, { backgroundColor: c.headerBg }]}
            >
              <Feather name="video" size={17} color={c.headerText} />
            </PressScale>
          </View>
        </View>

        {/* Virtualized FlatList Chat Stream with Smart Auto-Scroll */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.chatList,
            messages.length === 0 ? { flexGrow: 1, justifyContent: 'center' } : undefined,
          ]}
          initialNumToRender={22}
          maxToRenderPerBatch={16}
          windowSize={7}
          onScroll={handleScroll}
          scrollEventThrottle={48}
          keyboardShouldPersistTaps="handled"
          onScrollToIndexFailed={() => {}}
          onContentSizeChange={() => {
            if (!didInitialScrollRef.current && messages.length > 0) {
              didInitialScrollRef.current = true;
              listRef.current?.scrollToEnd({ animated: false });
            } else if (isNearBottomRef.current && messages.length > 0) {
              listRef.current?.scrollToEnd({ animated: false });
            }
          }}
          ListEmptyComponent={
            isInitialLoading ? (
              <View style={[styles.emptyBox, { backgroundColor: isDesktop ? c.ground : c.surface }]}>
                <ActivityIndicator size="small" color={c.wordmarkAccent} />
                <Text style={[styles.emptySub, { color: c.inkMuted, fontSize: fs(13) }]}>
                  {lang === 'en' ? 'Loading family chat...' : 'Memuat obrolan keluarga...'}
                </Text>
              </View>
            ) : (
              <FadeSlideIn>
                <View style={[styles.emptyBox, { backgroundColor: isDesktop ? c.ground : c.surface }]}>
                  <Feather name="message-circle" size={28} color={c.inkMuted} />
                  <Text style={[styles.emptyTitle, { color: c.ink, fontSize: fs(16) }]}>
                    {lang === 'en' ? 'No messages yet' : 'Belum ada obrolan nih'}
                  </Text>
                  <Text style={[styles.emptySub, { color: c.inkMuted, fontSize: fs(13) }]}>
                    {lang === 'en'
                      ? 'Say hi to the family, share a recipe, or start a voice or video call.'
                      : 'Sapa orang rumah, kirim resep, atau langsung telepon dan video call di sini.'}
                  </Text>
                </View>
              </FadeSlideIn>
            )
          }
        />

        {/* Composer Dock + Optional WhatsApp-Style Active Reply Banner */}
        <View style={styles.composerWrap}>
          {replyingTo ? (
            <FadeSlideIn distance={6} duration={160}>
              <View
                style={[
                  styles.replyPreviewBar,
                  {
                    backgroundColor: isDesktop ? c.ground : c.surface,
                    borderColor: c.border,
                    borderLeftColor: c.wordmarkAccent,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={[
                      styles.replyPreviewAuthor,
                      { color: c.wordmarkAccent, fontSize: fs(12) },
                    ]}
                    numberOfLines={1}
                  >
                    {fmt(t.chat.replyingTo, { name: replyingTo.senderName })}
                  </Text>
                  <Text
                    style={[styles.replyPreviewText, { color: c.inkMuted, fontSize: fs(13) }]}
                    numberOfLines={1}
                  >
                    {replyingTo.body}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setReplyingTo(null)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel reply"
                  style={[styles.replyCancelBtn, { backgroundColor: c.surfaceMuted }]}
                >
                  <Feather name="x" size={14} color={c.inkMuted} />
                </Pressable>
              </View>
            </FadeSlideIn>
          ) : null}

          <View
            testID="bh-input-shell"
            style={[
              styles.composer,
              {
                backgroundColor: isDesktop ? c.ground : c.surface,
                borderColor: isDesktop ? c.borderControl : c.border,
                borderWidth: 1,
              },
            ]}
          >
            <TextInput
              ref={inputRef}
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={() => handleSend()}
              placeholder={t.chat.inputPlaceholder}
              placeholderTextColor={c.inkMuted}
              style={[
                styles.input,
                {
                  color: c.ink,
                  fontSize: Platform.OS === 'web' ? Math.max(fs(15), 16) : fs(15),
                },
              ]}
            />
            <PressScale
              scaleTo={0.91}
              onPress={() => handleSend()}
              style={[styles.sendBtn, { backgroundColor: c.primary }]}
            >
              <Feather name="send" size={17} color={c.primaryText} />
            </PressScale>
          </View>
        </View>
      </View>

      {/* Live Voice / Video Call Modal */}
      <Modal visible={activeCall.state !== 'idle'} animationType="fade" transparent>
        <View style={[styles.callBackdrop, { backgroundColor: c.headerBg }]}>
          <DialogCardMotion style={styles.callStageInner}>
            {activeCall.mode === 'audio' ? (
              <WebMediaPreview stream={remoteMediaStream} isVideo={false} />
            ) : null}

            {activeCall.mode === 'video' && (remoteMediaStream || localMediaStream) ? (
              <View style={styles.videoStage}>
                <View style={styles.remoteVideoBox}>
                  {remoteMediaStream ? (
                    <WebMediaPreview stream={remoteMediaStream} isVideo />
                  ) : (
                    <CallPulseAvatar iconName="video" pulsing={activeCall.state !== 'connected'} />
                  )}
                </View>
                {localMediaStream && !activeCall.cameraOff ? (
                  <View style={styles.localPip}>
                    <WebMediaPreview stream={localMediaStream} isVideo muted />
                  </View>
                ) : null}
              </View>
            ) : (
              <CallPulseAvatar
                iconName={activeCall.mode === 'video' ? 'video' : 'phone-call'}
                pulsing={activeCall.state !== 'connected'}
              />
            )}

            <Text style={[styles.callPeer, { fontSize: fs(24) }]}>{activeCall.peerName}</Text>
            <Text style={[styles.callSub, { fontSize: fs(15) }]}>
              {activeCall.state === 'connected'
                ? t.chat.callConnected
                : activeCall.state === 'ringing'
                  ? t.chat.callIncoming
                  : t.chat.callCalling}
            </Text>

            <View style={styles.callControls}>
              {activeCall.state === 'ringing' ? (
                <PressScale
                  scaleTo={0.93}
                  haptic
                  onPress={() => void acceptCall()}
                  style={[styles.ctrlBtn, { backgroundColor: c.successAction }]}
                >
                  <Feather name="phone" size={22} color="#FFFFFF" />
                  <Text style={[styles.ctrlLabel, { color: '#FFFFFF' }]}>
                    {lang === 'en' ? 'Answer' : 'Terima'}
                  </Text>
                </PressScale>
              ) : (
                <>
                  <PressScale
                    scaleTo={0.93}
                    onPress={toggleCallMute}
                    style={[
                      styles.ctrlBtn,
                      {
                        backgroundColor: activeCall.muted
                          ? '#FFFFFF'
                          : 'rgba(255,255,255,0.2)',
                      },
                    ]}
                  >
                    <Feather
                      name={activeCall.muted ? 'mic-off' : 'mic'}
                      size={22}
                      color={activeCall.muted ? c.headerBg : '#FFFFFF'}
                    />
                    <Text
                      style={[
                        styles.ctrlLabel,
                        { color: activeCall.muted ? c.headerBg : '#FFFFFF' },
                      ]}
                    >
                      {activeCall.muted ? t.chat.callUnmute : t.chat.callMute}
                    </Text>
                  </PressScale>

                  {activeCall.mode === 'video' ? (
                    <PressScale
                      scaleTo={0.93}
                      onPress={toggleCallCamera}
                      style={[
                        styles.ctrlBtn,
                        {
                          backgroundColor: activeCall.cameraOff
                            ? '#FFFFFF'
                            : 'rgba(255,255,255,0.2)',
                        },
                      ]}
                    >
                      <Feather
                        name={activeCall.cameraOff ? 'video-off' : 'video'}
                        size={22}
                        color={activeCall.cameraOff ? c.headerBg : '#FFFFFF'}
                      />
                      <Text
                        style={[
                          styles.ctrlLabel,
                          { color: activeCall.cameraOff ? c.headerBg : '#FFFFFF' },
                        ]}
                      >
                        {t.chat.callCamera}
                      </Text>
                    </PressScale>
                  ) : null}
                </>
              )}

              <PressScale
                scaleTo={0.93}
                onPress={endCall}
                style={[styles.ctrlBtn, { backgroundColor: '#DC2626' }]}
              >
                <Feather name="phone-off" size={22} color="#FFFFFF" />
                <Text style={[styles.ctrlLabel, { color: '#FFFFFF' }]}>{t.chat.callEnd}</Text>
              </PressScale>
            </View>
          </DialogCardMotion>
        </View>
      </Modal>
    </SmartKeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 10,
  },
  desktopWrapper: {
    maxWidth: 960,
    marginVertical: 20,
    padding: 18,
    borderRadius: 24,
    borderWidth: 1,
  },
  statusBar: {
    borderRadius: 999,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  memberBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  memberInitial: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
    fontSize: 13,
  },
  memberAvatarImg: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  onlineTitle: {
    fontFamily: fonts.extrabold,
  },
  rtcRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  callBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  callCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatList: {
    paddingVertical: 8,
    paddingBottom: 18,
  },
  emptyBox: {
    borderRadius: 22,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontFamily: fonts.extrabold,
  },
  emptySub: {
    fontFamily: fonts.semibold,
    textAlign: 'center',
    lineHeight: 20,
  },
  swipeOuter: {
    width: '100%',
    position: 'relative',
    justifyContent: 'center',
    marginBottom: 12,
  },
  swipeReplyBadge: {
    position: 'absolute',
    left: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeRowContent: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  swipeRowLeft: {
    justifyContent: 'flex-start',
  },
  swipeRowRight: {
    justifyContent: 'flex-end',
  },
  desktopReplyBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgRow: {
    maxWidth: '82%',
    gap: 4,
  },
  msgLeft: {
    alignItems: 'flex-start',
  },
  msgRight: {
    alignItems: 'flex-end',
  },
  senderInBubble: {
    fontFamily: fonts.extrabold,
    lineHeight: 16,
    marginBottom: 1,
  },
  senderInQuoteBubble: {
    paddingHorizontal: 6,
    paddingTop: 2,
    marginBottom: 2,
  },
  senderInCard: {
    fontFamily: fonts.extrabold,
    lineHeight: 16,
  },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 7,
    gap: 2,
    shadowColor: '#0E241E',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  bubbleWithQuote: {
    minWidth: 172,
    paddingTop: 5,
    paddingBottom: 6,
    paddingHorizontal: 5,
    gap: 3,
  },
  bubbleMine: {
    borderBottomRightRadius: 5,
  },
  bubbleOther: {
    borderTopLeftRadius: 5,
  },
  quoteBox: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    borderRadius: 11,
    overflow: 'hidden',
  },
  quoteAccentBar: {
    width: 3.5,
  },
  quoteContent: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 0,
  },
  quoteSender: {
    fontFamily: fonts.extrabold,
    lineHeight: 15,
  },
  quoteBody: {
    fontFamily: fonts.semibold,
    lineHeight: 16,
  },
  bubbleBodyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    columnGap: 8,
    rowGap: 1,
  },
  bubbleBodyRowWithQuote: {
    paddingHorizontal: 6,
    paddingTop: 1,
  },
  bubbleText: {
    fontFamily: fonts.regular,
    flexShrink: 1,
  },
  inlineTimeLabel: {
    fontFamily: fonts.regular,
    fontVariant: ['tabular-nums'],
    marginLeft: 'auto',
    paddingBottom: 1,
  },
  cardTimeRight: {
    fontFamily: fonts.regular,
    fontVariant: ['tabular-nums'],
    alignSelf: 'flex-end',
    lineHeight: 14,
  },
  deletedRecipeCard: {
    width: 248,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 9,
    paddingBottom: 8,
    gap: 6,
  },
  deletedRecipeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deletedIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletedTitle: {
    fontFamily: fonts.extrabold,
    fontStyle: 'italic',
  },
  deletedSub: {
    fontFamily: fonts.semibold,
    textDecorationLine: 'line-through',
    opacity: 0.72,
  },
  recipeEmbedCard: {
    width: 262,
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  recipeEmbedSenderHeader: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
  },
  recipeEmbedMediaWrap: {
    width: '100%',
    height: 138,
    position: 'relative',
  },
  recipeEmbedMedia: {
    width: '100%',
    height: '100%',
  },
  recipeEmbedBody: {
    padding: 13,
    gap: 6,
  },
  recipeBubbleTitle: {
    fontFamily: fonts.extrabold,
    lineHeight: 20,
  },
  recipeEmbedMeta: {
    fontFamily: fonts.semibold,
  },
  recipeEmbedCta: {
    marginTop: 4,
    minHeight: 36,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recipeEmbedCtaText: {
    fontFamily: fonts.extrabold,
  },
  timeLabel: {
    fontFamily: fonts.semibold,
    marginHorizontal: 6,
  },
  composerWrap: {
    gap: 7,
  },
  replyPreviewBar: {
    borderRadius: 16,
    borderWidth: 1,
    borderLeftWidth: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  replyPreviewAuthor: {
    fontFamily: fonts.extrabold,
  },
  replyPreviewText: {
    fontFamily: fonts.semibold,
  },
  replyCancelBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composer: {
    borderRadius: 999,
    paddingVertical: 6,
    paddingLeft: 16,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#0E241E',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  input: {
    flex: 1,
    minHeight: 42,
    fontFamily: fonts.semibold,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  callStageInner: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  callAvatarWrap: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  callRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  videoStage: {
    width: '100%',
    maxWidth: 460,
    height: 320,
    position: 'relative',
  },
  remoteVideoBox: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  localPip: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 108,
    height: 144,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  callAvatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  callPeer: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
  },
  callSub: {
    color: '#D1FAE5',
    fontFamily: fonts.semibold,
  },
  callControls: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 20,
  },
  ctrlBtn: {
    minWidth: 84,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 18,
    alignItems: 'center',
    gap: 6,
  },
  ctrlLabel: {
    fontFamily: fonts.bold,
    fontSize: 12,
  },
});
