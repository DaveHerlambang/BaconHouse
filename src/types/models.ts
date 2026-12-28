export type ThemeId = 'pandan' | 'biru' | 'jati';
export type AppearanceMode = 'system' | 'light' | 'dark';

export type LanguageMode = 'system' | 'id' | 'en';
export type ResolvedLanguage = 'id' | 'en';

export interface Member {
  id: string;
  name: string;
  roleId: string;
  roleEn: string;
  initial: string;
  color: string;
  avatarUrl?: string;
  points: number;
  online: boolean;
}

export interface RecipeIngredient {
  name: string;
  amount: number | null;
  unit: string;
  fridgeKey?: string;
}

export interface RecipeStep {
  text: string;
  timerMinutes?: number;
}

export interface RecipeNote {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface Recipe {
  id: string;
  title: string;
  authorName: string;
  authorMemberId: string;
  cookMinutes: number;
  baseServings: number;
  photoUrl: string;
  isTonightPick: boolean;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  notes: RecipeNote[];
  createdAt: string;
}

export type RichBlockType = 'p' | 'h' | 'li';

export interface RichBlock {
  id: string;
  type: RichBlockType;
  text: string;
  bold?: boolean;
  italic?: boolean;
  highlight?: boolean;
}

export interface FamilyNote {
  id: string;
  title: string;
  authorName: string;
  authorMemberId: string;
  blocks: RichBlock[];
  pinned: boolean;
  updatedAt: string;
}

export interface ChatReplyRef {
  id: string;
  senderName: string;
  body: string;
}

export interface ChatMessage {
  id: string;
  senderMemberId: string;
  senderName: string;
  body: string;
  kind: 'text' | 'recipe_card' | 'voice';
  recipeId?: string;
  replyTo?: ChatReplyRef;
  viaP2P?: boolean;
  createdAt: string;
}

export interface GalleryComment {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface GalleryPhoto {
  id: string;
  imageUrl: string;
  caption: string;
  authorName: string;
  authorMemberId: string;
  kind: 'dish' | 'moment';
  span: 'tall' | 'wide' | 'square';
  likedBy: string[];
  comments: GalleryComment[];
  createdAt: string;
}

export interface BaconEvent {
  id: number;
  mood: 'happy' | 'idle' | 'snooze';
  message?: string;
}

export type CallState = 'idle' | 'calling' | 'ringing' | 'connected';

export interface ActiveCall {
  state: CallState;
  mode: 'audio' | 'video';
  peerName: string;
  muted: boolean;
  cameraOff: boolean;
  startedAt: number | null;
}
