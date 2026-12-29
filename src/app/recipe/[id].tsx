import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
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
import { BaconSprite } from '@/components/BaconSprite';
import {
  MOTION_DURATION,
  MOTION_EASING,
  SegmentedStepBar,
  SmoothTimerBar,
  TactilePressable,
  USE_NATIVE_DRIVER,
} from '@/components/CookStepMotion';
import {
  AnimatedNumberPop,
  DialogCardMotion,
  FadeSlideIn,
  PressScale,
} from '@/components/Motion';
import { KeepScreenAwake } from '@/components/KeepScreenAwake';
import { RecipeArt } from '@/components/RecipeArt';
import { SmartKeyboardAvoidingView } from '@/components/SmartKeyboardAvoidingView';
import { useStepTimers } from '@/hooks/useStepTimers';
import { fmt, useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import { resolveScalableIngredient } from '@/utils/ingredientParser';

function formatAmount(amount: number | null, ratio: number): string {
  if (amount == null) return '';
  const val = Math.round(amount * ratio * 10) / 10;
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
}

function playKitchenTimerChime(): void {
  if (Platform.OS !== 'web') {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    return;
  }
  try {
    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 739.99, 880]; // D5 -> F#5 -> A5 warm kitchen bell triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.16;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Ignore blocked autoplay audio context
  }
}

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { theme, fs } = useTheme();
  const { t, lang } = useT();
  const c = theme.colors;

  const recipe = useHouseStore((s) => s.recipes.find((r) => r.id === id));
  const equippedBacon = useHouseStore((s) => s.equippedBacon);
  const addRecipeNote = useHouseStore((s) => s.addRecipeNote);
  const deleteRecipe = useHouseStore((s) => s.deleteRecipe);
  const sendRecipeIngredientsToNotes = useHouseStore((s) => s.sendRecipeIngredientsToNotes);
  const sendChatMessage = useHouseStore((s) => s.sendChatMessage);
  const awardPoints = useHouseStore((s) => s.awardPoints);
  const showToast = useHouseStore((s) => s.showToast);

  const [servings, setServings] = useState(recipe?.baseServings ?? 1);
  const [tipInput, setTipInput] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (recipe?.baseServings) {
      setServings(recipe.baseServings);
    }
  }, [recipe?.id, recipe?.baseServings]);

  // Mode Kompor state + Material 3 Shared Axis X step transitions
  const [cookOpen, setCookOpen] = useState(false);
  const [cookSessionKey, setCookSessionKey] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [outgoingStep, setOutgoingStep] = useState<{
    idx: number;
    text: string;
    timerMinutes?: number;
    timerSec: number;
  } | null>(null);
  const [transitionDir, setTransitionDir] = useState<1 | -1>(1);
  const stepIdxRef = useRef(stepIdx);
  stepIdxRef.current = stepIdx;
  const stepTimers = useStepTimers((idx) => {
    playKitchenTimerChime();
    showToast(
      idx === stepIdxRef.current
        ? t.cookMode.timerDone
        : fmt(t.cookMode.otherTimerDone, { n: idx + 1 }),
    );
  });
  const currentMinutes = recipe?.steps[stepIdx]?.timerMinutes;
  const currentTimer = stepTimers.timers[stepIdx];
  const timerSec = currentMinutes ? (currentTimer?.remainingSec ?? currentMinutes * 60) : null;
  const timerRunning = Boolean(currentTimer?.endsAt);
  const [reducedMotion, setReducedMotion] = useState(false);

  const incomingAnim = useRef(new Animated.Value(1)).current;
  const outgoingAnim = useRef(new Animated.Value(0)).current;
  const companionAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const activeTransitionRef = useRef<Animated.CompositeAnimation | null>(null);
  const transitionTokenRef = useRef(0);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReducedMotion(enabled);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReducedMotion(enabled);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const runSharedAxisTransition = (direction: 1 | -1, hasOutgoing: boolean) => {
    activeTransitionRef.current?.stop();
    const token = ++transitionTokenRef.current;
    setTransitionDir(direction);

    if (reducedMotion) {
      incomingAnim.setValue(0);
      outgoingAnim.setValue(0);
      companionAnim.setValue(0);
      const anim = Animated.parallel([
        ...(hasOutgoing
          ? [
              Animated.timing(outgoingAnim, {
                toValue: 1,
                duration: MOTION_DURATION.reducedFade,
                easing: Easing.out(Easing.quad),
                useNativeDriver: USE_NATIVE_DRIVER,
              }),
            ]
          : []),
        Animated.timing(incomingAnim, {
          toValue: 1,
          duration: MOTION_DURATION.reducedFade,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(companionAnim, {
          toValue: 1,
          duration: MOTION_DURATION.reducedFade,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]);
      activeTransitionRef.current = anim;
      anim.start(({ finished }) => {
        if (finished && transitionTokenRef.current === token) {
          setOutgoingStep(null);
        }
      });
      return;
    }

    incomingAnim.setValue(0);
    outgoingAnim.setValue(0);
    companionAnim.setValue(0);

    const anim = Animated.parallel([
      ...(hasOutgoing
        ? [
            Animated.timing(outgoingAnim, {
              toValue: 1,
              duration: MOTION_DURATION.stepExit,
              easing: MOTION_EASING.quickExit,
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ]
        : []),
      Animated.sequence([
        Animated.delay(hasOutgoing ? MOTION_DURATION.stepEnterDelay : 0),
        Animated.timing(incomingAnim, {
          toValue: 1,
          duration: MOTION_DURATION.stepEnter,
          easing: MOTION_EASING.emphasizedOut,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.sequence([
        Animated.delay(hasOutgoing ? MOTION_DURATION.stepEnterDelay + 35 : 40),
        Animated.timing(companionAnim, {
          toValue: 1,
          duration: 240,
          easing: MOTION_EASING.emphasizedOut,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]);

    activeTransitionRef.current = anim;
    anim.start(({ finished }) => {
      if (finished && transitionTokenRef.current === token) {
        setOutgoingStep(null);
      }
    });
  };

  useEffect(() => {
    if (!timerRunning) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [timerRunning, pulseAnim]);

  if (!recipe) {
    return (
      <View style={[styles.missing, { backgroundColor: c.ground }]}>
        <Text style={{ color: c.ink, fontFamily: fonts.bold, fontSize: fs(16) }}>Resep tidak ditemukan.</Text>
      </View>
    );
  }

  const ratio = servings / (recipe.baseServings || 1);
  const currentStep = recipe.steps[stepIdx];

  // Running, or finished but not looked at yet, on a step other than the one on screen
  const otherTimers = Object.entries(stepTimers.timers)
    .map(([key, timer]) => ({ idx: Number(key), ...timer }))
    .filter(
      (timer) =>
        timer.idx !== stepIdx &&
        timer.idx < recipe.steps.length &&
        (timer.endsAt !== null || timer.remainingSec === 0),
    );

  const openCookMode = () => {
    // Closed by accident while something is on the stove: pick up right where they left off
    if (stepTimers.anyRunning) {
      setCookOpen(true);
      return;
    }
    setOutgoingStep(null);
    setStepIdx(0);
    stepTimers.clearAll();
    setCookSessionKey((k) => k + 1);
    setCookOpen(true);
    runSharedAxisTransition(1, false);
  };

  const goStep = (next: number) => {
    if (next === stepIdx || next < 0 || next >= recipe.steps.length) return;
    const dir: 1 | -1 = next > stepIdx ? 1 : -1;
    const prev = recipe.steps[stepIdx];
    if (prev) {
      setOutgoingStep({
        idx: stepIdx,
        text: prev.text,
        timerMinutes: prev.timerMinutes,
        timerSec: timerSec ?? 0,
      });
    } else {
      setOutgoingStep(null);
    }
    // A finished timer has been seen once they leave its step, so it starts fresh next time
    if (timerSec === 0) stepTimers.clear(stepIdx);
    setStepIdx(next);
    runSharedAxisTransition(dir, Boolean(prev));
  };

  const finishCooking = () => {
    setCookOpen(false);
    stepTimers.clearAll();
    awardPoints(15, 'finish_cook');
    showToast(t.cookMode.doneToast);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleConfirmDelete = async () => {
    setConfirmDeleteOpen(false);
    const ok = await deleteRecipe(recipe.id);
    if (ok) {
      showToast(t.recipes.deletedToast);
      router.replace('/(tabs)');
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: recipe.title,
          headerRight: () => (
            <View style={styles.headerActions}>
              <PressScale
                scaleTo={0.9}
                accessibilityLabel={t.recipes.editBtn}
                onPress={() => router.push(`/recipe/new?editId=${recipe.id}`)}
                style={[styles.headerIconBtn, { backgroundColor: c.surface }]}
              >
                <Feather name="edit-2" size={16} color={c.ink} />
              </PressScale>
              <PressScale
                scaleTo={0.9}
                accessibilityLabel={t.recipes.deleteBtn}
                onPress={() => setConfirmDeleteOpen(true)}
                style={[styles.headerIconBtn, { backgroundColor: c.surface }]}
              >
                <Feather name="trash-2" size={16} color={c.danger} />
              </PressScale>
            </View>
          ),
        }}
      />
      <SmartKeyboardAvoidingView style={{ flex: 1, backgroundColor: c.ground }}>
        <ScrollView
          style={{ flex: 1, backgroundColor: c.ground }}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
        <View style={styles.container}>
          {/* Unified Editorial Hero Card: Edge-to-Edge Artwork + Meta Chips + Sculpted Action Dock */}
          <FadeSlideIn distance={8} style={[styles.heroCard, { backgroundColor: c.surface }]}>
            <RecipeArt
              recipe={recipe}
              style={[styles.heroImg, { backgroundColor: c.surfaceMuted }]}
              variant="hero"
            />

            <View style={styles.heroBody}>
              <View style={styles.heroHeaderBlock}>
                <Text style={[styles.title, { color: c.ink, fontSize: fs(23) }]}>
                  {recipe.title}
                </Text>

                <View style={styles.metaChipsRow}>
                  <View style={[styles.authorChip, { backgroundColor: c.surfaceMuted }]}>
                    <View style={[styles.authorDot, { backgroundColor: c.headerBg }]}>
                      <Text style={styles.authorInitial}>
                        {(recipe.authorName[0] || 'K').toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[styles.metaChipText, { color: c.ink, fontSize: fs(13) }]}>
                      {recipe.authorName}
                    </Text>
                  </View>

                  <View style={[styles.metaChip, { backgroundColor: c.surfaceMuted }]}>
                    <Feather name="users" size={13} color={c.wordmarkAccent} />
                    <Text style={[styles.metaChipText, { color: c.ink, fontSize: fs(13) }]}>
                      {fmt(t.recipes.servingsShort, { n: recipe.baseServings })}
                    </Text>
                  </View>

                  <View style={[styles.metaChip, { backgroundColor: c.surfaceMuted }]}>
                    <Feather name="list" size={13} color={c.wordmarkAccent} />
                    <Text style={[styles.metaChipText, { color: c.ink, fontSize: fs(13) }]}>
                      {lang === 'en'
                        ? `${recipe.steps.length} steps`
                        : `${recipe.steps.length} langkah`}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Sculpted Primary CTA + Tonal Quick Actions (Zero boxy borders!) */}
              <View style={styles.ctaGroup}>
                <PressScale
                  scaleTo={0.975}
                  onPress={openCookMode}
                  style={[styles.cookBtn, { backgroundColor: c.primary }]}
                >
                  <View style={styles.playOrb}>
                    <Feather name="play" size={15} color={c.primary} style={{ marginLeft: 1 }} />
                  </View>
                  <Text style={[styles.cookBtnText, { color: c.primaryText, fontSize: fs(16) }]}>
                    {t.recipes.cookModeBtn}
                  </Text>
                  <Feather name="arrow-right" size={18} color={c.primaryText} style={{ opacity: 0.85 }} />
                </PressScale>

                <View style={styles.actionRow}>
                  <PressScale
                    scaleTo={0.96}
                    outerStyle={{ flex: 1 }}
                    onPress={async () => {
                      const note = await sendRecipeIngredientsToNotes(recipe.id, servings);
                      if (note) showToast(t.recipes.addedToNotesToast);
                    }}
                    style={[styles.secondaryBtn, { backgroundColor: c.surfaceMuted }]}
                  >
                    <Feather name="file-plus" size={15} color={c.wordmarkAccent} />
                    <Text
                      style={[styles.secondaryText, { color: c.ink, fontSize: fs(13) }]}
                      numberOfLines={1}
                    >
                      {t.recipes.sendToNotesBtn}
                    </Text>
                  </PressScale>

                  <PressScale
                    scaleTo={0.96}
                    outerStyle={{ flex: 1 }}
                    onPress={() => {
                      sendChatMessage(recipe.title, 'recipe_card', recipe.id);
                      showToast(t.recipes.sharedToChatToast);
                      router.push('/(tabs)/chat');
                    }}
                    style={[styles.secondaryBtn, { backgroundColor: c.surfaceMuted }]}
                  >
                    <Feather name="send" size={15} color={c.wordmarkAccent} />
                    <Text
                      style={[styles.secondaryText, { color: c.ink, fontSize: fs(13) }]}
                      numberOfLines={1}
                    >
                      {t.recipes.shareToChatBtn}
                    </Text>
                  </PressScale>
                </View>
              </View>
            </View>
          </FadeSlideIn>

          {/* Portion Scaler + Clean Ingredients (ZERO checkboxes!) */}
          <FadeSlideIn delay={65} distance={8} style={[styles.sectionCard, { backgroundColor: c.surface }]}>
            <View style={styles.scalerHeader}>
              <Text style={[styles.heading, { color: c.ink, fontSize: fs(17) }]}>
                {t.recipes.ingredientsHeading}
              </Text>
              <View style={[styles.scalerBox, { backgroundColor: c.surfaceMuted }]}>
                <PressScale
                  scaleTo={0.88}
                  onPress={() => setServings((s) => Math.max(1, s - 1))}
                  style={[styles.scalerBtn, { backgroundColor: c.surface }]}
                >
                  <Feather name="minus" size={15} color={c.ink} />
                </PressScale>
                <AnimatedNumberPop
                  value={fmt(t.recipes.servingsShort, { n: servings })}
                  style={[styles.scalerValue, { color: c.ink, fontSize: fs(13.5) }]}
                />
                <PressScale
                  scaleTo={0.88}
                  onPress={() => setServings((s) => Math.min(12, s + 1))}
                  style={[styles.scalerBtn, { backgroundColor: c.surface }]}
                >
                  <Feather name="plus" size={15} color={c.ink} />
                </PressScale>
              </View>
            </View>

            <View style={styles.ingredientList}>
              {recipe.ingredients.map((rawIng, i) => {
                const ing = resolveScalableIngredient(rawIng);
                const scaled = formatAmount(ing.amount, ratio);
                const qtyLabel = scaled ? `${scaled} ${ing.unit}`.trim() : ing.unit;
                return (
                  <View
                    key={`${ing.name}-${i}`}
                    style={[
                      styles.ingredientRow,
                      i < recipe.ingredients.length - 1 ? { borderBottomWidth: 1, borderBottomColor: c.surfaceMuted } : undefined,
                    ]}
                  >
                    <View style={[styles.dot, { backgroundColor: c.wordmarkAccent }]} />
                    <Text style={[styles.ingName, { color: c.ink, fontSize: fs(15) }]}>{ing.name}</Text>
                    {qtyLabel ? (
                      <Text style={[styles.ingQty, { color: c.wordmarkAccent, fontSize: fs(15) }]}>
                        {qtyLabel}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </FadeSlideIn>

          {/* Steps */}
          <FadeSlideIn delay={105} distance={8} style={[styles.sectionCard, { backgroundColor: c.surface }]}>
            <Text style={[styles.heading, { color: c.ink, fontSize: fs(17) }]}>
              {t.recipes.stepsHeading}
            </Text>
            <View style={styles.stepList}>
              {recipe.steps.map((step, i) => (
                <View key={i} style={styles.stepRow}>
                  <View style={[styles.stepNum, { backgroundColor: c.headerBg }]}>
                    <Text style={[styles.stepNumText, { color: c.headerText, fontSize: fs(13) }]}>
                      {i + 1}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.stepText, { color: c.ink, fontSize: fs(15) }]}>{step.text}</Text>
                    {step.timerMinutes ? (
                      <View style={[styles.timerPill, { backgroundColor: c.pointsSoft, borderColor: c.pointsBorder }]}>
                        <Feather name="clock" size={13} color={c.points} />
                        <Text style={[styles.timerPillText, { color: c.points, fontSize: fs(12) }]}>
                          {fmt(t.recipes.cookTime, { n: step.timerMinutes })}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          </FadeSlideIn>

          {/* Family Notes */}
          <FadeSlideIn delay={140} distance={8} style={[styles.sectionCard, { backgroundColor: c.surface }]}>
            <Text style={[styles.heading, { color: c.ink, fontSize: fs(17) }]}>
              {t.recipes.familyNotesHeading}
            </Text>
            {recipe.notes.map((n) => (
              <View key={n.id} style={[styles.noteRow, { backgroundColor: c.surfaceMuted }]}>
                <Text style={[styles.noteAuthor, { color: c.wordmarkAccent, fontSize: fs(13) }]}>
                  {n.authorName} • {n.createdAt}
                </Text>
                <Text style={[styles.noteBody, { color: c.ink, fontSize: fs(14) }]}>{n.body}</Text>
              </View>
            ))}

            <View style={styles.tipInputRow}>
              <TextInput
                value={tipInput}
                onChangeText={setTipInput}
                placeholder={t.recipes.addNotePlaceholder}
                placeholderTextColor={c.inkMuted}
                style={[
                  styles.tipInput,
                  { backgroundColor: c.ground, borderColor: c.border, color: c.ink, fontSize: fs(14) },
                ]}
              />
              <PressScale
                scaleTo={0.95}
                onPress={() => {
                  if (!tipInput.trim()) return;
                  addRecipeNote(recipe.id, tipInput);
                  setTipInput('');
                }}
                style={[styles.tipSendBtn, { backgroundColor: c.headerBg }]}
              >
                <Text style={[styles.tipSendText, { color: c.headerText, fontSize: fs(14) }]}>
                  {t.recipes.addNoteBtn}
                </Text>
              </PressScale>
            </View>
          </FadeSlideIn>
        </View>
        </ScrollView>
      </SmartKeyboardAvoidingView>

      {/* Modern Full-Screen Mode Kompor (Segmented Progress, Timer Pod, Ingredients Reference & Up Next) */}
      <Modal visible={cookOpen} animationType="slide" onRequestClose={() => setCookOpen(false)}>
        <View
          style={[
            styles.cookModal,
            {
              backgroundColor: c.ground,
              paddingTop: Math.max(insets.top, 14),
              paddingBottom: Math.max(insets.bottom, 14),
            },
          ]}
        >
          <KeepScreenAwake />
          <View style={styles.cookShell}>
            {/* Top Bar: Dish Title + Close */}
            <View style={styles.cookTopBar}>
              <View style={styles.cookTitleGroup}>
                <RecipeArt
                  recipe={recipe}
                  style={[styles.cookMiniThumb, { backgroundColor: c.surfaceMuted }]}
                  variant="mini"
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cookDishName, { color: c.ink, fontSize: fs(16) }]} numberOfLines={1}>
                    {recipe.title}
                  </Text>
                  <Text style={[styles.cookSubMeta, { color: c.inkMuted, fontSize: fs(12) }]}>
                    {fmt(t.cookMode.stepCounter, { cur: stepIdx + 1, total: recipe.steps.length })} •{' '}
                    {fmt(t.recipes.servingsShort, { n: servings })}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => setCookOpen(false)}
                style={[styles.closeCookBtn, { backgroundColor: c.surface }]}
              >
                <Feather name="x" size={20} color={c.ink} />
              </Pressable>
            </View>

            {/* Animated Segmented Progress Bar (smooth left-to-right translucent -> solid fill) */}
            <SegmentedStepBar
              key={cookSessionKey}
              totalSteps={recipe.steps.length}
              activeIndex={stepIdx}
              activeColor={c.wordmarkAccent}
              trackColor={c.surfaceMuted}
              pulseActive={timerRunning}
              reducedMotion={reducedMotion}
              onSelectStep={goStep}
            />

            {/* Timers from other steps stay visible; tap to jump back to that step */}
            {otherTimers.map((timer) => {
              const done = timer.endsAt === null;
              return (
                <TactilePressable
                  key={timer.idx}
                  onPress={() => goStep(timer.idx)}
                  reducedMotion={reducedMotion}
                  style={[
                    styles.otherTimerBar,
                    {
                      backgroundColor: done ? c.readySoft : c.pointsSoft,
                      borderColor: done ? c.ready : c.pointsBorder,
                    },
                  ]}
                >
                  <Feather
                    name={done ? 'bell' : 'clock'}
                    size={17}
                    color={done ? c.ready : c.points}
                  />
                  <Text
                    style={[
                      styles.otherTimerText,
                      { color: done ? c.ready : c.points, fontSize: fs(14) },
                    ]}
                  >
                    {fmt(done ? t.cookMode.otherTimerDone : t.cookMode.otherTimerRunning, {
                      n: timer.idx + 1,
                    })}
                  </Text>
                  {done ? null : (
                    <Text style={[styles.otherTimerClock, { color: c.points, fontSize: fs(17) }]}>
                      {formatTimer(timer.remainingSec)}
                    </Text>
                  )}
                  <Feather name="chevron-right" size={17} color={done ? c.ready : c.points} />
                </TactilePressable>
              );
            })}

            {/* Scrollable Body (Stable grounded card + Shared Axis X step stage inside) */}
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.cookBodyScroll}
              showsVerticalScrollIndicator={false}
            >
              {/* Anchored Card Shell (overflow hidden prevents shadow flicker / content bleed) */}
              <View style={[styles.cookStepCard, { backgroundColor: c.surface }]}>
                <View style={styles.stepStage}>
                  {/* Outgoing Step Layer (exits quickly along opposite Shared Axis X) */}
                  {outgoingStep ? (
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.stepLayerOutgoing,
                        {
                          opacity: outgoingAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 0],
                          }),
                          transform: [
                            {
                              translateX: reducedMotion
                                ? 0
                                : outgoingAnim.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: [0, -transitionDir * 36],
                                  }),
                            },
                          ],
                        },
                      ]}
                    >
                      <View style={styles.stepPillRow}>
                        <View style={[styles.stepPill, { backgroundColor: c.tabActiveBg }]}>
                          <Text style={[styles.stepPillText, { color: c.wordmarkAccent, fontSize: fs(12) }]}>
                            {fmt(t.cookMode.stepCounter, {
                              cur: outgoingStep.idx + 1,
                              total: recipe.steps.length,
                            })}
                          </Text>
                        </View>
                        {outgoingStep.idx === recipe.steps.length - 1 ? (
                          <View style={[styles.stepPill, { backgroundColor: c.readySoft }]}>
                            <Text style={[styles.stepPillText, { color: c.ready, fontSize: fs(12) }]}>
                              {lang === 'en' ? 'Final step' : 'Langkah terakhir'}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <Text style={[styles.cookStepBig, { color: c.ink, fontSize: fs(25) }]}>
                        {outgoingStep.text}
                      </Text>

                      {outgoingStep.timerMinutes ? (
                        <View style={[styles.timerPod, { backgroundColor: c.headerBg }]}>
                          <View style={styles.timerPodTop}>
                            <View style={styles.timerPodLeft}>
                              <Feather name="clock" size={16} color={c.headerSub} />
                              <Text style={[styles.timerPodLabel, { color: c.headerSub, fontSize: fs(13) }]}>
                                {fmt(t.recipes.cookTime, { n: outgoingStep.timerMinutes })}
                              </Text>
                            </View>
                            <Text style={[styles.timerClock, { fontSize: fs(34) }]}>
                              {formatTimer(outgoingStep.timerSec)}
                            </Text>
                          </View>
                        </View>
                      ) : null}
                    </Animated.View>
                  ) : null}

                  {/* Incoming Active Step Layer (glides in smoothly along Shared Axis X) */}
                  <Animated.View
                    style={[
                      styles.stepLayerIncoming,
                      {
                        opacity: incomingAnim,
                        transform: [
                          {
                            translateX: reducedMotion
                              ? 0
                              : incomingAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [transitionDir * 36, 0],
                                }),
                          },
                        ],
                      },
                    ]}
                  >
                    <View style={styles.stepPillRow}>
                      <View style={[styles.stepPill, { backgroundColor: c.tabActiveBg }]}>
                        <Text style={[styles.stepPillText, { color: c.wordmarkAccent, fontSize: fs(12) }]}>
                          {fmt(t.cookMode.stepCounter, { cur: stepIdx + 1, total: recipe.steps.length })}
                        </Text>
                      </View>
                      {stepIdx === recipe.steps.length - 1 ? (
                        <Animated.View
                          style={[
                            styles.stepPill,
                            {
                              backgroundColor: c.readySoft,
                              transform: [
                                {
                                  scale: reducedMotion
                                    ? 1
                                    : incomingAnim.interpolate({
                                        inputRange: [0, 1],
                                        outputRange: [0.92, 1],
                                      }),
                                },
                              ],
                            },
                          ]}
                        >
                          <Text style={[styles.stepPillText, { color: c.ready, fontSize: fs(12) }]}>
                            {lang === 'en' ? 'Final step' : 'Langkah terakhir'}
                          </Text>
                        </Animated.View>
                      ) : null}
                    </View>

                    <Text style={[styles.cookStepBig, { color: c.ink, fontSize: fs(25) }]}>
                      {currentStep?.text}
                    </Text>

                    {/* Sleek Dark Enamel Timer Pod when step has timer */}
                    {timerSec !== null ? (
                      <View style={[styles.timerPod, { backgroundColor: c.headerBg }]}>
                        <View style={styles.timerPodTop}>
                          <View style={styles.timerPodLeft}>
                            {timerRunning ? (
                              <Animated.View
                                style={[styles.liveTimerDot, { opacity: pulseAnim }]}
                              />
                            ) : (
                              <Feather name="clock" size={16} color={c.headerSub} />
                            )}
                            <Text style={[styles.timerPodLabel, { color: c.headerSub, fontSize: fs(13) }]}>
                              {timerSec === 0
                                ? t.cookMode.timerDone
                                : timerRunning
                                  ? t.cookMode.timerRunning
                                  : fmt(t.recipes.cookTime, { n: currentStep?.timerMinutes ?? 1 })}
                            </Text>
                          </View>
                          <Text style={[styles.timerClock, { fontSize: fs(34) }]}>
                            {formatTimer(timerSec)}
                          </Text>
                        </View>

                        {/* Smooth GPU-Driven Countdown Progress Bar */}
                        <SmoothTimerBar
                          progress={
                            timerSec / Math.max(1, (currentStep?.timerMinutes ?? 1) * 60)
                          }
                          running={timerRunning}
                          fillColor={timerSec === 0 ? '#86EFAC' : '#FDE68A'}
                          reducedMotion={reducedMotion}
                        />

                        <View style={styles.timerBtns}>
                          <TactilePressable
                            onPress={() => stepTimers.toggle(stepIdx, currentMinutes ?? 1)}
                            reducedMotion={reducedMotion}
                            outerStyle={{ flex: 1 }}
                            style={[styles.timerPrimaryBtn, { backgroundColor: '#FFFFFF' }]}
                          >
                            <Feather name={timerRunning ? 'pause' : 'play'} size={17} color={c.headerBg} />
                            <Text style={[styles.timerPrimaryText, { color: c.headerBg, fontSize: fs(14) }]}>
                              {timerRunning
                                ? t.cookMode.timerPause
                                : fmt(t.cookMode.timerStart, { n: currentStep?.timerMinutes ?? 1 })}
                            </Text>
                          </TactilePressable>
                          <TactilePressable
                            onPress={() => stepTimers.clear(stepIdx)}
                            reducedMotion={reducedMotion}
                            style={styles.timerResetBtn}
                          >
                            <Feather name="rotate-ccw" size={18} color="#FFFFFF" />
                          </TactilePressable>
                        </View>
                      </View>
                    ) : null}
                  </Animated.View>
                </View>
              </View>

              {/* Unified Horizontal Axis Companion Card (Up Next Preview OR Final-Step Bacon Cheer) */}
              <Animated.View
                style={{
                  opacity: companionAnim,
                  transform: [
                    {
                      translateX: reducedMotion
                        ? 0
                        : companionAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [transitionDir * 16, 0],
                          }),
                    },
                  ],
                }}
              >
                {stepIdx < recipe.steps.length - 1 ? (
                  <TactilePressable
                    onPress={() => goStep(stepIdx + 1)}
                    reducedMotion={reducedMotion}
                    style={[styles.upNextCard, { backgroundColor: c.surface }]}
                  >
                    <View style={[styles.upNextBadge, { backgroundColor: c.ground }]}>
                      <Text style={[styles.upNextNum, { color: c.inkMuted, fontSize: fs(12) }]}>
                        {stepIdx + 2}
                      </Text>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.upNextLabel, { color: c.inkMuted, fontSize: fs(11) }]}>
                        {lang === 'en' ? 'UP NEXT' : 'BERIKUTNYA'}
                      </Text>
                      <Text style={[styles.upNextText, { color: c.ink, fontSize: fs(14) }]} numberOfLines={2}>
                        {recipe.steps[stepIdx + 1]?.text}
                      </Text>
                    </View>
                    <Feather name="chevron-right" size={18} color={c.inkMuted} />
                  </TactilePressable>
                ) : (
                  <View style={[styles.cheerCard, { backgroundColor: c.surface }]}>
                    <BaconSprite frame="sit_2" equipped={equippedBacon} size={56} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.cheerTitle, { color: c.ink, fontSize: fs(15) }]}>
                        {lang === 'en' ? 'Almost ready to serve!' : 'Bentar lagi beres!'}
                      </Text>
                      <Text style={[styles.cheerSub, { color: c.inkMuted, fontSize: fs(13) }]}>
                        Kita so duduk manis ini. Jangan lupa kita pe bagian to.
                      </Text>
                    </View>
                  </View>
                )}
              </Animated.View>

              {/* Quick Scaled Ingredients Reference (Zero checkboxes — super handy at the stove!) */}
              {recipe.ingredients.length > 0 ? (
                <View style={[styles.ingRefCard, { backgroundColor: c.surface }]}>
                  <Text style={[styles.ingRefTitle, { color: c.inkMuted, fontSize: fs(12) }]}>
                    {t.recipes.ingredientsHeading} ({fmt(t.recipes.servingsShort, { n: servings })})
                  </Text>
                  <View style={styles.ingChipGrid}>
                    {recipe.ingredients.map((rawIng, i) => {
                      const ing = resolveScalableIngredient(rawIng);
                      const scaled = formatAmount(ing.amount, ratio);
                      const qty = scaled ? `${scaled} ${ing.unit}`.trim() : ing.unit;
                      return (
                        <View key={`${ing.name}-${i}`} style={[styles.ingRefChip, { backgroundColor: c.ground }]}>
                          <Text style={[styles.ingRefName, { color: c.ink, fontSize: fs(13) }]}>
                            {ing.name}
                          </Text>
                          {qty ? (
                            <Text style={[styles.ingRefQty, { color: c.headerBg, fontSize: fs(13) }]}>
                              {qty}
                            </Text>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </ScrollView>

            {/* Bottom Navigation with Tactile Press Scale */}
            <View style={styles.cookNavRow}>
              <TactilePressable
                disabled={stepIdx === 0}
                onPress={() => goStep(Math.max(0, stepIdx - 1))}
                reducedMotion={reducedMotion}
                style={[
                  styles.cookNavBtn,
                  {
                    backgroundColor: c.surface,
                    opacity: stepIdx === 0 ? 0.4 : 1,
                  },
                ]}
              >
                <Feather name="arrow-left" size={18} color={c.ink} />
                <Text style={[styles.cookNavText, { color: c.ink, fontSize: fs(15) }]}>
                  {t.cookMode.prevBtn}
                </Text>
              </TactilePressable>

              {stepIdx < recipe.steps.length - 1 ? (
                <TactilePressable
                  onPress={() => goStep(stepIdx + 1)}
                  reducedMotion={reducedMotion}
                  outerStyle={{ flex: 1 }}
                  style={[styles.cookNavPrimary, { backgroundColor: c.headerBg }]}
                >
                  <Text style={[styles.cookNavPrimaryText, { color: c.headerText, fontSize: fs(16) }]}>
                    {t.cookMode.nextBtn}
                  </Text>
                  <Feather name="arrow-right" size={18} color={c.headerText} />
                </TactilePressable>
              ) : (
                <TactilePressable
                  onPress={finishCooking}
                  reducedMotion={reducedMotion}
                  outerStyle={{ flex: 1 }}
                  style={[styles.cookNavPrimary, { backgroundColor: c.primary }]}
                >
                  <Feather name="check" size={18} color={c.primaryText} />
                  <Text style={[styles.cookNavPrimaryText, { color: c.primaryText, fontSize: fs(16) }]}>
                    {t.cookMode.finishBtn}
                  </Text>
                </TactilePressable>
              )}
            </View>
          </View>
        </View>
      </Modal>
      {/* Delete Confirmation Modal */}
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
              {t.recipes.deleteConfirmTitle}
            </Text>
            <Text style={[styles.confirmSub, { color: c.inkMuted, fontSize: fs(14) }]}>
              {fmt(t.recipes.deleteConfirmSub, { title: recipe.title })}
            </Text>
            <View style={styles.confirmBtns}>
              <PressScale
                scaleTo={0.96}
                outerStyle={{ flex: 1 }}
                onPress={() => setConfirmDeleteOpen(false)}
                style={[styles.confirmCancelBtn, { backgroundColor: c.ground }]}
              >
                <Text style={[styles.confirmCancelText, { color: c.ink, fontSize: fs(14) }]}>
                  {t.recipes.deleteCancel}
                </Text>
              </PressScale>
              <PressScale
                scaleTo={0.96}
                outerStyle={{ flex: 1 }}
                onPress={() => void handleConfirmDelete()}
                style={[styles.confirmDelBtn, { backgroundColor: c.danger }]}
              >
                <Text style={[styles.confirmDelText, { fontSize: fs(14) }]}>
                  {t.recipes.deleteConfirmBtn}
                </Text>
              </PressScale>
            </View>
          </DialogCardMotion>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 108,
  },
  container: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    gap: 16,
  },
  heroCard: {
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  heroImg: {
    width: '100%',
    height: 200,
  },
  heroBody: {
    padding: 20,
    gap: 16,
  },
  heroHeaderBlock: {
    gap: 10,
  },
  metaChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  authorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 5,
    paddingRight: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  authorDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitial: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
    fontSize: 11,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  metaChipText: {
    fontFamily: fonts.bold,
  },
  ctaGroup: {
    gap: 10,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: 2,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  sectionCard: {
    borderRadius: 24,
    padding: 20,
    gap: 14,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  title: {
    fontFamily: fonts.extrabold,
    lineHeight: 30,
    letterSpacing: -0.3,
  },
  cookBtn: {
    minHeight: 54,
    borderRadius: 16,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#7C2D12',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  playOrb: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cookBtnText: {
    flex: 1,
    fontFamily: fonts.extrabold,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
  },
  secondaryText: {
    fontFamily: fonts.bold,
  },
  scalerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  heading: {
    fontFamily: fonts.extrabold,
  },
  scalerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    padding: 4,
    gap: 8,
  },
  scalerBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scalerValue: {
    fontFamily: fonts.extrabold,
    minWidth: 64,
    textAlign: 'center',
  },
  ingredientList: {
    gap: 2,
  },
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  ingName: {
    flex: 1,
    fontFamily: fonts.semibold,
  },
  ingQty: {
    fontFamily: fonts.extrabold,
  },
  stepList: {
    gap: 14,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepNumText: {
    fontFamily: fonts.extrabold,
  },
  stepText: {
    fontFamily: fonts.semibold,
    lineHeight: 23,
  },
  timerPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  timerPillText: {
    fontFamily: fonts.bold,
  },
  noteRow: {
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  noteAuthor: {
    fontFamily: fonts.extrabold,
  },
  noteBody: {
    fontFamily: fonts.semibold,
    lineHeight: 20,
  },
  tipInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tipInput: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontFamily: fonts.semibold,
  },
  tipSendBtn: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipSendText: {
    fontFamily: fonts.extrabold,
  },
  cookModal: {
    flex: 1,
    paddingHorizontal: 16,
  },
  cookShell: {
    flex: 1,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    gap: 14,
  },
  cookTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  cookTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cookMiniThumb: {
    width: 40,
    height: 40,
    borderRadius: 12,
  },
  cookDishName: {
    fontFamily: fonts.extrabold,
  },
  cookSubMeta: {
    fontFamily: fonts.semibold,
  },
  closeCookBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  otherTimerBar: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  otherTimerText: {
    flex: 1,
    fontFamily: fonts.bold,
  },
  otherTimerClock: {
    fontFamily: fonts.extrabold,
    fontVariant: ['tabular-nums'],
  },
  cookBodyScroll: {
    gap: 14,
    paddingBottom: 12,
  },
  cookStepCard: {
    borderRadius: 24,
    padding: 22,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  stepStage: {
    position: 'relative',
    minHeight: 132,
  },
  stepLayerOutgoing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    gap: 18,
  },
  stepLayerIncoming: {
    gap: 18,
  },
  stepPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stepPillText: {
    fontFamily: fonts.extrabold,
  },
  cookStepBig: {
    fontFamily: fonts.extrabold,
    lineHeight: 35,
  },
  timerPod: {
    borderRadius: 20,
    padding: 18,
    gap: 14,
  },
  timerPodTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  timerPodLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  liveTimerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#86EFAC',
  },
  timerPodLabel: {
    fontFamily: fonts.bold,
  },
  timerClock: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
    letterSpacing: 1,
  },
  timerBtns: {
    flexDirection: 'row',
    gap: 10,
  },
  timerPrimaryBtn: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  timerPrimaryText: {
    fontFamily: fonts.extrabold,
  },
  timerResetBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  upNextCard: {
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#0E241E',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  upNextBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upNextNum: {
    fontFamily: fonts.extrabold,
  },
  upNextLabel: {
    fontFamily: fonts.extrabold,
    letterSpacing: 0.5,
  },
  upNextText: {
    fontFamily: fonts.bold,
    lineHeight: 20,
  },
  cheerCard: {
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#0E241E',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cheerTitle: {
    fontFamily: fonts.extrabold,
  },
  cheerSub: {
    fontFamily: fonts.semibold,
    lineHeight: 19,
  },
  ingRefCard: {
    borderRadius: 20,
    padding: 16,
    gap: 10,
    shadowColor: '#0E241E',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  ingRefTitle: {
    fontFamily: fonts.extrabold,
  },
  ingChipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ingRefChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  ingRefName: {
    fontFamily: fonts.semibold,
  },
  ingRefQty: {
    fontFamily: fonts.extrabold,
  },
  cookNavRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 4,
  },
  cookNavBtn: {
    minHeight: 54,
    paddingHorizontal: 18,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: '#0E241E',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cookNavText: {
    fontFamily: fonts.extrabold,
  },
  cookNavPrimary: {
    flex: 1,
    minHeight: 54,
    paddingHorizontal: 18,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cookNavPrimaryText: {
    fontFamily: fonts.extrabold,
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
