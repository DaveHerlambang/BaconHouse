import * as Haptics from 'expo-haptics';
import { usePathname } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BaconSprite } from '@/components/BaconSprite';
import { useReducedMotion } from '@/components/Motion';
import { useKeyboardVisible } from '@/components/SmartKeyboardAvoidingView';
import type { BaconFrameKey } from '@/data/baconWardrobe';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

const FRAMES: Record<
  'idle' | 'walk' | 'happy' | 'sit' | 'snooze' | 'dragged',
  readonly BaconFrameKey[]
> = {
  idle: ['idle_0', 'idle_1'],
  walk: ['walk_0', 'walk_1', 'walk_2', 'walk_3'],
  happy: ['idle_0', 'happy_0', 'idle_1', 'happy_0'],
  sit: ['sit_0', 'sit_1', 'sit_2', 'sit_1', 'sit_3', 'sit_2', 'sit_1', 'sit_0'],
  snooze: ['snooze_0'],
  dragged: ['drag_0'],
};

// Dialog Bacon: Manado halus (kita, ngana, kita pe, so, jo, to), tanpa "Papa",
// sudah diaudit gaya natural (Humanizer): singkat, langsung, manja/spoiled, bebas klise AI.
const BACON_DIALOG_ID = {
  sit: [
    'Kita so duduk ini. Mana makanannya?',
    'Ngana pegang apa itu? Bagi sadiki jo.',
    'Mama, kita so duduk manis dari tadi.',
    'Jangan cuma lihat, mana kita pe ayam.',
    'Kita so duduk, mana snack-nya.',
    'Sini elus dulu, baru ngana lanjut masak.',
  ],
  earned: [
    'Coin so naik, jatah makan kita naik juga to.',
    'Lumayan. Jangan lupa kita pe bagian.',
  ],
  dragged: [
    'Eh, turun jo. Kita bilang Mama nanti.',
    'Ngana mau bawa kita ke mana ini?',
  ],
  dropped: [
    'Kita pe bulu so berantakan gara-gara ngana.',
    'Awas ngana, kita lapor Mama.',
  ],
  snooze: 'Zzz... jangan baribut.',
};

type BaconMood = keyof typeof FRAMES;

const SPRITE_SIZE = 64;
const TAB_ROUTES = new Set(['/', '/index', '/notes', '/chat', '/gallery']);

function pickOne<T>(arr: readonly T[], index: number): T {
  return arr[index % arr.length];
}

export function BaconPetOverlay() {
  const showBacon = useHouseStore((s) => s.showBacon);
  const baconEvent = useHouseStore((s) => s.baconEvent);
  const equippedBacon = useHouseStore((s) => s.equippedBacon);
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const keyboardVisible = useKeyboardVisible();
  const reducedMotion = useReducedMotion();
  const { theme, fs, lh } = useTheme();
  const c = theme.colors;

  const isTabScreen = TAB_ROUTES.has(pathname);
  const isNoteEditor = pathname.startsWith('/note/');
  const isDesktopSidebarActive = isTabScreen && width >= 960;
  const isDesktopChat = isDesktopSidebarActive && pathname === '/chat';
  const hasMobileFab = !isDesktopSidebarActive && (pathname === '/' || pathname === '/index' || pathname === '/notes' || pathname === '/gallery');
  const hasRealComponentLedge = isTabScreen || isNoteEditor;

  const SIDEBAR_WIDTH = 264;
  const desktopMainWidth = Math.max(320, width - SIDEBAR_WIDTH);
  const desktopChatWidth = Math.min(desktopMainWidth - 32, 960);
  const desktopChatLeft = SIDEBAR_WIDTH + (desktopMainWidth - desktopChatWidth) / 2;

  const dockMaxWidth = isNoteEditor ? 420 : 520;
  const dockOuterPad = isNoteEditor ? 32 : 28;
  const dockWidth = Math.min(Math.max(220, width - dockOuterPad), dockMaxWidth);
  const dockLeft = (width - dockWidth) / 2;

  const ledgeMinX = isDesktopChat
    ? Math.max(SIDEBAR_WIDTH + 16, desktopChatLeft + 24)
    : isDesktopSidebarActive
      ? SIDEBAR_WIDTH + 18
      : Math.max(8, dockLeft + 14);

  // Reserve right clearance on mobile tabs with a bottom-right Thumb-Zone pill FAB so Bacon never overlaps taps (even on 390pt iPhone 13 at +25% text)
  const fabRightReserve = hasMobileFab ? 192 : 14;
  const ledgeMaxX = isDesktopChat
    ? Math.max(ledgeMinX + 40, desktopChatLeft + desktopChatWidth - SPRITE_SIZE - 24)
    : isDesktopSidebarActive
      ? Math.max(ledgeMinX + 40, width - SPRITE_SIZE - 24)
      : Math.max(ledgeMinX + 20, dockLeft + dockWidth - SPRITE_SIZE - fabRightReserve);

  const dragMinX = 8;
  const dragMaxX = Math.max(dragMinX + 20, width - SPRITE_SIZE - 8);

  const bottomPad = Math.max(insets.bottom, 10);
  const baseBottom = isDesktopChat
    ? 96
    : isDesktopSidebarActive
      ? 6
      : isNoteEditor
        ? 62 + bottomPad
        : 64 + bottomPad;
  const maxLift = Math.max(120, height - baseBottom - SPRITE_SIZE - 76);

  const [mood, setMood] = useState<BaconMood>('idle');
  const [frameIdx, setFrameIdx] = useState(0);
  const [facing, setFacing] = useState<1 | -1>(1);
  const [grounded, setGrounded] = useState(true);
  const [landSquash, setLandSquash] = useState(0);
  const [dragTilt, setDragTilt] = useState(0);
  const [bubble, setBubble] = useState<string | null>(null);
  const [bubbleShiftLeft, setBubbleShiftLeft] = useState(false);

  // GPU/direct-transform Animated.Values eliminate 30-60fps React re-renders during walk & fall!
  const initialX = ledgeMinX + 16;
  const animX = useRef(new Animated.Value(initialX)).current;
  const animNegY = useRef(new Animated.Value(0)).current;

  const actorRef = useRef<React.ComponentRef<typeof View>>(null);
  const posXRef = useRef(initialX);
  const liftYRef = useRef(0);
  const groundedRef = useRef(true);
  const moodRef = useRef<BaconMood>(mood);
  moodRef.current = mood;
  const facingRef = useRef<1 | -1>(facing);
  facingRef.current = facing;
  const widthRef = useRef(width);
  widthRef.current = width;

  const ledgeMinXRef = useRef(ledgeMinX);
  ledgeMinXRef.current = ledgeMinX;
  const ledgeMaxXRef = useRef(ledgeMaxX);
  ledgeMaxXRef.current = ledgeMaxX;
  const dragMaxXRef = useRef(dragMaxX);
  dragMaxXRef.current = dragMaxX;
  const maxLiftRef = useRef(maxLift);
  maxLiftRef.current = maxLift;

  const bubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);
  const lineCounterRef = useRef(0);

  const dragActiveRef = useRef(false);
  const dragMovedRef = useRef(false);
  const startClientXRef = useRef(0);
  const startClientYRef = useRef(0);
  const startPosXRef = useRef(0);
  const startLiftYRef = useRef(0);

  const syncCoords = (nextX: number, nextLiftY: number) => {
    posXRef.current = nextX;
    liftYRef.current = nextLiftY;
    animX.setValue(nextX);
    animNegY.setValue(-nextLiftY);
    const nextGrounded = nextLiftY <= 1 && !dragActiveRef.current;
    if (groundedRef.current !== nextGrounded) {
      groundedRef.current = nextGrounded;
      setGrounded(nextGrounded);
    }
  };

  const showBubble = (text: string, ms = 3000) => {
    setBubbleShiftLeft(posXRef.current > widthRef.current * 0.56);
    setBubble(text);
    if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
    bubbleTimerRef.current = setTimeout(() => setBubble(null), ms);
  };

  const stopFalling = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const triggerPoke = () => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    if (trickTimerRef.current) clearTimeout(trickTimerRef.current);

    const line = pickOne(BACON_DIALOG_ID.sit, lineCounterRef.current++);
    setMood('sit');
    setFrameIdx(0);
    showBubble(line, 3200);
    trickTimerRef.current = setTimeout(() => {
      if (moodRef.current === 'sit') setMood('idle');
    }, 1680);
  };

  const startGravityDrop = () => {
    stopFalling();
    const targetX = Math.max(
      ledgeMinXRef.current,
      Math.min(ledgeMaxXRef.current, posXRef.current),
    );
    const startY = liftYRef.current;

    if (startY <= 1 && Math.abs(posXRef.current - targetX) <= 1) {
      syncCoords(targetX, 0);
      setMood('idle');
      return;
    }

    let currentY = startY;
    let currentX = posXRef.current;
    let vy = 160;
    const gravity = 2400;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      vy += gravity * dt;
      currentY = Math.max(0, currentY - vy * dt);

      const clampedTarget = Math.max(
        ledgeMinXRef.current,
        Math.min(ledgeMaxXRef.current, currentX),
      );
      currentX += (clampedTarget - currentX) * Math.min(1, dt * 14);

      if (currentY <= 0.5) {
        rafRef.current = null;
        syncCoords(clampedTarget, 0);
        setMood('idle');
        setFrameIdx(0);
        setLandSquash(1);
        showBubble(pickOne(BACON_DIALOG_ID.dropped, lineCounterRef.current++), 2600);
        setTimeout(() => {
          setLandSquash(0);
          if (!dragActiveRef.current && moodRef.current === 'idle') {
            setMood('walk');
          }
        }, 200);
        return;
      }

      syncCoords(currentX, currentY);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      stopFalling();
      if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
      if (trickTimerRef.current) clearTimeout(trickTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!dragActiveRef.current && liftYRef.current <= 1) {
      const clamped = Math.max(ledgeMinX, Math.min(ledgeMaxX, posXRef.current));
      syncCoords(clamped, 0);
    }
  }, [ledgeMinX, ledgeMaxX]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !showBacon || !hasRealComponentLedge || keyboardVisible) return;
    const node = actorRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== 'function') return;

    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      stopFalling();
      dragActiveRef.current = true;
      dragMovedRef.current = false;
      startClientXRef.current = e.clientX;
      startClientYRef.current = e.clientY;
      startPosXRef.current = posXRef.current;
      startLiftYRef.current = liftYRef.current;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragActiveRef.current) return;
      const dx = e.clientX - startClientXRef.current;
      const dy = e.clientY - startClientYRef.current;
      if (!dragMovedRef.current && Math.hypot(dx, dy) >= 5) {
        dragMovedRef.current = true;
        groundedRef.current = false;
        setGrounded(false);
        setMood('dragged');
        setFrameIdx(0);
        showBubble(pickOne(BACON_DIALOG_ID.dragged, lineCounterRef.current++), 2600);
      }
      if (dragMovedRef.current) {
        const nx = Math.max(dragMinX, Math.min(dragMaxXRef.current, startPosXRef.current + dx));
        const ny = Math.max(0, Math.min(maxLiftRef.current, startLiftYRef.current - dy));
        syncCoords(nx, ny);
        const nextFace: 1 | -1 = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > 4 && facingRef.current !== nextFace) {
          facingRef.current = nextFace;
          setFacing(nextFace);
        }
      }
    };

    const onPointerUp = () => {
      if (!dragActiveRef.current) return;
      const wasDragged = dragMovedRef.current;
      dragActiveRef.current = false;
      dragMovedRef.current = false;
      if (!wasDragged) {
        triggerPoke();
      } else {
        startGravityDrop();
      }
    };

    const onDragStart = (e: DragEvent) => e.preventDefault();

    node.addEventListener('pointerdown', onPointerDown);
    node.addEventListener('dragstart', onDragStart);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    return () => {
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [showBacon, hasRealComponentLedge, keyboardVisible]);

  const lastEventIdRef = useRef(baconEvent.id);
  useEffect(() => {
    if (baconEvent.id === lastEventIdRef.current) return;
    lastEventIdRef.current = baconEvent.id;
    setMood('happy');
    setFrameIdx(0);
    showBubble(
      baconEvent.message || pickOne(BACON_DIALOG_ID.earned, lineCounterRef.current++),
      3200,
    );
    const timer = setTimeout(() => {
      if (moodRef.current === 'happy') setMood('idle');
    }, 1800);
    return () => clearTimeout(timer);
  }, [baconEvent]);

  useEffect(() => {
    if (!showBacon || !hasRealComponentLedge) return;
    if (mood === 'dragged') {
      let step = 0;
      const id = setInterval(() => {
        step += 1;
        setDragTilt(step % 2 === 0 ? 5 : -5);
      }, 170);
      return () => {
        clearInterval(id);
        setDragTilt(0);
      };
    }
    const ms =
      mood === 'walk'
        ? 140
        : mood === 'happy'
          ? 150
          : mood === 'sit'
            ? 210
            : mood === 'idle'
              ? 420
              : 320;
    const id = setInterval(() => {
      const list = FRAMES[moodRef.current];
      setFrameIdx((prev) => (prev + 1) % list.length);
    }, ms);
    return () => clearInterval(id);
  }, [mood, showBacon, hasRealComponentLedge]);

  useEffect(() => {
    if (!showBacon || !hasRealComponentLedge || reducedMotion) return;
    let stateTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNext = () => {
      const delay = 2800 + Math.floor(Math.random() * 3400);
      stateTimer = setTimeout(() => {
        if (
          !dragActiveRef.current &&
          liftYRef.current === 0 &&
          moodRef.current !== 'dragged' &&
          moodRef.current !== 'happy' &&
          moodRef.current !== 'sit'
        ) {
          const r = Math.random();
          if (r < 0.58) {
            setMood('walk');
            if (Math.random() < 0.35) {
              setFacing((f) => {
                const nf = f === 1 ? -1 : 1;
                facingRef.current = nf;
                return nf;
              });
            }
          } else if (r < 0.86) {
            setMood('idle');
          } else {
            setMood('snooze');
            if (Math.random() < 0.45) {
              showBubble(BACON_DIALOG_ID.snooze, 2600);
            }
          }
        }
        scheduleNext();
      }, delay);
    };
    scheduleNext();
    return () => {
      if (stateTimer) clearTimeout(stateTimer);
    };
  }, [showBacon, hasRealComponentLedge, reducedMotion]);

  // Smooth horizontal patrol driven directly via Animated.Value (zero React re-renders per tick!)
  useEffect(() => {
    if (!showBacon || !hasRealComponentLedge || mood !== 'walk') return;
    const id = setInterval(() => {
      if (dragActiveRef.current || liftYRef.current > 0) return;
      const speed = 2.2;
      let next = posXRef.current + facingRef.current * speed;
      if (next <= ledgeMinXRef.current) {
        next = ledgeMinXRef.current;
        facingRef.current = 1;
        setFacing(1);
      } else if (next >= ledgeMaxXRef.current) {
        next = ledgeMaxXRef.current;
        facingRef.current = -1;
        setFacing(-1);
      }
      posXRef.current = next;
      animX.setValue(next);
    }, 36);
    return () => clearInterval(id);
  }, [mood, showBacon, hasRealComponentLedge, animX]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => Platform.OS !== 'web',
      onMoveShouldSetPanResponder: () => Platform.OS !== 'web',
      onPanResponderGrant: () => {
        stopFalling();
        dragActiveRef.current = true;
        dragMovedRef.current = false;
        startPosXRef.current = posXRef.current;
        startLiftYRef.current = liftYRef.current;
      },
      onPanResponderMove: (_, g) => {
        if (!dragMovedRef.current && Math.hypot(g.dx, g.dy) >= 6) {
          dragMovedRef.current = true;
          groundedRef.current = false;
          setGrounded(false);
          setMood('dragged');
          setFrameIdx(0);
          showBubble(pickOne(BACON_DIALOG_ID.dragged, lineCounterRef.current++), 2600);
        }
        if (dragMovedRef.current) {
          const nx = Math.max(
            dragMinX,
            Math.min(dragMaxXRef.current, startPosXRef.current + g.dx),
          );
          const ny = Math.max(
            0,
            Math.min(maxLiftRef.current, startLiftYRef.current - g.dy),
          );
          syncCoords(nx, ny);
          const nextFace: 1 | -1 = g.dx >= 0 ? 1 : -1;
          if (Math.abs(g.dx) > 4 && facingRef.current !== nextFace) {
            facingRef.current = nextFace;
            setFacing(nextFace);
          }
        }
      },
      onPanResponderRelease: () => {
        const wasDragged = dragMovedRef.current;
        dragActiveRef.current = false;
        dragMovedRef.current = false;
        if (!wasDragged) {
          triggerPoke();
        } else {
          startGravityDrop();
        }
      },
      onPanResponderTerminate: () => {
        dragActiveRef.current = false;
        dragMovedRef.current = false;
        startGravityDrop();
      },
    }),
  ).current;

  if (!showBacon || !hasRealComponentLedge || keyboardVisible) return null;

  const list = FRAMES[mood];
  const currentFrame = list[frameIdx % list.length];

  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <Animated.View
        style={[
          styles.actorWrap,
          {
            bottom: baseBottom,
            transform: [{ translateX: animX }, { translateY: animNegY }],
          },
        ]}
      >
        <View
          ref={actorRef}
          style={[
            styles.actorHitBox,
            Platform.OS === 'web'
              ? ({
                  cursor: mood === 'dragged' ? 'grabbing' : 'grab',
                  userSelect: 'none',
                  touchAction: 'none',
                } as object)
              : undefined,
          ]}
          {...panResponder.panHandlers}
        >
          {bubble ? (
            <View
              pointerEvents="none"
              style={[
                styles.bubble,
                {
                  backgroundColor: c.surface,
                  borderColor: c.border,
                  left: bubbleShiftLeft ? -144 : 0,
                },
              ]}
            >
              <Text
                style={[styles.bubbleText, { color: c.ink, fontSize: fs(12), lineHeight: lh(17) }]}
                numberOfLines={3}
              >
                {bubble}
              </Text>
            </View>
          ) : null}

          {grounded && mood !== 'dragged' ? (
            <View pointerEvents="none" style={styles.groundShadow} />
          ) : null}

          <View
            pointerEvents="none"
            style={{
              transform: [
                { scaleX: facing * (landSquash ? 1.12 : 1) },
                { scaleY: landSquash ? 0.88 : 1 },
                { translateY: landSquash ? 4 : 0 },
                { rotate: mood === 'dragged' ? `${dragTilt}deg` : '0deg' },
              ],
            }}
          >
            <BaconSprite frame={currentFrame} equipped={equippedBacon} size={SPRITE_SIZE} />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 60,
  },
  actorWrap: {
    position: 'absolute',
    left: 0,
    width: SPRITE_SIZE,
    height: SPRITE_SIZE,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  actorHitBox: {
    width: 50,
    height: 48,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'visible',
  },
  groundShadow: {
    position: 'absolute',
    bottom: 1,
    width: 38,
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(17, 34, 30, 0.18)',
  },
  bubble: {
    position: 'absolute',
    bottom: SPRITE_SIZE + 4,
    width: 210,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  bubbleText: {
    fontFamily: fonts.bold,
    lineHeight: 16,
  },
});
