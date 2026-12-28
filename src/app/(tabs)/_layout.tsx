import { Feather } from '@expo/vector-icons';
import { router, Tabs, usePathname } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/AppHeader';
import { BaconSprite } from '@/components/BaconSprite';
import { BrandMark, BrandWordmark } from '@/components/BrandMark';
import {
  AnimatedNumberPop,
  PressScale,
  USE_NATIVE_DRIVER,
  useReducedMotion,
} from '@/components/Motion';
import { PixelCoinIcon } from '@/components/PixelCoinIcon';
import { useKeyboardVisible } from '@/components/SmartKeyboardAvoidingView';
import { APP_NAME, APP_VERSION } from '@/constants/appInfo';
import { useT } from '@/i18n';
import { useHouseStore } from '@/store/useHouseStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

type CustomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const TAB_ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  index: 'book-open',
  notes: 'file-text',
  chat: 'message-circle',
  gallery: 'grid',
};

const DESKTOP_BREAKPOINT = 960;

function DesktopSidebar() {
  const pathname = usePathname();
  const { theme, fs } = useTheme();
  const { t, lang } = useT();
  const c = theme.colors;

  const members = useHouseStore((s) => s.members);
  const activeMemberId = useHouseStore((s) => s.activeMemberId);
  const authEmail = useHouseStore((s) => s.authEmail);
  const equippedBacon = useHouseStore((s) => s.equippedBacon);
  const recipeCount = useHouseStore((s) => s.recipes.length);
  const noteCount = useHouseStore((s) => s.notes.length);
  const galleryCount = useHouseStore((s) => s.gallery.length);

  const activeMember = members.find((m) => m.id === activeMemberId) ?? members[0];
  const displayName = activeMember?.name ?? (authEmail.split('@')[0] || 'Keluarga');
  const displayPoints = activeMember?.points ?? 0;

  const navItems: Array<{
    key: 'index' | 'notes' | 'chat' | 'gallery';
    label: string;
    icon: keyof typeof Feather.glyphMap;
    href: '/(tabs)' | '/(tabs)/notes' | '/(tabs)/chat' | '/(tabs)/gallery';
    badge?: number;
  }> = [
    { key: 'index', label: t.tabs.recipes, icon: 'book-open', href: '/(tabs)', badge: recipeCount },
    { key: 'notes', label: t.tabs.notes, icon: 'file-text', href: '/(tabs)/notes', badge: noteCount },
    { key: 'chat', label: t.tabs.chat, icon: 'message-circle', href: '/(tabs)/chat' },
    {
      key: 'gallery',
      label: t.tabs.gallery,
      icon: 'grid',
      href: '/(tabs)/gallery',
      badge: galleryCount,
    },
  ];

  const activeKey =
    pathname === '/notes'
      ? 'notes'
      : pathname === '/chat'
        ? 'chat'
        : pathname === '/gallery'
          ? 'gallery'
          : 'index';

  return (
    <View style={[styles.sidebar, { backgroundColor: c.surface, borderRightColor: c.border }]}>
      {/* Brand + Logged-in Member */}
      <View style={styles.sidebarTop}>
        <View style={styles.sidebarBrand}>
          <BrandMark size={40} />
          <View style={{ flex: 1 }}>
            <BrandWordmark fontSize={fs(19)} />
            <View style={styles.sidebarMemberLine}>
              <View style={[styles.memberDot, { backgroundColor: c.ready }]} />
              <Text
                style={[styles.sidebarMemberName, { color: c.inkMuted, fontSize: fs(12) }]}
                numberOfLines={1}
              >
                {displayName}
              </Text>
            </View>
          </View>
        </View>

        {/* Member Strip */}
        {members.length > 0 ? (
          <View style={[styles.familyStrip, { backgroundColor: c.ground, borderColor: c.border }]}>
            <View style={styles.familyAvatars}>
              {members.map((m, idx) => (
                <View
                  key={m.id}
                  style={[
                    styles.miniAvatar,
                    {
                      backgroundColor: m.color,
                      borderColor: c.ground,
                      marginLeft: idx === 0 ? 0 : -6,
                    },
                  ]}
                >
                  {m.avatarUrl ? (
                    <Image source={{ uri: m.avatarUrl }} style={styles.miniAvatarImg} />
                  ) : (
                    <Text style={styles.miniAvatarText}>{m.initial}</Text>
                  )}
                </View>
              ))}
            </View>
            <Text style={[styles.familyCount, { color: c.inkMuted, fontSize: fs(11.5) }]}>
              {lang === 'en'
                ? `${members.length} family members`
                : `${members.length} anggota rumah`}
            </Text>
          </View>
        ) : null}

        {/* Primary Vertical Navigation */}
        <View style={styles.navList}>
          {navItems.map((item) => {
            const focused = activeKey === item.key;
            return (
              <PressScale
                key={item.key}
                scaleTo={0.97}
                accessibilityRole="tab"
                accessibilityState={focused ? { selected: true } : {}}
                onPress={() => router.replace(item.href)}
                style={[
                  styles.navItem,
                  {
                    backgroundColor: focused ? c.headerBg : 'transparent',
                  },
                ]}
              >
                <Feather
                  name={item.icon}
                  size={18}
                  color={focused ? c.headerText : c.inkMuted}
                />
                <Text
                  style={[
                    styles.navLabel,
                    {
                      color: focused ? c.headerText : c.ink,
                      fontSize: fs(14.5),
                    },
                  ]}
                >
                  {item.label}
                </Text>
                {typeof item.badge === 'number' && item.badge > 0 ? (
                  <View
                    style={[
                      styles.navBadge,
                      {
                        backgroundColor: focused ? 'rgba(255,255,255,0.2)' : c.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.navBadgeText,
                        { color: focused ? c.headerText : c.inkMuted },
                      ]}
                    >
                      {item.badge}
                    </Text>
                  </View>
                ) : null}
              </PressScale>
            );
          })}

          <View style={[styles.navDivider, { backgroundColor: c.border }]} />

          {/* Option B Dedicated Bacon Shop Menu Entry */}
          <PressScale
            scaleTo={0.97}
            accessibilityRole="button"
            accessibilityLabel={t.header.pointsA11y}
            onPress={() => router.push('/rewards')}
            style={[
              styles.navShopHighlight,
              {
                backgroundColor: c.pointsSoft,
                borderColor: c.pointsBorder,
              },
            ]}
          >
            <View style={styles.navShopSpriteWrap}>
              <BaconSprite frame="idle_0" equipped={equippedBacon} size={26} />
            </View>
            <Text
              style={[
                styles.navLabel,
                {
                  color: c.points,
                  fontSize: fs(14.5),
                },
              ]}
              numberOfLines={1}
            >
              {t.tabs.shopFull}
            </Text>
            <View
              style={[
                styles.navShopCoinPill,
                { backgroundColor: c.surface, borderColor: c.pointsBorder },
              ]}
            >
              <PixelCoinIcon size={13} />
              <AnimatedNumberPop
                value={displayPoints}
                style={[styles.navShopCoinText, { color: c.points }]}
              />
            </View>
          </PressScale>
        </View>
      </View>

      {/* Bottom Settings Entry (Roaming BaconPetOverlay walks freely on Desktop too!) */}
      <View style={styles.sidebarBottom}>
        <PressScale
          scaleTo={0.97}
          onPress={() => router.push('/settings')}
          style={[styles.settingsNavBtn, { backgroundColor: c.ground, borderColor: c.border }]}
        >
          <Feather name="settings" size={17} color={c.inkMuted} />
          <Text style={[styles.settingsNavText, { color: c.ink, fontSize: fs(14) }]}>
            {t.settings.title}
          </Text>
          <Text style={[styles.sidebarVer, { color: c.inkMuted }]}>v{APP_VERSION}</Text>
        </PressScale>
      </View>
    </View>
  );
}

function ModernTabBar({ state, descriptors }: CustomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { theme, fs } = useTheme();
  const { t } = useT();
  const reduced = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const equippedBacon = useHouseStore((s) => s.equippedBacon);
  const c = theme.colors;

  const [innerWidth, setInnerWidth] = useState(0);
  const pillX = useRef(new Animated.Value(0)).current;
  const initializedRef = useRef(false);

  // Option B: 2 left tabs + Center Spotlight Bacon Shop + 2 right tabs = 5 equal visual slots
  const visualSlotCount = state.routes.length + 1;
  const tabGap = 4;
  const slotWidth =
    innerWidth > 0 ? (innerWidth - tabGap * (visualSlotCount - 1)) / visualSlotCount : 0;

  // Routes 0,1 stay at visual slots 0,1; Routes 2,3 shift to visual slots 3,4 (slot 2 is Bacon Shop)
  const activeVisualIndex = state.index >= 2 ? state.index + 1 : state.index;

  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = activeVisualIndex * (slotWidth + tabGap);
    if (!initializedRef.current || reduced) {
      initializedRef.current = true;
      pillX.setValue(targetX);
      return;
    }
    Animated.spring(pillX, {
      toValue: targetX,
      speed: 24,
      bounciness: 2,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [activeVisualIndex, slotWidth, reduced, pillX]);

  if (keyboardVisible) {
    return null;
  }

  const renderRouteTab = (route: (typeof state.routes)[number], index: number) => {
    const descriptor = descriptors[route.key];
    const { options } = descriptor;
    const label =
      typeof options.title === 'string' && options.title.length > 0 ? options.title : route.name;
    const isFocused = state.index === index;
    const iconName = TAB_ICONS[route.name] ?? 'circle';

    const onPress = () => {
      if (!isFocused) {
        descriptor.navigation.navigate(route.name, route.params);
      }
    };

    return (
      <PressScale
        key={route.key}
        scaleTo={0.94}
        outerStyle={{ flex: 1, zIndex: 2 }}
        accessibilityRole="tab"
        accessibilityState={isFocused ? { selected: true } : {}}
        accessibilityLabel={label}
        onPress={onPress}
        style={[
          styles.tabItem,
          slotWidth === 0 && isFocused ? { backgroundColor: c.headerBg } : undefined,
        ]}
      >
        <Feather name={iconName} size={18} color={isFocused ? c.headerText : c.inkMuted} />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[
            styles.tabLabel,
            {
              color: isFocused ? c.headerText : c.inkMuted,
              fontSize: Math.min(fs(11), 13),
            },
          ]}
        >
          {label}
        </Text>
      </PressScale>
    );
  };

  const leftRoutes = state.routes.slice(0, 2);
  const rightRoutes = state.routes.slice(2);

  return (
    <View
      style={[
        styles.dockOuter,
        {
          backgroundColor: c.ground,
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      <View
        style={[
          styles.dockPill,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
          },
        ]}
      >
        <View
          style={styles.dockInner}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && Math.abs(w - innerWidth) > 0.5) {
              setInnerWidth(w);
            }
          }}
        >
          {slotWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.activePillBg,
                {
                  width: slotWidth,
                  backgroundColor: c.headerBg,
                  transform: [{ translateX: pillX }],
                },
              ]}
            />
          ) : null}

          {leftRoutes.map((route, i) => renderRouteTab(route, i))}

          {/* Option B Center Spotlight: Bacon Shop Medallion */}
          <PressScale
            scaleTo={0.93}
            outerStyle={{ flex: 1, zIndex: 3 }}
            accessibilityRole="button"
            accessibilityLabel={t.header.pointsA11y}
            onPress={() => router.push('/rewards')}
            style={[
              styles.centerShopBtn,
              {
                backgroundColor: c.pointsSoft,
                borderColor: c.pointsBorder,
              },
            ]}
          >
            <View style={styles.centerShopSpriteWrap}>
              <BaconSprite frame="idle_0" equipped={equippedBacon} size={28} />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={[
                styles.centerShopLabel,
                {
                  color: c.points,
                  fontSize: Math.min(fs(11), 13),
                },
              ]}
            >
              {t.tabs.shop}
            </Text>
          </PressScale>

          {rightRoutes.map((route, i) => renderRouteTab(route, i + 2))}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= DESKTOP_BREAKPOINT;
  const { theme } = useTheme();
  const { t } = useT();
  const c = theme.colors;

  return (
    <View
      style={[
        { flex: 1, backgroundColor: c.ground },
        isDesktop ? { flexDirection: 'row' } : undefined,
      ]}
    >
      {isDesktop ? <DesktopSidebar /> : <AppHeader />}
      <View style={{ flex: 1, backgroundColor: c.ground }}>
        <Tabs
          tabBar={(props) => (isDesktop ? null : <ModernTabBar {...props} />)}
          screenOptions={{
            headerShown: false,
            sceneStyle: { backgroundColor: c.ground },
          }}
        >
          <Tabs.Screen name="index" options={{ title: t.tabs.recipes }} />
          <Tabs.Screen name="notes" options={{ title: t.tabs.notes }} />
          <Tabs.Screen name="chat" options={{ title: t.tabs.chat }} />
          <Tabs.Screen name="gallery" options={{ title: t.tabs.gallery }} />
        </Tabs>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 264,
    borderRightWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 20,
    justifyContent: 'space-between',
    gap: 16,
  },
  sidebarTop: {
    gap: 16,
  },
  sidebarBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 4,
  },
  sidebarMemberLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  memberDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sidebarMemberName: {
    fontFamily: fonts.bold,
  },
  familyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  familyAvatars: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  miniAvatarImg: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  miniAvatarText: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
    fontSize: 10,
  },
  familyCount: {
    fontFamily: fonts.bold,
  },
  navList: {
    gap: 5,
  },
  navItem: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  navLabel: {
    flex: 1,
    fontFamily: fonts.extrabold,
  },
  navBadge: {
    minWidth: 24,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBadgeText: {
    fontFamily: fonts.extrabold,
    fontSize: 11,
  },
  navDivider: {
    height: 1,
    marginVertical: 4,
    marginHorizontal: 4,
  },
  navShopHighlight: {
    minHeight: 48,
    paddingHorizontal: 11,
    borderRadius: 15,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  navShopSpriteWrap: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navShopCoinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  navShopCoinText: {
    fontFamily: fonts.extrabold,
    fontSize: 11.5,
  },
  sidebarBottom: {
    gap: 10,
  },
  baconCorner: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    gap: 8,
    alignItems: 'center',
  },
  cornerBubble: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    width: '100%',
  },
  cornerBubbleText: {
    fontFamily: fonts.bold,
    textAlign: 'center',
    lineHeight: 15,
  },
  cornerStage: {
    width: '100%',
    height: 86,
    alignItems: 'center',
    justifyContent: 'flex-end',
    position: 'relative',
  },
  cornerRug: {
    position: 'absolute',
    bottom: 2,
    width: 96,
    height: 16,
    borderRadius: 999,
  },
  coinShopBtn: {
    width: '100%',
    minHeight: 40,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  coinLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  coinVal: {
    fontFamily: fonts.extrabold,
  },
  coinUnit: {
    fontFamily: fonts.bold,
  },
  shopLinkText: {
    fontFamily: fonts.extrabold,
  },
  settingsNavBtn: {
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  settingsNavText: {
    flex: 1,
    fontFamily: fonts.bold,
  },
  sidebarVer: {
    fontFamily: fonts.bold,
    fontSize: 11,
    opacity: 0.72,
  },
  dockOuter: {
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  dockPill: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    padding: 5,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#0F1F1B',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  dockInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    position: 'relative',
  },
  activePillBg: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 15,
    zIndex: 1,
  },
  tabItem: {
    minHeight: 54,
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontFamily: fonts.extrabold,
    lineHeight: 15,
    includeFontPadding: false,
  },
  centerShopBtn: {
    minHeight: 54,
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  centerShopSpriteWrap: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  centerShopLabel: {
    fontFamily: fonts.extrabold,
    lineHeight: 14,
    includeFontPadding: false,
  },
});
