import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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

const QUICK_TIMERS = [3, 5, 10, 15];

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
  const [steps, setSteps] = useState<EditableStep[]>(
    existing && existing.steps.length > 0
      ? existing.steps.map((s) => makeEditableStep(s.text, s.timerMinutes))
      : [makeEditableStep(''), makeEditableStep('')],
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const hydratedEditIdRef = useRef<string | null>(existing?.id ?? null);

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
    showToast(t.newRecipe.savedToast);
    router.replace(`/recipe/${created.id}`);
  };

  return (
    <SmartKeyboardAvoidingView style={{ flex: 1, backgroundColor: c.ground }}>
      <Stack.Screen
        options={{
          title: isEditing ? t.newRecipe.editScreenTitle : t.newRecipe.screenTitle,
        }}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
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
                        setPhotoUri('');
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

          {/* Section: Ingredients */}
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
                placeholder={t.newRecipe.ingredientsPlaceholder}
                placeholderTextColor={c.inkMuted}
                style={[styles.ingredientsArea, { color: c.ink, fontSize: fs(15) }]}
              />
            </View>
          </FadeSlideIn>

          {/* Section: Steps with Clean Toggleable Timer */}
          <FadeSlideIn delay={90} distance={8} style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: c.inkMuted, fontSize: fs(13) }]}>
              {t.newRecipe.stepsLabel}
            </Text>

            <View style={[styles.card, { backgroundColor: c.surface }]}>
              {steps.map((step, idx) => (
                <React.Fragment key={step.id}>
                  {idx > 0 ? <View style={[styles.stepDivider, { backgroundColor: c.surfaceMuted }]} /> : null}
                  <View style={styles.stepItem}>
                    <View style={styles.stepTopRow}>
                      <View style={[styles.stepBadge, { backgroundColor: c.headerBg }]}>
                        <Text style={styles.stepBadgeText}>{idx + 1}</Text>
                      </View>
                      <TextInput
                        value={step.text}
                        onChangeText={(txt) => {
                          updateStep(step.id, { text: txt });
                          if (errorMsg) setErrorMsg('');
                        }}
                        multiline
                        placeholder={fmt(t.newRecipe.stepPlaceholder, { n: idx + 1 })}
                        placeholderTextColor={c.inkMuted}
                        style={[styles.stepInput, { color: c.ink, fontSize: fs(15) }]}
                      />
                      {steps.length > 1 ? (
                        <Pressable onPress={() => removeStepRow(step.id)} hitSlop={8} style={styles.stepDelBtn}>
                          <Feather name="x" size={16} color={c.inkMuted} />
                        </Pressable>
                      ) : null}
                    </View>

                    {/* Clean Toggleable Timer Chip */}
                    <View style={styles.timerArea}>
                      {!step.timerOpen ? (
                        <PressScale
                          scaleTo={0.95}
                          onPress={() => updateStep(step.id, { timerOpen: true, timerText: '5' })}
                          style={[styles.addTimerChip, { backgroundColor: c.ground }]}
                        >
                          <Feather name="clock" size={13} color={c.inkMuted} />
                          <Text style={[styles.addTimerText, { color: c.inkMuted, fontSize: fs(12) }]}>
                            + {t.newRecipe.timerOptionalLabel}
                          </Text>
                        </PressScale>
                      ) : (
                        <FadeSlideIn distance={5} duration={180} style={styles.timerActiveRow}>
                          <View style={[styles.timerInputBox, { backgroundColor: c.pointsSoft }]}>
                            <Feather name="clock" size={13} color={c.points} />
                            <TextInput
                              value={step.timerText}
                              onChangeText={(v) =>
                                updateStep(step.id, { timerText: v.replace(/[^0-9]/g, '') })
                              }
                              keyboardType="number-pad"
                              placeholder="5"
                              placeholderTextColor={c.inkMuted}
                              style={[styles.timerNumInput, { color: c.points, fontSize: fs(13) }]}
                            />
                            <Text style={[styles.timerUnit, { color: c.points, fontSize: fs(12) }]}>
                              mnt
                            </Text>
                          </View>

                          {QUICK_TIMERS.map((m) => {
                            const active = step.timerText === String(m);
                            return (
                              <PressScale
                                key={m}
                                scaleTo={0.93}
                                onPress={() => updateStep(step.id, { timerText: String(m) })}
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
                                  {m}m
                                </Text>
                              </PressScale>
                            );
                          })}

                          <Pressable
                            onPress={() => updateStep(step.id, { timerOpen: false, timerText: '' })}
                            hitSlop={8}
                            style={styles.clearTimerBtn}
                          >
                            <Feather name="x" size={14} color={c.inkMuted} />
                          </Pressable>
                        </FadeSlideIn>
                      )}
                    </View>
                  </View>
                </React.Fragment>
              ))}

              <PressScale
                scaleTo={0.97}
                onPress={addStepRow}
                style={[styles.addStepBtn, { backgroundColor: c.ground }]}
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
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperVal: {
    fontFamily: fonts.extrabold,
    minWidth: 60,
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
    minHeight: 112,
    fontFamily: fonts.semibold,
    lineHeight: 25,
    paddingVertical: 2,
  },
  stepDivider: {
    height: 1,
    marginLeft: 36,
  },
  stepItem: {
    gap: 8,
    paddingVertical: 2,
  },
  stepTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  stepBadgeText: {
    color: '#FFFFFF',
    fontFamily: fonts.extrabold,
    fontSize: 12,
  },
  stepInput: {
    flex: 1,
    minHeight: 34,
    fontFamily: fonts.semibold,
    lineHeight: 23,
    paddingVertical: 3,
  },
  stepDelBtn: {
    padding: 6,
  },
  timerArea: {
    paddingLeft: 36,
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
    gap: 5,
    paddingHorizontal: 10,
    minHeight: 32,
    borderRadius: 999,
  },
  timerNumInput: {
    fontFamily: fonts.extrabold,
    width: 28,
    textAlign: 'center',
    paddingVertical: 2,
  },
  timerUnit: {
    fontFamily: fonts.bold,
  },
  qTimerChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  qTimerText: {
    fontFamily: fonts.extrabold,
  },
  clearTimerBtn: {
    padding: 6,
  },
  addStepBtn: {
    minHeight: 44,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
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
