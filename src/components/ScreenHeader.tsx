import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale } from '@/components/Motion';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

interface ScreenHeaderProps {
  options: {
    title?: string;
    headerRight?: (props: { tintColor?: string; canGoBack?: boolean }) => React.ReactNode;
  };
}

/**
 * Custom 100% solid header replacing native UINavigationBar so iOS 26/27 Liquid Glass
 * never wraps or distorts the back button, and Web direct-refresh always has a working Back action.
 */
export function ScreenHeader({ options }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const { theme, fs } = useTheme();
  const { t } = useT();
  const c = theme.colors;

  const title = options.title ?? '';
  const rightNode = options.headerRight?.({ tintColor: c.ink, canGoBack: true });
  const hasRight = Boolean(rightNode);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <View
      style={[
        styles.outer,
        {
          backgroundColor: c.ground,
          paddingTop: Math.max(insets.top, 10) + 4,
        },
      ]}
    >
      <View style={styles.bar}>
        <PressScale
          scaleTo={0.91}
          hitSlop={10}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel={t.recipes.detailBack}
          style={[
            styles.backBtn,
            {
              backgroundColor: c.surface,
              borderColor: c.border,
            },
          ]}
        >
          <Feather name="chevron-left" size={22} color={c.ink} />
        </PressScale>

        <Text
          numberOfLines={1}
          style={[
            styles.title,
            hasRight ? styles.titleLeft : styles.titleCentered,
            { color: c.ink, fontSize: Math.min(fs(18), 21) },
          ]}
        >
          {title}
        </Text>

        {hasRight ? (
          <View style={styles.rightWrap}>{rightNode}</View>
        ) : (
          <View style={styles.balanceSpacer} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
    paddingBottom: 6,
    paddingHorizontal: 16,
  },
  bar: {
    width: '100%',
    maxWidth: 680,
    minHeight: 44,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E241E',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  title: {
    flex: 1,
    fontFamily: fonts.extrabold,
  },
  titleCentered: {
    textAlign: 'center',
  },
  titleLeft: {
    textAlign: 'left',
    marginLeft: 4,
  },
  rightWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  balanceSpacer: {
    width: 44,
    height: 44,
  },
});
