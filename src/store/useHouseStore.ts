import type { RealtimeChannel } from '@supabase/supabase-js';
import { File as ExpoFile } from 'expo-file-system';
import { Platform } from 'react-native';
import { create } from 'zustand';
import {
  type BaconSlot,
  type EquippedBacon,
  getAccessoryById,
} from '@/data/baconWardrobe';
import { HOUSEHOLD_CODE, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { kvDelete, kvGet, kvSet } from '@/platform/kvStorage';
import { webrtcBridge, type WebRTCStatus } from '@/platform/webrtc';
import { resolveScalableIngredient } from '@/utils/ingredientParser';
import type {
  ActiveCall,
  AppearanceMode,
  BaconEvent,
  ChatMessage,
  ChatReplyRef,
  FamilyNote,
  GalleryPhoto,
  LanguageMode,
  Member,
  Recipe,
  RecipeIngredient,
  RecipeStep,
  RichBlock,
  ThemeId,
} from '@/types/models';

const STORAGE_KEY = 'baconhouse_prefs_v2';
const LEGACY_STORAGE_KEY = 'baconhouse_state_v1';
const INTERNAL_AUTH_DOMAIN = 'baconhouse.app';
const STORAGE_BUCKET = 'family-gallery';
const STORAGE_REF_PREFIX = `storage:${STORAGE_BUCKET}/`;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MEMBER_COLORS = ['#14453D', '#9A5708', '#1B3B5F', '#C2410C'];

export type CoinAction =
  | 'new_recipe'
  | 'gallery_photo'
  | 'new_note'
  | 'finish_cook'
  | 'daily_chat'
  | 'recipe_tip'
  | 'gallery_comment';

const DAILY_ACTION_CAPS: Record<CoinAction, number> = {
  new_recipe: 5,
  gallery_photo: 5,
  new_note: 5,
  finish_cook: 2,
  daily_chat: 1,
  recipe_tip: 3,
  gallery_comment: 3,
};

let dbRealtimeChannel: RealtimeChannel | null = null;
let realtimeSyncTimer: ReturnType<typeof setTimeout> | null = null;
// Syncs can overlap and chat polls every 10s, so an outage is announced once until a sync succeeds
let outageAnnounced = false;

// Cache signed URLs for 90 minutes (out of 120-min TTL) so realtime syncs never flicker images
const SIGNED_URL_TTL_SEC = 7200;
const SIGNED_URL_CACHE_MS = 90 * 60 * 1000;
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

function toAuthEmail(usernameOrEmail: string): string {
  const clean = usernameOrEmail.trim().toLowerCase().replace(/^@/, '');
  return clean.includes('@') ? clean : `${clean}@${INTERNAL_AUTH_DOMAIN}`;
}

function toDisplayUsername(emailOrUsername: string): string {
  const clean = emailOrUsername.trim().toLowerCase();
  return clean.includes('@') ? clean.split('@')[0] : clean;
}

function isUuid(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

/**
 * Extracts the bucket-relative object path from either:
 * - `storage:family-gallery/<path>`
 * - `https://<ref>.supabase.co/storage/v1/object/public/family-gallery/<path>`
 * - `https://<ref>.supabase.co/storage/v1/object/sign/family-gallery/<path>?token=...`
 */
function extractStorageObjectPath(refOrUrl?: string | null): string | null {
  if (!refOrUrl) return null;
  const trimmed = refOrUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(STORAGE_REF_PREFIX)) {
    return trimmed.slice(STORAGE_REF_PREFIX.length) || null;
  }
  const markers = [
    `/storage/v1/object/public/${STORAGE_BUCKET}/`,
    `/storage/v1/object/sign/${STORAGE_BUCKET}/`,
    `/storage/v1/object/authenticated/${STORAGE_BUCKET}/`,
  ];
  for (const marker of markers) {
    const idx = trimmed.indexOf(marker);
    if (idx !== -1) {
      const tail = trimmed.slice(idx + marker.length).split('?')[0];
      return tail ? decodeURIComponent(tail) : null;
    }
  }
  return null;
}

async function resolveStorageDisplayUrls(refs: Array<string | undefined | null>): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!supabase) return result;

  const now = Date.now();
  const toSign: string[] = [];
  const seenPaths = new Set<string>();

  for (const raw of refs) {
    const path = extractStorageObjectPath(raw);
    if (!path || seenPaths.has(path)) continue;
    seenPaths.add(path);

    const cached = signedUrlCache.get(path);
    if (cached && cached.expiresAt > now) {
      result.set(path, cached.url);
    } else {
      toSign.push(path);
    }
  }

  if (toSign.length > 0) {
    try {
      const { data, error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrls(toSign, SIGNED_URL_TTL_SEC);

      if (!error && data) {
        for (const row of data) {
          if (row.path && row.signedUrl) {
            signedUrlCache.set(row.path, {
              url: row.signedUrl,
              expiresAt: now + SIGNED_URL_CACHE_MS,
            });
            result.set(row.path, row.signedUrl);
          }
        }
      }
    } catch {
      // Fallback to public URL below if signed URL endpoint fails
    }

    for (const path of toSign) {
      if (!result.has(path)) {
        const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
        if (data.publicUrl) {
          result.set(path, data.publicUrl);
        }
      }
    }
  }

  return result;
}

function hydrateDisplayUrl(rawRef: string | undefined | null, signedMap: Map<string, string>): string {
  if (!rawRef) return '';
  const path = extractStorageObjectPath(rawRef);
  if (!path) return rawRef;
  return signedMap.get(path) ?? rawRef;
}

async function removeStorageObjectIfOwned(refOrUrl?: string | null): Promise<void> {
  if (!supabase || !refOrUrl) return;
  const objectPath = extractStorageObjectPath(refOrUrl);
  if (!objectPath) return;
  signedUrlCache.delete(objectPath);
  await supabase.storage
    .from(STORAGE_BUCKET)
    .remove([objectPath])
    .catch(() => {});
}

/**
 * Cleans up a fresh upload only when the server definitely rejected the row. With a lost
 * connection (status 0) the row may have been saved, and deleting its photo would break it.
 */
function discardRejectedUpload(status: number, storedRef: string): void {
  if (status >= 400) void removeStorageObjectIfOwned(storedRef);
}

function normalizeReplyRef(raw: unknown): ChatReplyRef | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const parsed = raw as Partial<ChatReplyRef>;
  if (typeof parsed.senderName !== 'string' || typeof parsed.body !== 'string') {
    return undefined;
  }
  return {
    id: typeof parsed.id === 'string' ? parsed.id : '',
    senderName: parsed.senderName.slice(0, 48),
    body: parsed.body.replace(/\s+/g, ' ').trim().slice(0, 120),
  };
}

// Read-only fallback decoder for any legacy test rows written before migration 0003
function decodeMessageBody(raw: string): { body: string; replyTo?: ChatReplyRef } {
  const match = raw?.match(/^\[\[reply:(\{[\s\S]*?\})\]\]\r?\n([\s\S]*)$/);
  if (!match) return { body: raw };
  try {
    const replyTo = normalizeReplyRef(JSON.parse(match[1]));
    if (replyTo) {
      return { body: match[2], replyTo };
    }
  } catch {
    // Fallback to raw text if malformed
  }
  return { body: raw };
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s/g, '');
  if (typeof globalThis.atob === 'function') {
    const binary = globalThis.atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(128);
  for (let i = 0; i < chars.length; i += 1) lookup[chars.charCodeAt(i)] = i;
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((clean.length * 3) / 4 - pad);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = lookup[clean.charCodeAt(i)];
    const b = lookup[clean.charCodeAt(i + 1)];
    const c = lookup[clean.charCodeAt(i + 2)];
    const d = lookup[clean.charCodeAt(i + 3)];
    out[p++] = (a << 2) | (b >> 4);
    if (p < out.length) out[p++] = ((b & 15) << 4) | (c >> 2);
    if (p < out.length) out[p++] = ((c & 3) << 6) | d;
  }
  return out;
}

function inferMimeFromUri(uri: string): string {
  const lower = uri.split('?')[0].toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

async function readImageBytes(uri: string): Promise<{ bytes: Uint8Array; mime: string }> {
  // 1. Direct data: URI decoding (zero fetch() call — 100% immune to CSP!)
  if (uri.startsWith('data:')) {
    const commaIdx = uri.indexOf(',');
    if (commaIdx === -1) throw new Error('Invalid data URI');
    const header = uri.slice(5, commaIdx);
    const mimeMatch = header.match(/^([^;]+)/);
    const mime = (mimeMatch?.[1] || 'image/jpeg').toLowerCase();
    const payload = uri.slice(commaIdx + 1);
    const isBase64 = header.includes(';base64');
    const bytes = isBase64
      ? base64ToUint8Array(payload)
      : new TextEncoder().encode(decodeURIComponent(payload));
    return { bytes, mime };
  }

  // 2. Native iOS / Android: read binary directly with expo-file-system JSI File API
  if (Platform.OS !== 'web') {
    try {
      const nativeFile = new ExpoFile(uri);
      const bytes = await nativeFile.bytes();
      if (bytes && bytes.byteLength > 0) {
        return { bytes, mime: inferMimeFromUri(uri) };
      }
    } catch {
      // Fall through to fetch(uri).arrayBuffer() for Android content:// URIs if needed
    }
  }

  // 3. Web blob:/same-origin or Native content:// fallback via ArrayBuffer
  const res = await fetch(uri);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const buf = await res.arrayBuffer();
  const headerMime = res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  const mime =
    headerMime && headerMime !== 'application/octet-stream'
      ? headerMime
      : inferMimeFromUri(uri);
  return { bytes: new Uint8Array(buf), mime };
}

interface UploadResult {
  ok: boolean;
  storedRef: string;
  displayUrl: string;
  errorMsg?: string;
}

async function uploadImageIfLocal(uri: string, folder: string): Promise<UploadResult> {
  if (!uri) return { ok: true, storedRef: '', displayUrl: '' };
  if (!supabase) return { ok: true, storedRef: uri, displayUrl: uri };

  // Already a remote URL or storage reference
  if (
    uri.startsWith(STORAGE_REF_PREFIX) ||
    uri.startsWith('http://') ||
    uri.startsWith('https://')
  ) {
    const existingPath = extractStorageObjectPath(uri);
    if (existingPath) {
      const map = await resolveStorageDisplayUrls([uri]);
      return {
        ok: true,
        storedRef: `${STORAGE_REF_PREFIX}${existingPath}`,
        displayUrl: map.get(existingPath) ?? uri,
      };
    }
    return { ok: true, storedRef: uri, displayUrl: uri };
  }

  try {
    const { bytes, mime } = await readImageBytes(uri);

    if (bytes.byteLength === 0) {
      return {
        ok: false,
        storedRef: '',
        displayUrl: '',
        errorMsg: 'File foto kosong atau rusak.',
      };
    }

    if (bytes.byteLength > MAX_UPLOAD_BYTES) {
      return {
        ok: false,
        storedRef: '',
        displayUrl: '',
        errorMsg: 'Ukuran foto terlalu besar (maksimal 5 MB ya).',
      };
    }

    const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime;
    if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
      return {
        ok: false,
        storedRef: '',
        displayUrl: '',
        errorMsg: 'Format file harus berupa foto (JPG, PNG, atau WebP).',
      };
    }

    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };
    const ext = extMap[normalizedMime] || 'jpg';
    const path = `${HOUSEHOLD_CODE}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

    const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, bytes, {
      contentType: normalizedMime,
      upsert: true,
    });
    if (error) {
      return {
        ok: false,
        storedRef: '',
        displayUrl: '',
        errorMsg: `Gagal unggah foto: ${error.message}`,
      };
    }

    const { data: pubData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    const storedRef = pubData.publicUrl || `${STORAGE_REF_PREFIX}${path}`;
    const signedMap = await resolveStorageDisplayUrls([storedRef]);
    const displayUrl = signedMap.get(path) || pubData.publicUrl || uri;

    return { ok: true, storedRef, displayUrl };
  } catch (err) {
    const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
    return {
      ok: false,
      storedRef: '',
      displayUrl: '',
      errorMsg: `Gagal membaca file foto${detail}.`,
    };
  }
}

interface PrefsSlice {
  languageMode: LanguageMode;
  activeTheme: ThemeId;
  appearanceMode: AppearanceMode;
  largeText: boolean;
  textScalePct: number;
  showBacon: boolean;
}

interface HouseState extends PrefsSlice {
  isAuthenticated: boolean;
  authEmail: string;
  activeMemberId: string;
  ownedBaconItems: string[];
  equippedBacon: EquippedBacon;
  onlineMemberIds: string[];
  members: Member[];
  recipes: Recipe[];
  notes: FamilyNote[];
  messages: ChatMessage[];
  gallery: GalleryPhoto[];
  householdId: string | null;
  hasHydratedRemote: boolean;
  supabaseReady: boolean;
  syncStatus: 'idle' | 'syncing' | 'connected' | 'local';
  webrtcStatus: WebRTCStatus;
  activeCall: ActiveCall & { peerId?: string };
  localMediaStream: unknown;
  remoteMediaStream: unknown;
  baconEvent: BaconEvent;
  toast: { id: number; text: string; tone?: 'success' | 'error' | 'info' } | null;

  hydrate: () => Promise<void>;
  syncRemoteData: () => Promise<void>;
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
  clearToast: () => void;
  triggerBacon: (mood: BaconEvent['mood'], message?: string) => void;

  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  updateProfilePhoto: (localUri: string) => Promise<boolean>;
  changePassword: (input: {
    oldPassword: string;
    newPassword: string;
  }) => Promise<{ ok: boolean; errorCode?: 'wrong_old' | 'failed'; message?: string }>;

  setLanguageMode: (mode: LanguageMode) => void;
  setLargeText: (enabled: boolean) => void;
  setTextScalePct: (pct: number) => void;
  setShowBacon: (enabled: boolean) => void;
  setActiveTheme: (theme: ThemeId) => void;
  setAppearanceMode: (mode: AppearanceMode) => void;
  buyBaconAccessory: (itemId: string) => boolean;
  equipBaconAccessory: (slot: BaconSlot, itemId: string | null) => void;
  awardPoints: (delta: number, reason: CoinAction) => void;

  addRecipe: (input: {
    title: string;
    cookMinutes: number;
    baseServings: number;
    photoUrl: string;
    ingredients: RecipeIngredient[];
    steps: RecipeStep[];
  }) => Promise<Recipe | null>;
  updateRecipe: (
    id: string,
    input: {
      title: string;
      cookMinutes: number;
      baseServings: number;
      photoUrl: string;
      ingredients: RecipeIngredient[];
      steps: RecipeStep[];
    },
  ) => Promise<Recipe | null>;
  deleteRecipe: (id: string) => Promise<boolean>;
  addRecipeNote: (recipeId: string, body: string) => void;
  sendRecipeIngredientsToNotes: (recipeId: string, servings: number) => Promise<FamilyNote | null>;

  saveNote: (input: {
    id?: string;
    title: string;
    blocks: RichBlock[];
    pinned: boolean;
  }) => Promise<FamilyNote | null>;
  deleteNote: (id: string) => Promise<boolean>;
  togglePinNote: (id: string) => void;

  sendChatMessage: (
    body: string,
    kind?: ChatMessage['kind'],
    recipeId?: string,
    replyTo?: ChatReplyRef,
  ) => void;
  receiveChatMessage: (msg: ChatMessage) => void;
  startCall: (mode: 'audio' | 'video') => Promise<void>;
  acceptCall: () => Promise<void>;
  toggleCallMute: () => void;
  toggleCallCamera: () => void;
  endCall: () => void;

  addGalleryPhoto: (input: {
    imageUrl: string;
    caption: string;
    kind: 'dish' | 'moment';
  }) => Promise<GalleryPhoto | null>;
  deleteGalleryPhoto: (photoId: string) => Promise<boolean>;
  toggleLikePhoto: (photoId: string) => void;
  addPhotoComment: (photoId: string, body: string) => void;
}

function nowTimeLabel(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function claimDailyCappedAction(userKey: string, action: CoinAction, maxPerDay: number): boolean {
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const key = `bacon_pts_${userKey || 'local'}_${day}_${action}`;
  const cur = Number(kvGet(key) || '0') || 0;
  if (cur >= maxPerDay) return false;
  kvSet(key, String(cur + 1));
  return true;
}

function savePrefs(state: PrefsSlice) {
  const payload: PrefsSlice = {
    languageMode: state.languageMode,
    activeTheme: state.activeTheme,
    appearanceMode: state.appearanceMode,
    largeText: state.largeText,
    textScalePct: state.textScalePct,
    showBacon: state.showBacon,
  };
  kvSet(STORAGE_KEY, JSON.stringify(payload));
}

function loadPrefs(): Partial<PrefsSlice> | null {
  const raw = kvGet(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Partial<PrefsSlice>;
  } catch {
    return null;
  }
}

export const useHouseStore = create<HouseState>((set, get) => {
  const scheduleRealtimeSync = () => {
    if (realtimeSyncTimer) clearTimeout(realtimeSyncTimer);
    realtimeSyncTimer = setTimeout(() => {
      realtimeSyncTimer = null;
      void get().syncRemoteData();
    }, 320);
  };

  return {
    isAuthenticated: false,
    authEmail: '',
    activeMemberId: '',
    languageMode: 'system',
    activeTheme: 'pandan',
    appearanceMode: 'system',
    largeText: false,
    textScalePct: 0,
    showBacon: true,
    ownedBaconItems: [],
    equippedBacon: { hat: null, outfit: null, shoes: null },
    onlineMemberIds: [],
    members: [],
    recipes: [],
    notes: [],
    messages: [],
    gallery: [],
    householdId: null,
    hasHydratedRemote: false,
    supabaseReady: isSupabaseConfigured,
    syncStatus: isSupabaseConfigured ? 'idle' : 'local',
    webrtcStatus: {
      mode: isSupabaseConfigured ? 'signaling-ready' : 'local-preview',
      connectedPeers: [],
      hasNativeRTC: false,
    },
    activeCall: {
      state: 'idle',
      mode: 'audio',
      peerName: 'Keluarga',
      muted: false,
      cameraOff: false,
      startedAt: null,
    },
    localMediaStream: null,
    remoteMediaStream: null,
    baconEvent: { id: 1, mood: 'idle' },
    toast: null,

    showToast: (text, tone) => {
      const id = Date.now();
      set({ toast: { id, text, tone } });
      setTimeout(() => {
        if (get().toast?.id === id) {
          set({ toast: null });
        }
      }, 3400);
    },

    clearToast: () => set({ toast: null }),

    triggerBacon: (mood, message) => {
      set({ baconEvent: { id: Date.now(), mood, message } });
    },

    hydrate: async () => {
      kvDelete(LEGACY_STORAGE_KEY);

      const saved = loadPrefs();
      if (saved) {
        const migratedPct =
          typeof saved.textScalePct === 'number'
            ? Math.max(0, Math.min(25, Math.round(saved.textScalePct)))
            : saved.largeText
              ? 25
              : 0;
        set((s) => ({
          ...s,
          languageMode: saved.languageMode ?? s.languageMode,
          activeTheme: saved.activeTheme ?? s.activeTheme,
          appearanceMode: saved.appearanceMode ?? s.appearanceMode,
          showBacon: saved.showBacon ?? s.showBacon,
          textScalePct: migratedPct,
          largeText: migratedPct >= 15,
        }));
      }

      if (!supabase) {
        set({ syncStatus: 'local', isAuthenticated: false });
        return;
      }

      try {
        const { data: sessionRes } = await supabase.auth.getSession();
        if (!sessionRes.session?.user) {
          set({ isAuthenticated: false, syncStatus: 'idle' });
          return;
        }

        const u = sessionRes.session.user;
        // Ensure Realtime WebSocket carries the authenticated JWT (critical for fresh Incognito sign-ins with RLS!)
        if (sessionRes.session.access_token) {
          await supabase.realtime.setAuth(sessionRes.session.access_token).catch(() => {});
        }
        const username = toDisplayUsername(u.email ?? '');
        const displayName =
          (u.user_metadata?.display_name as string | undefined) ||
          (username ? username.charAt(0).toUpperCase() + username.slice(1) : 'Keluarga');
        const metaAvatar = (u.user_metadata?.avatar_url as string | undefined) || undefined;
        const metaEquipped = u.user_metadata?.equipped_bacon as Partial<EquippedBacon> | undefined;
        const localWardrobeRaw = kvGet(`bacon_wardrobe_${u.email ?? username}`);
        let localWardrobe: Partial<EquippedBacon> | null = null;
        if (localWardrobeRaw) {
          try {
            localWardrobe = JSON.parse(localWardrobeRaw) as Partial<EquippedBacon>;
          } catch {
            localWardrobe = null;
          }
        }
        const initialEquipped: EquippedBacon = {
          hat: metaEquipped?.hat ?? localWardrobe?.hat ?? null,
          outfit: metaEquipped?.outfit ?? localWardrobe?.outfit ?? null,
          shoes: metaEquipped?.shoes ?? localWardrobe?.shoes ?? null,
        };

        set({
          isAuthenticated: true,
          authEmail: u.email ?? username,
          equippedBacon: initialEquipped,
          syncStatus: 'syncing',
        });

        // Resolve household & ensure member row BEFORE single initial syncRemoteData() (saves 8 duplicate queries!)
        const { data: hh } = await supabase
          .from('households')
          .select('id')
          .eq('code', HOUSEHOLD_CODE)
          .maybeSingle();

        let householdId = hh?.id as string | undefined;
        if (!householdId) {
          const { data: created } = await supabase
            .from('households')
            .insert({ code: HOUSEHOLD_CODE, name: 'BaconHouse' })
            .select('id')
            .maybeSingle();
          householdId = created?.id as string | undefined;
        }

        if (householdId) {
          set({ householdId });
          const { data: existingMember } = await supabase
            .from('members')
            .select('*')
            .eq('auth_user_id', u.id)
            .maybeSingle();

          let memberRow = existingMember;
          if (!memberRow) {
            const countRes = await supabase
              .from('members')
              .select('id', { count: 'exact', head: true })
              .eq('household_id', householdId);
            const colorIdx = (countRes.count ?? 0) % MEMBER_COLORS.length;
            const { data: inserted } = await supabase
              .from('members')
              .insert({
                household_id: householdId,
                auth_user_id: u.id,
                username,
                display_name: displayName,
                role_label: 'Keluarga',
                avatar_color: MEMBER_COLORS[colorIdx],
                avatar_initial: displayName.slice(0, 1).toUpperCase(),
                points: 0,
              })
              .select('*')
              .maybeSingle();
            memberRow = inserted;
          }

          if (memberRow?.id) {
            set({ activeMemberId: String(memberRow.id) });
          }
        }

        await get().syncRemoteData();

        if (metaAvatar && get().activeMemberId) {
          const signedMeta = await resolveStorageDisplayUrls([metaAvatar]);
          const resolvedMeta = hydrateDisplayUrl(metaAvatar, signedMeta);
          const activeId = get().activeMemberId;
          set((s) => ({
            members: s.members.map((m) =>
              m.id === activeId && !m.avatarUrl ? { ...m, avatarUrl: resolvedMeta } : m,
            ),
          }));
        }

        webrtcBridge.connect(get().activeMemberId, {
          onMessage: (msg) => get().receiveChatMessage(msg),
          onStatus: (webrtcStatus) => set({ webrtcStatus }),
          onPresence: (onlineIds) =>
            set((s) => ({
              onlineMemberIds: onlineIds,
              members: s.members.map((m) => ({
                ...m,
                online: m.id === s.activeMemberId || onlineIds.includes(m.id),
              })),
            })),
          onIncomingCall: (fromId, mode) => {
            const peer = get().members.find((m) => m.id === fromId)?.name ?? 'Keluarga';
            set({
              activeCall: {
                state: 'ringing',
                mode,
                peerId: fromId,
                peerName: peer,
                muted: false,
                cameraOff: mode === 'audio',
                startedAt: Date.now(),
              },
            });
          },
          onCallConnected: () => {
            set((s) => ({
              activeCall: { ...s.activeCall, state: 'connected', startedAt: Date.now() },
            }));
          },
          onCallEnded: () => {
            set({
              activeCall: {
                state: 'idle',
                mode: 'audio',
                peerName: 'Keluarga',
                muted: false,
                cameraOff: false,
                startedAt: null,
              },
              localMediaStream: null,
              remoteMediaStream: null,
            });
          },
          onCallDeclined: (fromId) => {
            const name = get().members.find((m) => m.id === fromId)?.name ?? 'Keluarga';
            get().showToast(`${name} lagi nggak bisa angkat telepon.`, 'error');
          },
          onStreams: ({ local, remote }) => {
            set({ localMediaStream: local, remoteMediaStream: remote });
          },
        });

        if (dbRealtimeChannel) {
          void supabase.removeChannel(dbRealtimeChannel);
        }
        dbRealtimeChannel = supabase
          .channel(`baconhouse:db:${HOUSEHOLD_CODE}:${u.id.slice(0, 8)}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'recipes' }, scheduleRealtimeSync)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'recipe_notes' }, scheduleRealtimeSync)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, scheduleRealtimeSync)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
            const row = payload.new as Record<string, unknown> | undefined;
            if (row && row.id && typeof row.body === 'string') {
              const dt = row.created_at ? new Date(String(row.created_at)) : new Date();
              const isToday = dt.toDateString() === new Date().toDateString();
              const hhmm = dt.toTimeString().slice(0, 5);
              const stamp = isToday ? hhmm : `${dt.getDate()}/${dt.getMonth() + 1} ${hhmm}`;
              const decoded = decodeMessageBody(String(row.body));
              get().receiveChatMessage({
                id: String(row.id),
                senderMemberId: String(row.sender_member_id ?? ''),
                senderName: String(row.sender_name ?? 'Keluarga'),
                body: decoded.body,
                replyTo: normalizeReplyRef(row.reply_to) ?? decoded.replyTo,
                kind: (row.kind as ChatMessage['kind']) ?? 'text',
                recipeId: row.recipe_id ? String(row.recipe_id) : undefined,
                createdAt: stamp,
              });
            }
          })
          .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, scheduleRealtimeSync)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_photos' }, scheduleRealtimeSync)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_comments' }, scheduleRealtimeSync)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, scheduleRealtimeSync)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'member_unlocks' }, scheduleRealtimeSync)
          .subscribe();
      } catch {
        set({ syncStatus: 'local' });
      }
    },

    syncRemoteData: async () => {
      if (!supabase) return;
      try {
        set({ syncStatus: 'syncing' });
        let householdId = get().householdId ?? undefined;
        if (!householdId) {
          const { data: hh } = await supabase
            .from('households')
            .select('id')
            .eq('code', HOUSEHOLD_CODE)
            .maybeSingle();
          householdId = hh?.id as string | undefined;
        }
        if (!householdId) {
          const { data: created } = await supabase
            .from('households')
            .insert({ code: HOUSEHOLD_CODE, name: 'BaconHouse' })
            .select('id')
            .maybeSingle();
          householdId = created?.id as string | undefined;
        }

        if (!householdId) {
          set({ syncStatus: 'local' });
          return;
        }

        const [memRes, recRes, recNoteRes, noteRes, msgRes, galRes, galComRes, unlockRes] =
          await Promise.all([
            supabase
              .from('members')
              .select('*')
              .eq('household_id', householdId)
              .order('created_at', { ascending: true }),
            supabase
              .from('recipes')
              .select('*')
              .eq('household_id', householdId)
              .order('created_at', { ascending: false }),
            supabase
              .from('recipe_notes')
              .select('*')
              .eq('household_id', householdId)
              .order('created_at', { ascending: true }),
            supabase
              .from('notes')
              .select('*')
              .eq('household_id', householdId)
              .order('pinned', { ascending: false })
              .order('updated_at', { ascending: false }),
            supabase
              .from('messages')
              .select('*')
              .eq('household_id', householdId)
              .order('created_at', { ascending: false })
              .limit(200),
            supabase
              .from('gallery_photos')
              .select('*')
              .eq('household_id', householdId)
              .order('created_at', { ascending: false }),
            supabase
              .from('gallery_comments')
              .select('*')
              .eq('household_id', householdId)
              .order('created_at', { ascending: true }),
            supabase
              .from('member_unlocks')
              .select('reward_key, member_id')
              .eq('household_id', householdId),
          ]);

        // An expired login can read as "zero rows" under RLS. We are always in our own member
        // list, so an empty one means lost access, not an empty house: keep everything as is.
        if (get().activeMemberId && !memRes.error && memRes.data?.length === 0) {
          set({ syncStatus: 'local' });
          return;
        }

        // supabase-js reports network failures as `{ data: null, error }` instead of throwing.
        // A failed table must keep what is already on screen, never be treated as an empty list.
        const hasFailure = [
          memRes,
          recRes,
          recNoteRes,
          noteRes,
          msgRes,
          galRes,
          galComRes,
          unlockRes,
        ].some((res) => res.error);

        if (hasFailure && !outageAnnounced) {
          get().showToast('Gagal ambil data terbaru. Cek koneksi internet kamu ya.', 'error');
        }
        outageAnnounced = hasFailure;

        // Batch-sign all private storage object paths in ONE request (cached 90m)
        const allMediaRefs: Array<string | null | undefined> = [
          ...(memRes.data ?? []).map((m) => (m.avatar_url ? String(m.avatar_url) : null)),
          ...(recRes.data ?? []).map((r) => (r.photo_url ? String(r.photo_url) : null)),
          ...(galRes.data ?? []).map((g) => (g.image_url ? String(g.image_url) : null)),
        ];
        const signedMap = await resolveStorageDisplayUrls(allMediaRefs);

        const orderedMessages = [...(msgRes.data ?? [])].reverse();
        const notesByRecipe = new Map<string, Recipe['notes']>();
        for (const rn of recNoteRes.data ?? []) {
          const key = String(rn.recipe_id);
          const arr = notesByRecipe.get(key) ?? [];
          arr.push({
            id: String(rn.id),
            authorName: String(rn.author_name),
            body: String(rn.body),
            createdAt: new Date(String(rn.created_at)).toLocaleDateString(),
          });
          notesByRecipe.set(key, arr);
        }

        const commentsByPhoto = new Map<string, GalleryPhoto['comments']>();
        for (const gc of galComRes.data ?? []) {
          const key = String(gc.photo_id);
          const arr = commentsByPhoto.get(key) ?? [];
          arr.push({
            id: String(gc.id),
            authorName: String(gc.author_name),
            body: String(gc.body),
            createdAt: new Date(String(gc.created_at)).toLocaleDateString(),
          });
          commentsByPhoto.set(key, arr);
        }

        set((s) => {
          const remoteMembers: Member[] = (memRes.data ?? []).slice(0, 4).map((m) => {
            const rawAvatar = m.avatar_url ? String(m.avatar_url) : undefined;
            const displayAvatar = rawAvatar
              ? hydrateDisplayUrl(rawAvatar, signedMap)
              : s.members.find((prev) => prev.id === String(m.id))?.avatarUrl;
            return {
              id: String(m.id),
              name: String(m.display_name),
              roleId: String(m.role_label || 'Keluarga'),
              roleEn: String(m.role_label || 'Family'),
              initial: String(m.avatar_initial || String(m.display_name).slice(0, 1).toUpperCase()),
              color: String(m.avatar_color || '#14453D'),
              avatarUrl: displayAvatar,
              points: Number(m.points ?? 0),
              online:
                String(m.id) === s.activeMemberId || s.onlineMemberIds.includes(String(m.id)),
            };
          });

          const myBaconItems = (unlockRes.data ?? [])
            .filter((u) => String(u.member_id) === s.activeMemberId)
            .map((u) => String(u.reward_key))
            .filter((k) => k.startsWith('bacon:'))
            .map((k) => k.slice('bacon:'.length));

          return {
            householdId,
            hasHydratedRemote: s.hasHydratedRemote || !recRes.error,
            syncStatus: hasFailure ? 'local' : 'connected',
            members: memRes.error ? s.members : remoteMembers,
            ownedBaconItems: Array.from(new Set([...s.ownedBaconItems, ...myBaconItems])),
            recipes: recRes.error ? s.recipes : (recRes.data ?? []).map((r) => ({
              id: String(r.id),
              title: String(r.title),
              authorName: String(r.author_name),
              authorMemberId: String(r.author_member_id ?? s.activeMemberId),
              cookMinutes: Number(r.cook_minutes ?? 20),
              baseServings: Number(r.base_servings ?? 1),
              photoUrl: hydrateDisplayUrl(String(r.photo_url || ''), signedMap),
              isTonightPick: Boolean(r.is_tonight_pick),
              ingredients: (r.ingredients as RecipeIngredient[]) ?? [],
              steps: (r.steps as RecipeStep[]) ?? [],
              notes:
                (recNoteRes.error
                  ? s.recipes.find((prev) => prev.id === String(r.id))?.notes
                  : notesByRecipe.get(String(r.id))) ?? [],
              createdAt: String(r.created_at),
            })),
            notes: noteRes.error ? s.notes : (noteRes.data ?? []).map((n) => ({
              id: String(n.id),
              title: String(n.title),
              authorName: String(n.author_name),
              authorMemberId: String(n.author_member_id ?? s.activeMemberId),
              blocks: (n.blocks as RichBlock[]) ?? [],
              pinned: Boolean(n.pinned),
              updatedAt: new Date(String(n.updated_at)).toLocaleDateString(),
            })),
            messages: msgRes.error ? s.messages : orderedMessages.map((m) => {
              const dt = new Date(String(m.created_at));
              const isToday = dt.toDateString() === new Date().toDateString();
              const hhmm = dt.toTimeString().slice(0, 5);
              const stamp = isToday
                ? hhmm
                : `${dt.getDate()}/${dt.getMonth() + 1} ${hhmm}`;
              const decoded = decodeMessageBody(String(m.body));
              return {
                id: String(m.id),
                senderMemberId: String(m.sender_member_id ?? ''),
                senderName: String(m.sender_name),
                body: decoded.body,
                replyTo: normalizeReplyRef(m.reply_to) ?? decoded.replyTo,
                kind: (m.kind as ChatMessage['kind']) ?? 'text',
                recipeId: m.recipe_id ? String(m.recipe_id) : undefined,
                createdAt: stamp,
              };
            }),
            gallery: galRes.error ? s.gallery : (galRes.data ?? []).map((g) => ({
              id: String(g.id),
              imageUrl: hydrateDisplayUrl(String(g.image_url), signedMap),
              caption: String(g.caption ?? ''),
              authorName: String(g.author_name),
              authorMemberId: String(g.author_member_id ?? ''),
              kind: (g.kind as GalleryPhoto['kind']) ?? 'dish',
              span: (g.span as GalleryPhoto['span']) ?? 'square',
              likedBy: (g.liked_by as string[]) ?? [],
              comments:
                (galComRes.error
                  ? s.gallery.find((prev) => prev.id === String(g.id))?.comments
                  : commentsByPhoto.get(String(g.id))) ?? [],
              createdAt: new Date(String(g.created_at)).toLocaleDateString(),
            })),
          };
        });
      } catch {
        set({ syncStatus: 'local' });
      }
    },

    signIn: async (emailInput, password) => {
      const cleanEmail = emailInput.trim().toLowerCase();
      if (!cleanEmail || !password.trim()) {
        return { ok: false, error: 'Isi email dan kata sandi dulu ya.' };
      }
      if (!supabase) {
        return { ok: false, error: 'Supabase belum disambungkan di .env.local.' };
      }

      const authEmail = toAuthEmail(cleanEmail);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: authEmail,
        password,
      });
      if (error || !data.user) {
        return { ok: false, error: error?.message || 'Email atau kata sandi salah nih.' };
      }
      set({ isAuthenticated: true, authEmail });
      await get().hydrate();
      return { ok: true };
    },

    signOut: async () => {
      if (realtimeSyncTimer) {
        clearTimeout(realtimeSyncTimer);
        realtimeSyncTimer = null;
      }
      webrtcBridge.disconnect();
      if (dbRealtimeChannel && supabase) {
        void supabase.removeChannel(dbRealtimeChannel);
        dbRealtimeChannel = null;
      }
      signedUrlCache.clear();
      if (supabase) {
        await supabase.auth.signOut().catch(() => {});
      }
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_USER_CACHE' });
      }
      set({
        isAuthenticated: false,
        authEmail: '',
        activeMemberId: '',
        householdId: null,
        hasHydratedRemote: false,
        onlineMemberIds: [],
        members: [],
        recipes: [],
        notes: [],
        messages: [],
        gallery: [],
        ownedBaconItems: [],
        equippedBacon: { hat: null, outfit: null, shoes: null },
        activeCall: {
          state: 'idle',
          mode: 'audio',
          peerName: 'Keluarga',
          muted: false,
          cameraOff: false,
          startedAt: null,
        },
        localMediaStream: null,
        remoteMediaStream: null,
      });
    },

    updateProfilePhoto: async (localUri) => {
      const state = get();
      const memberId = state.activeMemberId;
      const previousAvatar = state.members.find((m) => m.id === memberId)?.avatarUrl;

      const uploaded = await uploadImageIfLocal(localUri, 'avatars');
      if (!uploaded.ok) {
        if (uploaded.errorMsg) get().showToast(uploaded.errorMsg, 'error');
        return false;
      }

      if (supabase && isUuid(memberId)) {
        const { error, status } = await supabase
          .from('members')
          .update({ avatar_url: uploaded.storedRef })
          .eq('id', memberId);
        if (error) {
          get().showToast(`Gagal simpan foto profil: ${error.message}`, 'error');
          discardRejectedUpload(status, uploaded.storedRef);
          return false;
        }
      }

      set((s) => ({
        members: s.members.map((m) =>
          m.id === memberId ? { ...m, avatarUrl: uploaded.displayUrl } : m,
        ),
      }));

      if (!supabase) return true;
      await supabase.auth
        .updateUser({ data: { avatar_url: uploaded.storedRef } })
        .catch(() => {});
      if (previousAvatar && previousAvatar !== uploaded.storedRef) {
        void removeStorageObjectIfOwned(previousAvatar);
      }
      return true;
    },

    changePassword: async ({ oldPassword, newPassword }) => {
      if (!supabase) {
        return { ok: false, errorCode: 'failed', message: 'Supabase belum aktif.' };
      }
      const { data: userData } = await supabase.auth.getUser();
      const email = userData.user?.email || toAuthEmail(get().authEmail);
      if (!email) {
        return { ok: false, errorCode: 'failed', message: 'Sesi login tidak ditemukan.' };
      }

      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email,
        password: oldPassword,
      });
      if (verifyErr) {
        return { ok: false, errorCode: 'wrong_old' };
      }

      const { error: updateErr } = await supabase.auth.updateUser({ password: newPassword });
      if (updateErr) {
        return { ok: false, errorCode: 'failed', message: updateErr.message };
      }
      return { ok: true };
    },

    setLanguageMode: (languageMode) => {
      set({ languageMode });
      savePrefs(get());
    },

    setLargeText: (largeText) => {
      set({ largeText, textScalePct: largeText ? 25 : 0 });
      savePrefs(get());
    },

    setTextScalePct: (pct) => {
      const clean = Math.max(0, Math.min(25, Math.round(pct)));
      set({ textScalePct: clean, largeText: clean >= 15 });
      savePrefs(get());
    },

    setShowBacon: (showBacon) => {
      set({ showBacon });
      savePrefs(get());
    },

    setActiveTheme: (activeTheme) => {
      set({ activeTheme });
      savePrefs(get());
    },

    setAppearanceMode: (appearanceMode) => {
      set({ appearanceMode });
      savePrefs(get());
    },

    buyBaconAccessory: (itemId) => {
      const state = get();
      const item = getAccessoryById(itemId);
      if (!item) return false;
      if (state.ownedBaconItems.includes(itemId)) {
        get().equipBaconAccessory(item.slot, itemId);
        return true;
      }

      const active = state.members.find((m) => m.id === state.activeMemberId);
      if (!active || active.points < item.cost) return false;

      const prevPoints = active.points;
      const prevOwned = state.ownedBaconItems;
      const prevEquipped = state.equippedBacon;

      const newPoints = active.points - item.cost;
      const updatedMembers = state.members.map((m) =>
        m.id === active.id ? { ...m, points: newPoints } : m,
      );
      const nextOwned = Array.from(new Set([...state.ownedBaconItems, itemId]));
      const nextEquipped: EquippedBacon = {
        ...state.equippedBacon,
        [item.slot]: itemId,
      };

      set({
        members: updatedMembers,
        ownedBaconItems: nextOwned,
        equippedBacon: nextEquipped,
      });
      if (state.authEmail) {
        kvSet(`bacon_wardrobe_${state.authEmail}`, JSON.stringify(nextEquipped));
      }
      get().triggerBacon('happy', item.quoteId);

      if (supabase && state.householdId && isUuid(active.id)) {
        void (async () => {
          // Prefer atomic server-side RPC from 0002_security_hardening.sql
          const rpcRes = await supabase!.rpc('buy_bacon_accessory', { p_item_id: itemId });
          if (!rpcRes.error && rpcRes.data) {
            const payload = rpcRes.data as { ok?: boolean; points?: number };
            if (payload.ok === false) {
              // Server rejected purchase (e.g. insufficient balance) — rollback cleanly
              set((s) => ({
                members: s.members.map((m) =>
                  m.id === active.id
                    ? { ...m, points: typeof payload.points === 'number' ? payload.points : prevPoints }
                    : m,
                ),
                ownedBaconItems: prevOwned,
                equippedBacon: prevEquipped,
              }));
              return;
            }
            if (typeof payload.points === 'number') {
              set((s) => ({
                members: s.members.map((m) =>
                  m.id === active.id ? { ...m, points: payload.points! } : m,
                ),
              }));
            }
            await supabase!.auth.updateUser({ data: { equipped_bacon: nextEquipped } }).catch(() => {});
            return;
          }

          // Graceful fallback if 0002_security_hardening.sql hasn't been executed yet
          await supabase!.from('members').update({ points: newPoints }).eq('id', active.id);
          await supabase!.from('member_unlocks').upsert({
            household_id: state.householdId,
            member_id: active.id,
            reward_key: `bacon:${itemId}`,
          });
          await supabase!.from('point_ledger').insert({
            household_id: state.householdId,
            member_id: active.id,
            delta: -item.cost,
            reason: `bacon:${itemId}`,
          });
          await supabase!.auth.updateUser({ data: { equipped_bacon: nextEquipped } }).catch(() => {});
        })();
      }
      return true;
    },

    equipBaconAccessory: (slot, itemId) => {
      const state = get();
      if (itemId && !state.ownedBaconItems.includes(itemId)) return;
      const nextEquipped: EquippedBacon = {
        ...state.equippedBacon,
        [slot]: itemId,
      };
      set({ equippedBacon: nextEquipped });
      if (state.authEmail) {
        kvSet(`bacon_wardrobe_${state.authEmail}`, JSON.stringify(nextEquipped));
      }
      if (itemId) {
        const item = getAccessoryById(itemId);
        if (item) get().triggerBacon('happy', item.quoteId);
      }
      if (supabase) {
        void supabase.auth.updateUser({ data: { equipped_bacon: nextEquipped } }).catch(() => {});
      }
    },

    awardPoints: (delta, reason) => {
      const state = get();
      const cap = DAILY_ACTION_CAPS[reason] ?? 5;
      if (!claimDailyCappedAction(state.authEmail || state.activeMemberId, reason, cap)) {
        return;
      }

      const active = state.members.find((m) => m.id === state.activeMemberId);
      const newPoints = Math.max(0, (active?.points ?? 0) + delta);
      const updatedMembers = state.members.map((m) =>
        m.id === state.activeMemberId ? { ...m, points: newPoints } : m,
      );
      set({ members: updatedMembers });
      get().triggerBacon('happy');

      if (supabase && state.householdId && active && isUuid(active.id)) {
        void (async () => {
          // Prefer atomic server-side RPC from 0002_security_hardening.sql
          const rpcRes = await supabase!.rpc('award_member_coins', { p_action: reason });
          if (!rpcRes.error && rpcRes.data) {
            const payload = rpcRes.data as { ok?: boolean; points?: number };
            if (typeof payload.points === 'number') {
              set((s) => ({
                members: s.members.map((m) =>
                  m.id === active.id ? { ...m, points: payload.points! } : m,
                ),
              }));
            }
            return;
          }

          // Graceful fallback if 0002_security_hardening.sql hasn't been executed yet
          await supabase!.from('members').update({ points: newPoints }).eq('id', active.id);
          await supabase!.from('point_ledger').insert({
            household_id: state.householdId,
            member_id: active.id,
            delta,
            reason,
          });
        })();
      }
    },

    addRecipe: async (input) => {
      const state = get();
      const author = state.members.find((m) => m.id === state.activeMemberId);
      const authorName = author?.name ?? (toDisplayUsername(state.authEmail) || 'Keluarga');
      const tempId = makeId('r');
      let created: Recipe = {
        id: tempId,
        title: input.title.trim(),
        authorName,
        authorMemberId: author?.id ?? state.activeMemberId,
        cookMinutes: input.cookMinutes || 20,
        baseServings: input.baseServings || 1,
        photoUrl: input.photoUrl || '',
        isTonightPick: false,
        ingredients: input.ingredients,
        steps: input.steps,
        notes: [],
        createdAt: new Date().toISOString(),
      };

      if (supabase) {
        let hhId = get().householdId;
        if (!hhId) {
          const { data: hh } = await supabase
            .from('households')
            .select('id')
            .eq('code', HOUSEHOLD_CODE)
            .maybeSingle();
          hhId = hh?.id ? String(hh.id) : null;
          if (hhId) set({ householdId: hhId });
        }
        if (!hhId) {
          get().showToast('Gagal simpan resep. Cek koneksi internet kamu ya.', 'error');
          return null;
        }
        const uploaded = await uploadImageIfLocal(created.photoUrl, 'recipes');
        if (!uploaded.ok) {
          if (uploaded.errorMsg) get().showToast(uploaded.errorMsg, 'error');
          return null;
        }
        const { data, error, status } = await supabase
          .from('recipes')
          .insert({
            household_id: hhId,
            author_member_id: author && isUuid(author.id) ? author.id : null,
            author_name: created.authorName,
            title: created.title,
            cook_minutes: created.cookMinutes,
            base_servings: created.baseServings,
            photo_url: uploaded.storedRef,
            ingredients: created.ingredients,
            steps: created.steps,
          })
          .select('id')
          .single();
        if (error || !data?.id) {
          get().showToast(`Gagal simpan resep: ${error?.message ?? 'coba lagi ya'}`, 'error');
          discardRejectedUpload(status, uploaded.storedRef);
          return null;
        }
        created = { ...created, id: String(data.id), photoUrl: uploaded.displayUrl };
      }

      set((s) => ({
        recipes: [created, ...s.recipes.filter((r) => r.id !== created.id)],
      }));
      get().awardPoints(30, 'new_recipe');
      return created;
    },

    updateRecipe: async (id, input) => {
      const state = get();
      const target = state.recipes.find((r) => r.id === id);
      if (!target) return null;

      const previousPhoto = target.photoUrl;
      const uploaded = await uploadImageIfLocal(input.photoUrl, 'recipes');
      if (!uploaded.ok) {
        if (uploaded.errorMsg) get().showToast(uploaded.errorMsg, 'error');
        return null;
      }

      const updated: Recipe = {
        ...target,
        title: input.title.trim(),
        cookMinutes: input.cookMinutes || 20,
        baseServings: input.baseServings || 1,
        photoUrl: uploaded.displayUrl,
        ingredients: input.ingredients,
        steps: input.steps,
      };

      set((s) => ({
        recipes: s.recipes.map((r) => (r.id === id ? updated : r)),
      }));

      if (supabase && isUuid(id)) {
        const { error, status } = await supabase
          .from('recipes')
          .update({
            title: updated.title,
            cook_minutes: updated.cookMinutes,
            base_servings: updated.baseServings,
            photo_url: uploaded.storedRef,
            ingredients: updated.ingredients,
            steps: updated.steps,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id);
        const prevPath = extractStorageObjectPath(previousPhoto);
        const nextPath = extractStorageObjectPath(uploaded.storedRef);
        if (error) {
          get().showToast(`Gagal ubah resep: ${error.message}`, 'error');
          set((s) => ({ recipes: s.recipes.map((r) => (r.id === id ? target : r)) }));
          if (nextPath !== prevPath) discardRejectedUpload(status, uploaded.storedRef);
          return null;
        }
        if (prevPath && prevPath !== nextPath) {
          void removeStorageObjectIfOwned(previousPhoto);
        }
      }
      return updated;
    },

    deleteRecipe: async (id) => {
      const target = get().recipes.find((r) => r.id === id);
      set((s) => ({
        recipes: s.recipes.filter((r) => r.id !== id),
      }));
      if (supabase && isUuid(id)) {
        const { error } = await supabase.from('recipes').delete().eq('id', id);
        if (error) {
          get().showToast(`Gagal hapus resep: ${error.message}`);
          void get().syncRemoteData();
          return false;
        }
        if (target?.photoUrl) {
          void removeStorageObjectIfOwned(target.photoUrl);
        }
      }
      return true;
    },

    addRecipeNote: (recipeId, body) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      const state = get();
      const author = state.members.find((m) => m.id === state.activeMemberId);
      const authorName = author?.name ?? 'Keluarga';
      const note = {
        id: makeId('rn'),
        authorName,
        body: trimmed,
        createdAt: nowTimeLabel(),
      };
      set((s) => ({
        recipes: s.recipes.map((r) =>
          r.id === recipeId ? { ...r, notes: [...r.notes, note] } : r,
        ),
      }));
      get().awardPoints(5, 'recipe_tip');

      if (supabase && state.householdId && isUuid(recipeId)) {
        void (async () => {
          const { error } = await supabase!.from('recipe_notes').insert({
            household_id: state.householdId,
            recipe_id: recipeId,
            author_name: authorName,
            body: trimmed,
          });
          if (error) get().showToast(`Gagal simpan tips: ${error.message}`);
        })();
      }
    },

    sendRecipeIngredientsToNotes: async (recipeId, servings) => {
      const state = get();
      const recipe = state.recipes.find((r) => r.id === recipeId);
      if (!recipe) return null;
      const ratio = servings / (recipe.baseServings || 1);
      const blocks: RichBlock[] = [
        { id: makeId('b'), type: 'h', text: `${recipe.title} (${servings} porsi)`, bold: true },
        ...recipe.ingredients.map((rawIng) => {
          const ing = resolveScalableIngredient(rawIng);
          const scaled =
            ing.amount != null
              ? `${Math.round(ing.amount * ratio * 10) / 10} ${ing.unit}`.trim()
              : ing.unit;
          return {
            id: makeId('b'),
            type: 'li' as const,
            text: scaled ? `${ing.name} — ${scaled}` : ing.name,
          };
        }),
      ];
      return get().saveNote({
        title: `Belanja: ${recipe.title}`,
        blocks,
        pinned: true,
      });
    },

    saveNote: async (input) => {
      const state = get();
      const author = state.members.find((m) => m.id === state.activeMemberId);
      const authorName = author?.name ?? 'Keluarga';
      const cleanBlocks = input.blocks.filter((b) => b.text.trim().length > 0);
      const finalBlocks: RichBlock[] =
        cleanBlocks.length > 0 ? cleanBlocks : [{ id: makeId('b'), type: 'p', text: '' }];

      const title = input.title.trim() || 'Catatan Rumah';

      // Save first, then show it: a failed save keeps the editor open with the text intact
      if (input.id) {
        const target = state.notes.find((n) => n.id === input.id);
        if (!target) return null;
        if (supabase && isUuid(input.id)) {
          const { error } = await supabase
            .from('notes')
            .update({
              title,
              blocks: finalBlocks,
              pinned: input.pinned,
              updated_at: new Date().toISOString(),
            })
            .eq('id', input.id);
          if (error) {
            get().showToast(`Gagal simpan catatan: ${error.message}`, 'error');
            return null;
          }
        }
        const updated: FamilyNote = {
          ...target,
          title,
          blocks: finalBlocks,
          pinned: input.pinned,
          updatedAt: nowTimeLabel(),
        };
        set((s) => ({ notes: s.notes.map((n) => (n.id === updated.id ? updated : n)) }));
        return updated;
      }

      let created: FamilyNote = {
        id: makeId('n'),
        title,
        authorName,
        authorMemberId: author?.id ?? state.activeMemberId,
        blocks: finalBlocks,
        pinned: input.pinned,
        updatedAt: nowTimeLabel(),
      };

      if (supabase) {
        if (!state.householdId) {
          get().showToast('Gagal simpan catatan. Cek koneksi internet kamu ya.', 'error');
          return null;
        }
        const { data, error } = await supabase
          .from('notes')
          .insert({
            household_id: state.householdId,
            author_member_id: author && isUuid(author.id) ? author.id : null,
            author_name: created.authorName,
            title: created.title,
            blocks: created.blocks,
            pinned: created.pinned,
          })
          .select('id')
          .single();
        if (error || !data?.id) {
          get().showToast(`Gagal simpan catatan: ${error?.message ?? 'coba lagi ya'}`, 'error');
          return null;
        }
        created = { ...created, id: String(data.id) };
      }

      set((s) => ({ notes: [created, ...s.notes.filter((n) => n.id !== created.id)] }));
      get().awardPoints(15, 'new_note');
      return created;
    },

    deleteNote: async (id) => {
      set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
      if (supabase && isUuid(id)) {
        const { error } = await supabase.from('notes').delete().eq('id', id);
        if (error) {
          get().showToast(`Gagal hapus catatan: ${error.message}`);
          void get().syncRemoteData();
          return false;
        }
      }
      return true;
    },

    togglePinNote: (id) => {
      const target = get().notes.find((n) => n.id === id);
      const nextPinned = !target?.pinned;
      set((s) => ({
        notes: s.notes.map((n) => (n.id === id ? { ...n, pinned: nextPinned } : n)),
      }));
      if (supabase && isUuid(id)) {
        void (async () => {
          await supabase!.from('notes').update({ pinned: nextPinned }).eq('id', id);
        })();
      }
    },

    sendChatMessage: (body, kind = 'text', recipeId, replyTo) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      const state = get();
      const sender = state.members.find((m) => m.id === state.activeMemberId);
      const senderName = sender?.name ?? (toDisplayUsername(state.authEmail) || 'Keluarga');
      // Stable RFC4122 UUID from ms 0 -> zero FlatList key-swap flicker & clean cross-device dedup!
      const msgId = makeUuid();
      const compactReply = normalizeReplyRef(replyTo);
      const msg: ChatMessage = {
        id: msgId,
        senderMemberId: sender?.id ?? state.activeMemberId,
        senderName,
        body: trimmed,
        kind,
        recipeId,
        replyTo: compactReply,
        createdAt: nowTimeLabel(),
      };
      // Send clean human `body` + separate `replyTo` field so older v0.1.0 clients never see raw JSON!
      const sentP2P = webrtcBridge.sendMessage(msg);
      set((s) => ({ messages: [...s.messages, { ...msg, viaP2P: sentP2P }] }));
      get().awardPoints(5, 'daily_chat');

      if (supabase) {
        void (async () => {
          let hhId = get().householdId;
          if (!hhId) {
            const { data: hh } = await supabase!
              .from('households')
              .select('id')
              .eq('code', HOUSEHOLD_CODE)
              .maybeSingle();
            hhId = hh?.id ? String(hh.id) : null;
            if (hhId) set({ householdId: hhId });
          }
          if (!hhId) return;

          const baseRow: Record<string, unknown> = {
            id: msgId,
            household_id: hhId,
            sender_member_id: sender && isUuid(sender.id) ? sender.id : null,
            sender_name: msg.senderName,
            body: msg.body,
            kind: msg.kind,
            recipe_id: recipeId && isUuid(recipeId) ? recipeId : null,
          };

          const insertRow: Record<string, unknown> = compactReply
            ? { ...baseRow, reply_to: compactReply }
            : baseRow;

          const { error } = await supabase!.from('messages').insert(insertRow);

          if (error) {
            // Graceful fallback if migration 0003 (`reply_to` column) hasn't been executed yet
            if (compactReply && (error.code === 'PGRST204' || error.message.includes('reply_to'))) {
              const retry = await supabase!.from('messages').insert(baseRow);
              if (retry.error) {
                get().showToast(`Gagal simpan pesan: ${retry.error.message}`, 'error');
              }
              return;
            }
            get().showToast(`Gagal simpan pesan: ${error.message}`, 'error');
          }
        })();
      }
    },

    receiveChatMessage: (incoming) => {
      const decoded = decodeMessageBody(incoming.body);
      const msg: ChatMessage = {
        ...incoming,
        body: decoded.body,
        replyTo: incoming.replyTo ?? decoded.replyTo,
      };
      set((s) => {
        if (
          s.messages.some(
            (m) =>
              m.id === msg.id ||
              (m.senderName === msg.senderName &&
                m.body === msg.body &&
                m.createdAt === msg.createdAt),
          )
        ) {
          return s;
        }
        return { messages: [...s.messages, msg] };
      });
    },

    startCall: async (mode) => {
      set({
        activeCall: {
          state: 'calling',
          mode,
          peerName: 'Ruang Keluarga',
          muted: false,
          cameraOff: mode === 'audio',
          startedAt: Date.now(),
        },
      });
      const res = await webrtcBridge.startMediaCall(mode);
      if (!res.ok) {
        get().endCall();
        if (res.error) get().showToast(res.error);
      }
    },

    acceptCall: async () => {
      const call = get().activeCall;
      if (call.state !== 'ringing' || !call.peerId) return;
      const res = await webrtcBridge.answerMediaCall(call.peerId, call.mode);
      if (!res.ok) {
        get().endCall();
        if (res.error) get().showToast(res.error);
      }
    },

    toggleCallMute: () =>
      set((s) => {
        const nextMuted = !s.activeCall.muted;
        webrtcBridge.setAudioEnabled(!nextMuted);
        return { activeCall: { ...s.activeCall, muted: nextMuted } };
      }),

    toggleCallCamera: () =>
      set((s) => {
        const nextOff = !s.activeCall.cameraOff;
        webrtcBridge.setVideoEnabled(!nextOff);
        return { activeCall: { ...s.activeCall, cameraOff: nextOff } };
      }),

    endCall: () => {
      webrtcBridge.stopMediaCall();
      set({
        activeCall: {
          state: 'idle',
          mode: 'audio',
          peerName: 'Ruang Keluarga',
          muted: false,
          cameraOff: false,
          startedAt: null,
        },
        localMediaStream: null,
        remoteMediaStream: null,
      });
    },

    addGalleryPhoto: async (input) => {
      const state = get();
      const author = state.members.find((m) => m.id === state.activeMemberId);
      const authorName = author?.name ?? (toDisplayUsername(state.authEmail) || 'Keluarga');
      const spans: GalleryPhoto['span'][] = ['tall', 'square', 'square', 'wide'];
      const span = spans[state.gallery.length % spans.length];

      const uploaded = await uploadImageIfLocal(input.imageUrl, 'gallery');
      if (!uploaded.ok) {
        if (uploaded.errorMsg) get().showToast(uploaded.errorMsg, 'error');
        return null;
      }

      const tempId = makeId('g');
      let photo: GalleryPhoto = {
        id: tempId,
        imageUrl: uploaded.displayUrl,
        caption: input.caption.trim(),
        authorName,
        authorMemberId: author?.id ?? state.activeMemberId,
        kind: input.kind,
        span,
        likedBy: author ? [author.id] : [],
        comments: [],
        createdAt: nowTimeLabel(),
      };

      if (supabase) {
        let hhId = get().householdId;
        if (!hhId) {
          const { data: hh } = await supabase
            .from('households')
            .select('id')
            .eq('code', HOUSEHOLD_CODE)
            .maybeSingle();
          hhId = hh?.id ? String(hh.id) : null;
          if (hhId) set({ householdId: hhId });
        }
        if (!hhId) {
          get().showToast('Gagal upload foto. Cek koneksi internet kamu ya.', 'error');
          void removeStorageObjectIfOwned(uploaded.storedRef);
          return null;
        }
        const { data, error, status } = await supabase
          .from('gallery_photos')
          .insert({
            household_id: hhId,
            author_member_id: author && isUuid(author.id) ? author.id : null,
            author_name: photo.authorName,
            image_url: uploaded.storedRef,
            caption: photo.caption,
            kind: photo.kind,
            span: photo.span,
            liked_by: photo.likedBy,
          })
          .select('id')
          .single();
        if (error || !data?.id) {
          get().showToast(`Gagal upload foto: ${error?.message ?? 'coba lagi ya'}`, 'error');
          discardRejectedUpload(status, uploaded.storedRef);
          return null;
        }
        photo = { ...photo, id: String(data.id), imageUrl: uploaded.displayUrl };
      }

      set((s) => ({
        gallery: [photo, ...s.gallery.filter((g) => g.id !== photo.id)],
      }));
      get().awardPoints(20, 'gallery_photo');
      return photo;
    },

    deleteGalleryPhoto: async (photoId) => {
      const target = get().gallery.find((g) => g.id === photoId);
      set((s) => ({
        gallery: s.gallery.filter((g) => g.id !== photoId),
      }));

      if (supabase && isUuid(photoId)) {
        const { error } = await supabase.from('gallery_photos').delete().eq('id', photoId);
        if (error) {
          get().showToast(`Gagal hapus foto: ${error.message}`);
          void get().syncRemoteData();
          return false;
        }
        if (target?.imageUrl) {
          await removeStorageObjectIfOwned(target.imageUrl);
        }
      }

      return true;
    },

    toggleLikePhoto: (photoId) => {
      const memberId = get().activeMemberId;
      if (!memberId) return;
      let nextLikes: string[] | null = null;
      set((s) => ({
        gallery: s.gallery.map((g) => {
          if (g.id !== photoId) return g;
          const liked = g.likedBy.includes(memberId);
          nextLikes = liked
            ? g.likedBy.filter((x) => x !== memberId)
            : [...g.likedBy, memberId];
          return { ...g, likedBy: nextLikes };
        }),
      }));
      if (supabase && isUuid(photoId) && nextLikes) {
        const likesPayload = nextLikes;
        void (async () => {
          await supabase!
            .from('gallery_photos')
            .update({ liked_by: likesPayload })
            .eq('id', photoId);
        })();
      }
    },

    addPhotoComment: (photoId, body) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      const state = get();
      const author = state.members.find((m) => m.id === state.activeMemberId);
      const authorName = author?.name ?? 'Keluarga';
      set((s) => ({
        gallery: s.gallery.map((g) =>
          g.id === photoId
            ? {
                ...g,
                comments: [
                  ...g.comments,
                  { id: makeId('gc'), authorName, body: trimmed, createdAt: nowTimeLabel() },
                ],
              }
            : g,
        ),
      }));
      get().awardPoints(5, 'gallery_comment');
      if (supabase && state.householdId && isUuid(photoId)) {
        void (async () => {
          const { error } = await supabase!.from('gallery_comments').insert({
            household_id: state.householdId,
            photo_id: photoId,
            author_name: authorName,
            body: trimmed,
          });
          if (error) get().showToast(`Gagal kirim komentar: ${error.message}`);
        })();
      }
    },
  };
});
