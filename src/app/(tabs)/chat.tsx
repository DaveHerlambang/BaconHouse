import { Feather } from '@expo/vector-icons';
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
  Platform,
  StyleSheet,
  Text,
  TextInput,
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
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import type { ChatMessage } from '@/types/models';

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
  const anim = useRef(new Animated.Value(animate ? 0 : 1)).current;

  useEffect(() => {
    if (!animate) return;
    Animated.timing(anim, {
      toValue: 1,
      duration: reduced ? MOTION.duration.reducedFade : 210,
      easing: MOTION.easing.easeOut,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [animate, reduced, anim]);

  if (!animate) {
    return <View style={style}>{children}</View>;
  }

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: reduced
            ? []
            : [
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [10, 0],
                  }),
                },
                {
                  scale: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.96, 1],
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

export default function ChatTab() {
  const { theme, fs } = useTheme();
  const { t, lang } = useT();
  const c = theme.colors;

  const members = useHouseStore((s) => s.members);
  const activeMemberId = useHouseStore((s) => s.activeMemberId);
  const recipes = useHouseStore((s) => s.recipes);
  const messages = useHouseStore((s) => s.messages);
  const syncStatus = useHouseStore((s) => s.syncStatus);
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
    }, [syncRemoteData]),
  );

  const [draft, setDraft] = useState('');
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

  const handleSend = (text?: string) => {
    const val = (text ?? draft).trim();
    if (!val) return;
    isNearBottomRef.current = true;
    sendChatMessage(val, 'text');
    if (!text) setDraft('');
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const renderMessage = useCallback(
    ({ item: msg }: { item: ChatMessage }) => {
      const mine = msg.senderMemberId === activeMemberId;
      const isNew = !initialSeenSnapshot.has(msg.id);
      const sharedRecipe =
        msg.kind === 'recipe_card' && msg.recipeId
          ? recipes.find((r) => r.id === msg.recipeId)
          : undefined;
      const previewRecipe = sharedRecipe ?? {
        title: msg.body,
        photoUrl: '',
        ingredients: [],
      };

      return (
        <ChatBubbleEntry
          animate={isNew}
          style={[styles.msgRow, mine ? styles.msgRight : styles.msgLeft]}
        >
          {!mine ? (
            <Text style={[styles.senderLabel, { color: c.inkMuted, fontSize: fs(12) }]}>
              {msg.senderName}
            </Text>
          ) : null}

          {msg.kind === 'recipe_card' && msg.recipeId ? (
            <PressScale
              scaleTo={0.98}
              onPress={() => router.push(`/recipe/${msg.recipeId}`)}
              style={[
                styles.recipeEmbedCard,
                mine ? styles.bubbleMine : styles.bubbleOther,
                { backgroundColor: mine ? c.headerBg : c.surface },
              ]}
            >
              <View
                style={[styles.recipeEmbedMediaWrap, { backgroundColor: c.surfaceMuted }]}
              >
                <RecipeArt
                  recipe={previewRecipe}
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
                      backgroundColor: mine ? 'rgba(255,255,255,0.16)' : c.surfaceMuted,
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
              </View>
            </PressScale>
          ) : (
            <View
              style={[
                styles.bubble,
                mine ? styles.bubbleMine : styles.bubbleOther,
                { backgroundColor: mine ? c.headerBg : c.surface },
              ]}
            >
              <Text
                style={[
                  styles.bubbleText,
                  { color: mine ? '#FFFFFF' : c.ink, fontSize: fs(15) },
                ]}
              >
                {msg.body}
              </Text>
            </View>
          )}

          <Text style={[styles.timeLabel, { color: c.inkMuted, fontSize: fs(11) }]}>
            {msg.createdAt}
          </Text>
        </ChatBubbleEntry>
      );
    },
    [activeMemberId, c, fs, initialSeenSnapshot, lang, recipes, t.chat.recipeCardTap],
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
      <View style={styles.wrapper}>
        {/* Clean Friendly Presence Pill + Circular Call Buttons */}
        <View style={[styles.statusBar, { backgroundColor: c.surface }]}>
          <View style={styles.avatarRow}>
            {onlineMembers.map((m, idx) => (
              <View
                key={m.id}
                style={[
                  styles.memberBadge,
                  {
                    backgroundColor: m.color,
                    borderColor: c.surface,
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
              <View style={[styles.emptyBox, { backgroundColor: c.surface }]}>
                <ActivityIndicator size="small" color={c.wordmarkAccent} />
                <Text style={[styles.emptySub, { color: c.inkMuted, fontSize: fs(13) }]}>
                  {lang === 'en' ? 'Loading family chat...' : 'Memuat obrolan keluarga...'}
                </Text>
              </View>
            ) : (
              <FadeSlideIn>
                <View style={[styles.emptyBox, { backgroundColor: c.surface }]}>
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

        {/* Modern Pill Composer */}
        <View style={[styles.composer, { backgroundColor: c.surface }]}>
          <TextInput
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
                  onPress={() => void acceptCall()}
                  style={[styles.ctrlBtn, { backgroundColor: '#16A34A' }]}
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
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 10,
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
    gap: 6,
  },
  callCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
  msgRow: {
    maxWidth: '82%',
    gap: 4,
    marginBottom: 12,
  },
  msgLeft: {
    alignSelf: 'flex-start',
  },
  msgRight: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  senderLabel: {
    fontFamily: fonts.bold,
    marginLeft: 6,
  },
  bubble: {
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 11,
    shadowColor: '#0E241E',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  bubbleMine: {
    borderBottomRightRadius: 6,
  },
  bubbleOther: {
    borderBottomLeftRadius: 6,
  },
  bubbleText: {
    fontFamily: fonts.semibold,
    lineHeight: 22,
  },
  recipeEmbedCard: {
    width: 262,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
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
