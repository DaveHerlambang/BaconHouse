import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { ConfirmModal } from '@/components/ConfirmModal';
import {
  AnimatedNumberPop,
  AnimatedShake,
  FadeInImage,
  FadeSlideIn,
  PressScale,
} from '@/components/Motion';
import { SmartKeyboardAvoidingView } from '@/components/SmartKeyboardAvoidingView';
import { fmt, useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';
import type { RecipeIngredient, RecipeStep } from '@/types/models';
import { parseIngredientsText } from '@/utils/ingredientParser';

interface EditableStep {
  id: string;
  text: string;
  timerText: string;
  timerOpen: boolean;
}

type PendingDeleteAction =
  | { type: 'photo' }
  | { type: 'step'; stepId: string; stepNum: number; preview: string }
  | { type: 'timer'; stepId: string; stepNum: number };

function makeEditableStep(text = '', timerMinutes?: number): EditableStep {
  return {
    id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    timerText: timerMinutes ? String(timerMinutes) : '',
    timerOpen: Boolean(timerMinutes),
  };
}

function ingredientsToText(list: RecipeIngredient[]): string {
  return list
    .map((ing) => {
      const qty = ing.amount != null ? `${ing.amount} ${ing.unit}`.trim() : ing.unit;
      return qty ? `${qty} ${ing.name}` : ing.name;
    })
    .join('\n');
}

const QUICK_TIMERS = [5, 10];
const STEP_GAP = 12;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';
type ScrollNativeGesture = ReturnType<typeof Gesture.Native>;

interface DraggableStepCardProps {
  step: EditableStep;
  idx: number;
  displayNum: number;
  total: number;
  isDragging: boolean;
  anyDragging: boolean;
  isSwapping: boolean;
  scrollGesture: ScrollNativeGesture;
  dragYAnim: Animated.Value;
  dragLiftAnim: Animated.Value;
  shiftAnim: Animated.Value;
  onMeasureHeight: (id: string, height: number) => void;
  onDragStart: (id: string) => void;
  onDragMove: (dy: number) => void;
  onDragEnd: () => void;
  onMoveByStep: (id: string, direction: -1 | 1) => void;
  onChangeText: (txt: string) => void;
  onRequestRemoveStep: () => void;
  onOpenTimer: () => void;
  onChangeTimer: (v: string) => void;
  onRequestRemoveTimer: () => void;
  placeholder: string;
  timerOptionalLabel: string;
  lang: 'id' | 'en';
  fs: (base: number) => number;
  c: ReturnType<typeof useTheme>['theme']['colors'];
}

function DraggableStepCard({
  step,
  idx,
  displayNum,
  total,
  isDragging,
  anyDragging,
  isSwapping,
  scrollGesture,
  dragYAnim,
  dragLiftAnim,
  shiftAnim,
  onMeasureHeight,
  onDragStart,
  onDragMove,
  onDragEnd,
  onMoveByStep,
  onChangeText,
  onRequestRemoveStep,
  onOpenTimer,
  onChangeTimer,
  onRequestRemoveTimer,
  placeholder,
  timerOptionalLabel,
  lang,
  fs,
  c,
}: DraggableStepCardProps) {
  const canDrag = total > 1 && !isSwapping;
  const callbacksRef = useRef({ onDragStart, onDragMove, onDragEnd, id: step.id });
  callbacksRef.current = { onDragStart, onDragMove, onDragEnd, id: step.id };

  const dragGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canDrag)
        .runOnJS(true)
        .minDistance(2)
        .shouldCancelWhenOutside(false)
        .blocksExternalGesture(scrollGesture)
        .onStart(() => {
          callbacksRef.current.onDragStart(callbacksRef.current.id);
        })
        .onUpdate((e) => {
          callbacksRef.current.onDragMove(e.translationY);
        })
        .onFinalize(() => {
          callbacksRef.current.onDragEnd();
        }),
    [canDrag, scrollGesture],
  );

  const dragScale = dragLiftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.025],
  });

  const animatedStyle = isDragging
    ? {
        transform: [{ translateY: dragYAnim }, { scale: dragScale }],
        zIndex: 50,
        elevation: 10,
      }
    : {
        transform: [{ translateY: shiftAnim }],
        zIndex: 1,
        elevation: 2,
      };

  const webHandleStyle =
    Platform.OS === 'web'
      ? ({
          cursor: canDrag ? (isDragging ? 'grabbing' : 'grab') : 'default',
          touchAction: 'none',
          userSelect: 'none',
        } as Record<string, string>)
      : undefined;

  // Auto-grow step textarea cleanly on Web so multi-line instructions never spawn cramped scrollbars
  const stepLines = Math.max(2, step.text.split('\n').length + Math.floor(step.text.length / 46));
  const webStepMinHeight = Platform.OS === 'web' ? Math.min(220, Math.max(54, stepLines * 24 + 10)) : 46;

  return (
    <Animated.View
      onLayout={(e) => onMeasureHeight(step.id, e.nativeEvent.layout.height)}
      style={[
        styles.stepCard,
        {
          backgroundColor: c.surface,
          borderColor: isDragging ? c.wordmarkAccent : c.border,
          marginBottom: idx === total - 1 ? 0 : STEP_GAP,
          opacity: anyDragging && !isDragging ? 0.92 : 1,
        },
        isDragging ? styles.stepCardDragging : undefined,
        animatedStyle,
      ]}
    >
      <View style={styles.stepHeaderBarWrap}>
        <View
          style={[
            styles.stepHeaderBar,
            {
              backgroundColor: isDragging ? c.surfaceMuted : c.ground,
              borderBottomColor: c.border,
            },
          ]}
        >
          <View style={styles.stepHeaderLeft}>
            <View
              style={[
                styles.stepBadge,
                { backgroundColor: isDragging ? c.wordmarkAccent : c.headerBg },
              ]}
            >
              <Text style={[styles.stepBadgeText, { fontSize: Math.min(fs(12), 14) }]}>
                {displayNum}
              </Text>
            </View>
            <Text
              style={[
                styles.stepHeaderTitle,
                {
                  color: isDragging ? c.wordmarkAccent : c.ink,
                  fontSize: fs(13),
                },
              ]}
              numberOfLines={1}
            >
              {lang === 'en' ? `Step ${displayNum}` : `Langkah ${displayNum}`}
            </Text>
          </View>

          {total > 1 ? (
            <View style={styles.stepHeaderActions}>
              {/* 1-Tap Up / Down buttons (36pt visual + hitSlop 5 = 46pt hit target) */}
              <PressScale
                scaleTo={0.9}
                haptic
                hitSlop={5}
                disabled={idx === 0 || anyDragging || isSwapping}
                onPress={() => onMoveByStep(step.id, -1)}
                accessibilityRole="button"
                accessibilityLabel={lang === 'en' ? 'Move step up' : 'Pindah langkah ke atas'}
                style={[
                  styles.stepIconBtn,
                  {
                    backgroundColor: c.surface,
                    borderColor: c.borderControl,
                    opacity: idx === 0 ? 0.35 : 1,
                  },
                ]}
              >
                <Feather name="chevron-up" size={16} color={c.ink} />
              </PressScale>

              <PressScale
                scaleTo={0.9}
                haptic
                hitSlop={5}
                disabled={idx === total - 1 || anyDragging || isSwapping}
                onPress={() => onMoveByStep(step.id, 1)}
                accessibilityRole="button"
                accessibilityLabel={lang === 'en' ? 'Move step down' : 'Pindah langkah ke bawah'}
                style={[
                  styles.stepIconBtn,
                  {
                    backgroundColor: c.surface,
                    borderColor: c.borderControl,
                    opacity: idx === total - 1 ? 0.35 : 1,
                  },
                ]}
              >
                <Feather name="chevron-down" size={16} color={c.ink} />
              </PressScale>

              {/* Unmistakable Drag Handle Pill ("≡ Geser" / "≡ Drag") */}
              <GestureDetector gesture={dragGesture}>
                <View
                  accessible
                  accessibilityRole="adjustable"
                  accessibilityLabel={
                    lang === 'en'
                      ? `Drag to reorder step ${displayNum}`
                      : `Tahan dan geser langkah ${displayNum}`
                  }
                  style={[
                    styles.dragPill,
                    {
                      backgroundColor: isDragging ? c.wordmarkAccent : c.surface,
                      borderColor: isDragging ? c.wordmarkAccent : c.borderControl,
                    },
                    webHandleStyle as any,
                  ]}
                >
                  <Feather
                    name="menu"
                    size={14}
                    color={isDragging ? '#FFFFFF' : c.inkMuted}
                  />
                  <Text
                    style={[
                      styles.dragPillText,
                      {
                        color: isDragging ? '#FFFFFF' : c.inkMuted,
                        fontSize: Math.min(fs(12), 13.5),
                      },
                    ]}
                  >
                    {lang === 'en' ? 'Drag' : 'Geser'}
                  </Text>
                </View>
              </GestureDetector>

              {/* Guarded Delete Step Button with 12px safety separation from reorder controls */}
              <PressScale
                scaleTo={0.9}
                haptic
                hitSlop={5}
                disabled={anyDragging}
                onPress={onRequestRemoveStep}
                accessibilityRole="button"
                accessibilityLabel={
                  lang === 'en' ? `Delete step ${displayNum}` : `Hapus langkah ${displayNum}`
                }
                outerStyle={{ marginLeft: 6 }}
                style={[styles.stepTrashBtn, { backgroundColor: c.dangerSoft }]}
              >
                <Feather name="trash-2" size={15} color={c.danger} />
              </PressScale>
            </View>
          ) : null}
        </View>
      </View>

      {/* Clean Full-Width Step Instruction Input */}
      <View style={styles.stepBody}>
        <TextInput
          value={step.text}
          onChangeText={onChangeText}
          multiline
          textAlignVertical="top"
          placeholder={placeholder}
          placeholderTextColor={c.inkMuted}
          style={[
            styles.stepInput,
            { color: c.ink, fontSize: fs(15), minHeight: webStepMinHeight },
          ]}
        />

        {/* Clean Toggleable Timer Row */}
        <View style={styles.timerArea}>
          {!step.timerOpen ? (
            <PressScale
              scaleTo={0.95}
              onPress={onOpenTimer}
              style={[styles.addTimerChip, { backgroundColor: c.ground }]}
            >
              <Feather name="clock" size={13} color={c.inkMuted} />
              <Text style={[styles.addTimerText, { color: c.inkMuted, fontSize: fs(12) }]}>
                + {timerOptionalLabel}
              </Text>
            </PressScale>
          ) : (
            <FadeSlideIn distance={5} duration={180} style={styles.timerActiveRow}>
              <View
                style={[
                  styles.timerInputBox,
                  {
                    backgroundColor: c.pointsSoft,
                    borderColor: c.pointsBorder,
                  },
                ]}
              >
                <Feather name="clock" size={13} color={c.points} />
                <View style={[styles.timerInputUnderline, { borderBottomColor: c.points }]}>
                  <TextInput
                    value={step.timerText}
                    onChangeText={onChangeTimer}
                    keyboardType="number-pad"
                    maxLength={3}
                    placeholder="5"
                    placeholderTextColor={c.points}
                    accessibilityLabel={
                      lang === 'en' ? 'Custom timer minutes' : 'Isi durasi timer dalam menit'
                    }
                    style={[styles.timerNumInput, { color: c.points, fontSize: fs(13) }]}
                  />
                </View>
                <Text style={[styles.timerUnit, { color: c.points, fontSize: fs(12) }]}>
                  {lang === 'en' ? 'minutes' : 'menit'}
                </Text>
              </View>

              {QUICK_TIMERS.map((m) => {
                const active = step.timerText === String(m);
                return (
                  <PressScale
                    key={m}
                    scaleTo={0.93}
                    onPress={() => onChangeTimer(String(m))}
                    accessibilityLabel={lang === 'en' ? `${m} minutes` : `${m} menit`}
                    style={[
                      styles.qTimerChip,
                      { backgroundColor: active ? c.headerBg : c.ground },
                    ]}
                  >
                    <Text
                      style={[
                        styles.qTimerText,
                        { color: active ? c.headerText : c.inkMuted, fontSize: fs(12) },
                      ]}
                    >
                      {m}
                    </Text>
                  </PressScale>
                );
              })}

              <PressScale
                scaleTo={0.93}
                onPress={onRequestRemoveTimer}
                accessibilityRole="button"
                accessibilityLabel={lang === 'en' ? 'Remove timer' : 'Hapus timer'}
                style={[styles.removeTimerBtn, { backgroundColor: c.dangerSoft }]}
              >
                <Feather name="trash-2" size={12} color={c.danger} />
                <Text style={[styles.removeTimerText, { color: c.danger, fontSize: fs(12) }]}>
                  {lang === 'en' ? 'Remove' : 'Hapus'}
                </Text>
              </PressScale>
            </FadeSlideIn>
          )}
        </View>
      </View>
    </Animated.View>
  );
}

export default function RecipeEditorScreen() {
  const { editId } = useLocalSearchParams<{ editId?: string }>();
  const { theme, fs } = useTheme();
  const { t, lang } = useT();
  const c = theme.colors;

  const existing = useHouseStore((s) => (editId ? s.recipes.find((r) => r.id === editId) : undefined));
  const addRecipe = useHouseStore((s) => s.addRecipe);
  const updateRecipe = useHouseStore((s) => s.updateRecipe);
  const showToast = useHouseStore((s) => s.showToast);

  const isEditing = Boolean(existing);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [servings, setServings] = useState(existing?.baseServings ?? 1);
  const [photoUri, setPhotoUri] = useState(existing?.photoUrl ?? '');
  const [ingredientsText, setIngredientsText] = useState(
    existing ? ingredientsToText(existing.ingredients) : '',
  );
  const [ingredientsHeight, setIngredientsHeight] = useState(124);
  const [steps, setSteps] = useState<EditableStep[]>(
    existing && existing.steps.length > 0
      ? existing.steps.map((s) => makeEditableStep(s.text, s.timerMinutes))
      : [makeEditableStep(''), makeEditableStep('')],
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteAction | null>(null);
  const hydratedEditIdRef = useRef<string | null>(existing?.id ?? null);

  // Native RNGH ScrollView coordination so vertical drag on step handle NEVER scrolls the page
  const scrollGesture = useMemo(() => Gesture.Native(), []);

  // Drag-and-drop + animated 1-tap swap state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number>(-1);
  const [isSwapping, setIsSwapping] = useState(false);
  const stepsRef = useRef<EditableStep[]>(steps);
  stepsRef.current = steps;
  const heightsRef = useRef<Record<string, number>>({});
  const shiftAnimsRef = useRef<Record<string, Animated.Value>>({});
  const dragYAnim = useRef(new Animated.Value(0)).current;
  const dragLiftAnim = useRef(new Animated.Value(0)).current;
  const pendingDragResetRef = useRef(false);
  const dragSessionRef = useRef<{
    id: string;
    fromIndex: number;
    hoverIndex: number;
    heights: number[];
    tops: number[];
    settling: boolean;
  } | null>(null);

  const getShiftAnim = useCallback((id: string) => {
    if (!shiftAnimsRef.current[id]) {
      shiftAnimsRef.current[id] = new Animated.Value(0);
    }
    return shiftAnimsRef.current[id];
  }, []);

  useLayoutEffect(() => {
    if (!pendingDragResetRef.current) return;
    pendingDragResetRef.current = false;
    stepsRef.current.forEach((item) => {
      getShiftAnim(item.id).setValue(0);
    });
    dragYAnim.setValue(0);
    dragLiftAnim.setValue(0);
    dragSessionRef.current = null;
  }, [steps, draggingId, isSwapping, dragLiftAnim, dragYAnim, getShiftAnim]);

  const handleMeasureStepHeight = useCallback((id: string, height: number) => {
    if (height > 0) {
      heightsRef.current[id] = height;
    }
  }, []);

  const handleStepDragStart = useCallback(
    (id: string) => {
      if (dragSessionRef.current?.settling || isSwapping) return;
      const list = stepsRef.current;
      const fromIndex = list.findIndex((s) => s.id === id);
      if (fromIndex < 0 || list.length <= 1) return;

      const heights = list.map((s) => heightsRef.current[s.id] ?? 138);
      const tops: number[] = [];
      let cursor = 0;
      for (let i = 0; i < heights.length; i++) {
        tops.push(cursor);
        cursor += heights[i] + STEP_GAP;
      }

      list.forEach((s) => {
        getShiftAnim(s.id).setValue(0);
      });
      dragYAnim.setValue(0);

      dragSessionRef.current = {
        id,
        fromIndex,
        hoverIndex: fromIndex,
        heights,
        tops,
        settling: false,
      };
      setDraggingId(id);
      setHoverIndex(fromIndex);

      if (Platform.OS !== 'web') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }

      Animated.spring(dragLiftAnim, {
        toValue: 1,
        tension: 300,
        friction: 22,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    },
    [dragLiftAnim, dragYAnim, getShiftAnim, isSwapping],
  );

  const handleStepDragMove = useCallback(
    (dy: number) => {
      const sess = dragSessionRef.current;
      if (!sess || sess.settling) return;
      const list = stepsRef.current;
      const n = list.length;
      if (n <= 1) return;

      const minDy = -sess.tops[sess.fromIndex] - 18;
      const maxTop = sess.tops[n - 1] + sess.heights[n - 1] - sess.heights[sess.fromIndex];
      const maxDy = maxTop - sess.tops[sess.fromIndex] + 18;
      const clampedDy = Math.max(minDy, Math.min(maxDy, dy));
      dragYAnim.setValue(clampedDy);

      const draggedHeight = sess.heights[sess.fromIndex];
      const draggedSlot = draggedHeight + STEP_GAP;
      const centerY = sess.tops[sess.fromIndex] + draggedHeight / 2 + clampedDy;

      let nextHover = sess.fromIndex;
      if (clampedDy > 0) {
        while (
          nextHover < n - 1 &&
          centerY > sess.tops[nextHover + 1] + sess.heights[nextHover + 1] / 2
        ) {
          nextHover++;
        }
      } else if (clampedDy < 0) {
        while (
          nextHover > 0 &&
          centerY < sess.tops[nextHover - 1] + sess.heights[nextHover - 1] / 2
        ) {
          nextHover--;
        }
      }

      if (nextHover !== sess.hoverIndex) {
        sess.hoverIndex = nextHover;
        setHoverIndex(nextHover);

        if (Platform.OS !== 'web') {
          void Haptics.selectionAsync().catch(() => {});
        }

        list.forEach((item, i) => {
          if (i === sess.fromIndex) return;
          let targetShift = 0;
          if (sess.fromIndex < nextHover && i > sess.fromIndex && i <= nextHover) {
            targetShift = -draggedSlot;
          } else if (sess.fromIndex > nextHover && i >= nextHover && i < sess.fromIndex) {
            targetShift = draggedSlot;
          }
          Animated.spring(getShiftAnim(item.id), {
            toValue: targetShift,
            tension: 260,
            friction: 24,
            useNativeDriver: USE_NATIVE_DRIVER,
          }).start();
        });
      }
    },
    [dragYAnim, getShiftAnim],
  );

  const handleStepDragEnd = useCallback(() => {
    const sess = dragSessionRef.current;
    if (!sess || sess.settling) return;
    sess.settling = true;

    const { fromIndex, hoverIndex: toIndex, heights, tops } = sess;
    let finalDy = 0;
    if (toIndex > fromIndex) {
      for (let i = fromIndex + 1; i <= toIndex; i++) {
        finalDy += heights[i] + STEP_GAP;
      }
    } else if (toIndex < fromIndex) {
      finalDy = tops[toIndex] - tops[fromIndex];
    }

    Animated.parallel([
      Animated.spring(dragYAnim, {
        toValue: finalDy,
        tension: 320,
        friction: 26,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(dragLiftAnim, {
        toValue: 0,
        tension: 320,
        friction: 26,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start(() => {
      pendingDragResetRef.current = true;

      if (fromIndex !== toIndex) {
        setSteps((prev) => {
          if (fromIndex < 0 || fromIndex >= prev.length || toIndex < 0 || toIndex >= prev.length) {
            return prev;
          }
          const copy = [...prev];
          const [moved] = copy.splice(fromIndex, 1);
          copy.splice(toIndex, 0, moved);
          return copy;
        });
      }

      setDraggingId(null);
      setHoverIndex(-1);
    });
  }, [dragLiftAnim, dragYAnim]);

  // Smooth spring 1-tap swap for Up/Down arrows
  const handleMoveByStep = useCallback(
    (id: string, direction: -1 | 1) => {
      if (draggingId || isSwapping) return;
      const list = stepsRef.current;
      const fromIndex = list.findIndex((s) => s.id === id);
      const toIndex = fromIndex + direction;
      if (fromIndex < 0 || toIndex < 0 || toIndex >= list.length) return;

      const movingItem = list[fromIndex];
      const siblingItem = list[toIndex];
      const movingHeight = heightsRef.current[movingItem.id] ?? 138;
      const siblingHeight = heightsRef.current[siblingItem.id] ?? 138;

      setIsSwapping(true);
      if (Platform.OS !== 'web') {
        void Haptics.selectionAsync().catch(() => {});
      }

      const movingDelta = direction > 0 ? siblingHeight + STEP_GAP : -(siblingHeight + STEP_GAP);
      const siblingDelta = direction > 0 ? -(movingHeight + STEP_GAP) : movingHeight + STEP_GAP;

      Animated.parallel([
        Animated.spring(getShiftAnim(movingItem.id), {
          toValue: movingDelta,
          tension: 280,
          friction: 24,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.spring(getShiftAnim(siblingItem.id), {
          toValue: siblingDelta,
          tension: 280,
          friction: 24,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start(() => {
        pendingDragResetRef.current = true;
        setSteps((prev) => {
          if (fromIndex < 0 || toIndex < 0 || toIndex >= prev.length) return prev;
          const copy = [...prev];
          const [moved] = copy.splice(fromIndex, 1);
          copy.splice(toIndex, 0, moved);
          return copy;
        });
        setIsSwapping(false);
      });
    },
    [draggingId, getShiftAnim, isSwapping],
  );

  useEffect(() => {
    if (!existing || hydratedEditIdRef.current === existing.id) return;
    hydratedEditIdRef.current = existing.id;
    setTitle(existing.title);
    setServings(existing.baseServings || 1);
    setPhotoUri(existing.photoUrl || '');
    setIngredientsText(ingredientsToText(existing.ingredients));
    setSteps(
      existing.steps.length > 0
        ? existing.steps.map((s) => makeEditableStep(s.text, s.timerMinutes))
        : [makeEditableStep(''), makeEditableStep('')],
    );
  }, [existing]);

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: true,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setPhotoUri(res.assets[0].uri);
    }
  };

  const updateStep = (stepId: string, patch: Partial<EditableStep>) => {
    setSteps((prev) => prev.map((s) => (s.id === stepId ? { ...s, ...patch } : s)));
  };

  const addStepRow = () => {
    setSteps((prev) => [...prev, makeEditableStep('')]);
  };

  const removeStepRow = (stepId: string) => {
    setSteps((prev) => {
      if (prev.length <= 1) return [makeEditableStep('')];
      return prev.filter((s) => s.id !== stepId);
    });
  };

  const handleConfirmPendingDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.type === 'photo') {
      setPhotoUri('');
    } else if (pendingDelete.type === 'step') {
      removeStepRow(pendingDelete.stepId);
    } else if (pendingDelete.type === 'timer') {
      updateStep(pendingDelete.stepId, { timerOpen: false, timerText: '' });
    }
    setPendingDelete(null);
  };

  const confirmModalCopy = useMemo(() => {
    if (!pendingDelete) return null;
    if (pendingDelete.type === 'photo') {
      return {
        title: lang === 'en' ? 'Remove dish photo?' : 'Hapus foto masakan?',
        message:
          lang === 'en'
            ? 'You can always pick another photo before saving.'
            : 'Nanti kamu tetap bisa pilih foto lain lagi sebelum disimpan.',
        confirmLabel: lang === 'en' ? 'Yes, Remove' : 'Ya, Hapus',
      };
    }
    if (pendingDelete.type === 'timer') {
      return {
        title:
          lang === 'en'
            ? `Remove timer on Step ${pendingDelete.stepNum}?`
            : `Hapus timer Langkah ${pendingDelete.stepNum}?`,
        message:
          lang === 'en'
            ? 'The countdown timer for this step will be removed.'
            : 'Timer hitung mundur untuk langkah ini akan dihilangkan.',
        confirmLabel: lang === 'en' ? 'Yes, Remove' : 'Ya, Hapus',
      };
    }
    const snippet = pendingDelete.preview.trim();
    return {
      title:
        lang === 'en'
          ? `Delete Step ${pendingDelete.stepNum}?`
          : `Hapus Langkah ${pendingDelete.stepNum}?`,
      message: snippet
        ? lang === 'en'
          ? `“${snippet.slice(0, 72)}${snippet.length > 72 ? '…' : ''}” will be removed from this recipe.`
          : `“${snippet.slice(0, 72)}${snippet.length > 72 ? '…' : ''}” bakal dihapus dari langkah resep ini.`
        : lang === 'en'
          ? 'This step card will be removed from the recipe.'
          : 'Kartu langkah ini bakal dihapus dari resep.',
      confirmLabel: lang === 'en' ? 'Yes, Delete' : 'Ya, Hapus',
    };
  }, [lang, pendingDelete]);

  const handleSave = async () => {
    if (saving) return;
    if (!title.trim()) {
      setErrorMsg(t.newRecipe.validationTitle);
      return;
    }

    const parsedSteps: RecipeStep[] = steps
      .map((s) => {
        const cleanedText = s.text.trim();
        const mins = parseInt(s.timerText.replace(/[^0-9]/g, ''), 10);
        return {
          text: cleanedText,
          timerMinutes: s.timerOpen && Number.isFinite(mins) && mins > 0 ? mins : undefined,
        };
      })
      .filter((s) => s.text.length > 0);

    if (parsedSteps.length === 0) {
      setErrorMsg(t.newRecipe.validationSteps);
      return;
    }

    const timerSum = parsedSteps.reduce((acc, s) => acc + (s.timerMinutes ?? 0), 0);
    const cookMinutes = timerSum > 0 ? timerSum + 5 : existing?.cookMinutes ?? 20;
    const parsedIngredients = parseIngredientsText(ingredientsText);

    if (isEditing && existing) {
      setSaving(true);
      const updated = await updateRecipe(existing.id, {
        title,
        cookMinutes,
        baseServings: servings,
        photoUrl: photoUri,
        ingredients: parsedIngredients,
        steps: parsedSteps,
      });
      setSaving(false);
      if (!updated) return;
      showToast(t.newRecipe.updatedToast);
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace(`/recipe/${existing.id}`);
      }
      return;
    }

    setSaving(true);
    const created = await addRecipe({
      title,
      cookMinutes,
      baseServings: servings,
      photoUrl: photoUri,
      ingredients: parsedIngredients,
      steps: parsedSteps,
    });
    setSaving(false);
    if (!created) return; // The store already explained why; keep the form so nothing is retyped
    showToast(t.newRecipe.savedToast);
    router.replace(`/recipe/${created.id}`);
  };

  // Compute comfortable auto-grown height for Ingredients on Web so lines aren't clipped
  const ingredientLines = Math.max(4, ingredientsText.split('\n').length + 1);
  const computedIngredientsHeight =
    Platform.OS === 'web'
      ? Math.min(420, Math.max(124, ingredientLines * 26 + 18))
      : Math.max(124, ingredientsHeight);

  return (
    <SmartKeyboardAvoidingView style={{ flex: 1, backgroundColor: c.ground }}>
      <Stack.Screen
        options={{
          title: isEditing ? t.newRecipe.editScreenTitle : t.newRecipe.screenTitle,
        }}
      />

      <GestureDetector gesture={scrollGesture}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={draggingId === null}
        >
          <View style={styles.container}>
            {/* Hero Card: Full-Bleed Cover Photo + Editorial Title + Subtle Servings Stepper */}
            <FadeSlideIn distance={8} style={[styles.heroCard, { backgroundColor: c.surface }]}>
              <PressScale
                scaleTo={0.985}
                onPress={() => void pickPhoto()}
                style={[styles.coverDrop, { backgroundColor: c.surfaceMuted }]}
              >
                {photoUri ? (
                  <>
                    <FadeInImage source={{ uri: photoUri }} style={styles.coverImg} />
                    <View style={styles.coverActionsRow}>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation?.();
                          setPendingDelete({ type: 'photo' });
                        }}
                        hitSlop={8}
                        style={[styles.changeCoverPill, { position: 'relative', right: 0, bottom: 0 }]}
                      >
                        <Feather name="trash-2" size={13} color="#FCA5A5" />
                        <Text style={styles.changeCoverText}>
                          {lang === 'en' ? 'Remove' : 'Hapus'}
                        </Text>
                      </Pressable>
                      <View style={[styles.changeCoverPill, { position: 'relative', right: 0, bottom: 0 }]}>
                        <Feather name="camera" size={14} color="#FFFFFF" />
                        <Text style={styles.changeCoverText}>{t.newRecipe.photoPicked}</Text>
                      </View>
                    </View>
                  </>
                ) : (
                  <View style={styles.emptyCover}>
                    <View style={[styles.camOrb, { backgroundColor: c.surface }]}>
                      <Feather name="camera" size={22} color={c.wordmarkAccent} />
                    </View>
                    <Text style={[styles.emptyCoverTitle, { color: c.ink, fontSize: fs(15) }]}>
                      {t.newRecipe.photoBtn}
                    </Text>
                    <Text style={[styles.emptyCoverSub, { color: c.inkMuted, fontSize: fs(12) }]}>
                      {lang === 'en' ? 'Optional dish photo' : 'Opsional, biar makin menggugah'}
                    </Text>
                  </View>
                )}
              </PressScale>

              <View style={styles.heroBody}>
                <TextInput
                  value={title}
                  onChangeText={(v) => {
                    setTitle(v);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder={t.newRecipe.titlePlaceholder}
                  placeholderTextColor={c.inkMuted}
                  style={[styles.editorialTitle, { color: c.ink, fontSize: fs(22) }]}
                />

                <View style={[styles.hairline, { backgroundColor: c.surfaceMuted }]} />

                {/* Compact, clean Servings row — zero clutter */}
                <View style={styles.metaRow}>
                  <View style={styles.metaLeft}>
                    <Feather name="users" size={16} color={c.inkMuted} />
                    <Text style={[styles.metaLabel, { color: c.inkMuted, fontSize: fs(14) }]}>
                      {t.newRecipe.servingsLabel}
                    </Text>
                  </View>
                  <View style={[styles.stepper, { backgroundColor: c.ground }]}>
                    <PressScale
                      scaleTo={0.9}
                      onPress={() => setServings((s) => Math.max(1, s - 1))}
                      style={[styles.stepCircle, { backgroundColor: c.surface }]}
                    >
                      <Feather name="minus" size={15} color={c.ink} />
                    </PressScale>
                    <AnimatedNumberPop
                      value={fmt(t.recipes.servingsShort, { n: servings })}
                      style={[styles.stepperVal, { color: c.ink, fontSize: fs(15) }]}
                    />
                    <PressScale
                      scaleTo={0.9}
                      onPress={() => setServings((s) => Math.min(12, s + 1))}
                      style={[styles.stepCircle, { backgroundColor: c.surface }]}
                    >
                      <Feather name="plus" size={15} color={c.ink} />
                    </PressScale>
                  </View>
                </View>
              </View>
            </FadeSlideIn>

            {/* Section: Ingredients (auto-grows cleanly, zero awkward scrollbar clipping) */}
            <FadeSlideIn delay={45} distance={8} style={styles.sectionBlock}>
              <Text style={[styles.sectionLabel, { color: c.inkMuted, fontSize: fs(13) }]}>
                {t.newRecipe.ingredientsLabel}
              </Text>
              <View style={[styles.card, { backgroundColor: c.surface }]}>
                <TextInput
                  value={ingredientsText}
                  onChangeText={setIngredientsText}
                  multiline
                  textAlignVertical="top"
                  onContentSizeChange={(e) => {
                    const nextH = e.nativeEvent.contentSize?.height;
                    if (nextH && nextH > 0) {
                      setIngredientsHeight(Math.min(420, Math.max(124, nextH + 12)));
                    }
                  }}
                  placeholder={t.newRecipe.ingredientsPlaceholder}
                  placeholderTextColor={c.inkMuted}
                  style={[
                    styles.ingredientsArea,
                    { color: c.ink, fontSize: fs(15), minHeight: computedIngredientsHeight },
                  ]}
                />
              </View>
            </FadeSlideIn>

            {/* Section: Steps with Intuitive Header Reorder (↑/↓ + ≡ Geser Drag) & Guarded Delete */}
            <FadeSlideIn delay={90} distance={8} style={styles.sectionBlock}>
              <View style={styles.stepsHeaderRow}>
                <Text style={[styles.sectionLabel, { color: c.inkMuted, fontSize: fs(13) }]}>
                  {t.newRecipe.stepsLabel}
                </Text>
                {steps.length > 1 ? (
                  <Text style={[styles.reorderHintText, { color: c.inkMuted, fontSize: fs(11.5) }]}>
                    {lang === 'en' ? 'Tap ↑↓ or drag to reorder' : 'Pakai ↑↓ atau tahan Geser'}
                  </Text>
                ) : null}
              </View>

              <View style={styles.stepsStack}>
                {steps.map((step, idx) => {
                  const isDragging = draggingId === step.id;
                  const fromIdx = draggingId ? steps.findIndex((s) => s.id === draggingId) : -1;
                  let displayNum = idx + 1;
                  if (draggingId && fromIdx >= 0 && hoverIndex >= 0) {
                    if (isDragging) {
                      displayNum = hoverIndex + 1;
                    } else if (fromIdx < hoverIndex && idx > fromIdx && idx <= hoverIndex) {
                      displayNum = idx;
                    } else if (fromIdx > hoverIndex && idx >= hoverIndex && idx < fromIdx) {
                      displayNum = idx + 2;
                    }
                  }

                  return (
                    <DraggableStepCard
                      key={step.id}
                      step={step}
                      idx={idx}
                      displayNum={displayNum}
                      total={steps.length}
                      isDragging={isDragging}
                      anyDragging={draggingId !== null}
                      isSwapping={isSwapping}
                      scrollGesture={scrollGesture}
                      dragYAnim={dragYAnim}
                      dragLiftAnim={dragLiftAnim}
                      shiftAnim={getShiftAnim(step.id)}
                      onMeasureHeight={handleMeasureStepHeight}
                      onDragStart={handleStepDragStart}
                      onDragMove={handleStepDragMove}
                      onDragEnd={handleStepDragEnd}
                      onMoveByStep={handleMoveByStep}
                      onChangeText={(txt) => {
                        updateStep(step.id, { text: txt });
                        if (errorMsg) setErrorMsg('');
                      }}
                      onRequestRemoveStep={() =>
                        setPendingDelete({
                          type: 'step',
                          stepId: step.id,
                          stepNum: idx + 1,
                          preview: step.text,
                        })
                      }
                      onOpenTimer={() => updateStep(step.id, { timerOpen: true, timerText: '5' })}
                      onChangeTimer={(v) =>
                        updateStep(step.id, { timerText: v.replace(/[^0-9]/g, '') })
                      }
                      onRequestRemoveTimer={() =>
                        setPendingDelete({
                          type: 'timer',
                          stepId: step.id,
                          stepNum: idx + 1,
                        })
                      }
                      placeholder={fmt(t.newRecipe.stepPlaceholder, { n: displayNum })}
                      timerOptionalLabel={t.newRecipe.timerOptionalLabel}
                      lang={lang}
                      fs={fs}
                      c={c}
                    />
                  );
                })}

                <PressScale
                  scaleTo={0.97}
                  onPress={addStepRow}
                  style={[styles.addStepBtn, { backgroundColor: c.surface, borderColor: c.border }]}
                >
                  <Feather name="plus" size={16} color={c.wordmarkAccent} />
                  <Text style={[styles.addStepText, { color: c.wordmarkAccent, fontSize: fs(14) }]}>
                    {t.newRecipe.addStepBtn}
                  </Text>
                </PressScale>
              </View>
            </FadeSlideIn>

            {errorMsg ? (
              <AnimatedShake triggerKey={errorMsg} style={[styles.errorBox, { backgroundColor: c.dangerSoft }]}>
                <Feather name="alert-circle" size={16} color={c.danger} />
                <Text style={[styles.errorText, { color: c.danger, fontSize: fs(13) }]}>{errorMsg}</Text>
              </AnimatedShake>
            ) : null}

            <PressScale
              scaleTo={0.97}
              disabled={saving}
              onPress={() => void handleSave()}
              style={[styles.saveBtn, { backgroundColor: c.primary, opacity: saving ? 0.7 : 1 }]}
            >
              <Feather name="check" size={19} color={c.primaryText} />
              <Text style={[styles.saveBtnText, { color: c.primaryText, fontSize: fs(16) }]}>
                {isEditing ? t.newRecipe.updateBtn : t.newRecipe.saveBtn}
              </Text>
            </PressScale>
          </View>
        </ScrollView>
      </GestureDetector>

      {/* Confirmation Guard Modal for Cover Photo, Recipe Step, and Step Timer Delete */}
      <ConfirmModal
        visible={pendingDelete !== null}
        title={confirmModalCopy?.title ?? ''}
        message={confirmModalCopy?.message ?? ''}
        confirmLabel={confirmModalCopy?.confirmLabel ?? t.recipes.deleteConfirmBtn}
        cancelLabel={t.recipes.deleteCancel}
        onConfirm={handleConfirmPendingDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </SmartKeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 108,
  },
  container: {
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    gap: 18,
  },
  heroCard: {
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  coverDrop: {
    width: '100%',
    height: 176,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverImg: {
    width: '100%',
    height: '100%',
  },
  coverActionsRow: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  changeCoverPill: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(17, 34, 30, 0.78)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  changeCoverText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    fontSize: 12,
  },
  emptyCover: {
    alignItems: 'center',
    gap: 6,
  },
  camOrb: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  emptyCoverTitle: {
    fontFamily: fonts.extrabold,
  },
  emptyCoverSub: {
    fontFamily: fonts.semibold,
  },
  heroBody: {
    padding: 18,
    gap: 14,
  },
  editorialTitle: {
    fontFamily: fonts.extrabold,
    letterSpacing: -0.3,
    paddingVertical: 2,
  },
  hairline: {
    height: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaLabel: {
    fontFamily: fonts.bold,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: 999,
    gap: 10,
  },
  stepCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperVal: {
    fontFamily: fonts.extrabold,
    fontVariant: ['tabular-nums'],
    minWidth: 64,
    textAlign: 'center',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    marginLeft: 6,
  },
  card: {
    borderRadius: 22,
    padding: 16,
    gap: 12,
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  ingredientsArea: {
    fontFamily: fonts.semibold,
    lineHeight: 26,
    paddingVertical: 2,
  },
  stepsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  reorderHintText: {
    fontFamily: fonts.semibold,
    marginRight: 4,
  },
  stepsStack: {
    position: 'relative',
  },
  stepCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#0E241E',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  stepCardDragging: {
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  stepHeaderBarWrap: {
    width: '100%',
  },
  stepHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  stepHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
  },
  stepHeaderTitle: {
    fontFamily: fonts.bold,
  },
  stepHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  dragPillText: {
    fontFamily: fonts.bold,
  },
  stepTrashBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBody: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
  },
  stepInput: {
    width: '100%',
    fontFamily: fonts.semibold,
    lineHeight: 24,
    paddingVertical: 2,
  },
  timerArea: {
    paddingTop: 2,
  },
  addTimerChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  addTimerText: {
    fontFamily: fonts.bold,
  },
  timerActiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  timerInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    minHeight: 38,
    borderRadius: 12,
    borderWidth: 1,
  },
  timerInputUnderline: {
    borderBottomWidth: 1.5,
    minWidth: 30,
    paddingBottom: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerNumInput: {
    fontFamily: fonts.extrabold,
    fontVariant: ['tabular-nums'],
    width: 30,
    textAlign: 'center',
    paddingVertical: 0,
  },
  timerUnit: {
    fontFamily: fonts.semibold,
  },
  qTimerChip: {
    minWidth: 38,
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qTimerText: {
    fontFamily: fonts.bold,
  },
  removeTimerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 999,
  },
  removeTimerText: {
    fontFamily: fonts.extrabold,
  },
  addStepBtn: {
    minHeight: 46,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  addStepText: {
    fontFamily: fonts.extrabold,
  },
  errorBox: {
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    fontFamily: fonts.bold,
    flex: 1,
  },
  saveBtn: {
    minHeight: 54,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnText: {
    fontFamily: fonts.extrabold,
  },
});
