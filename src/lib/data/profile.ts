'use client';

import { getDb, metaGet, metaSet } from '@/lib/offline/db';
import { enqueue } from '@/lib/offline/outbox';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { notifyChange, signOutLocal } from '@/lib/data/repo';
import { uuid } from '@/lib/utils';
import type { Profile, ProfileLinks } from '@/types/database';

export { signOutLocal };

/**
 * The learner's own profile.
 *
 * Stored in `meta` rather than its own object store: there is exactly one row,
 * it is small, and a store with a single key adds a migration for nothing.
 */

const META_PROFILE = 'profile';
const AVATAR_BUCKET = 'avatars';
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export interface LocalProfile
  extends Pick<
    Profile,
    'full_name' | 'handle' | 'headline' | 'bio' | 'city' | 'avatar_url' | 'links'
  > {
  updated_at: string;
}

const EMPTY: LocalProfile = {
  full_name: null,
  handle: null,
  headline: null,
  bio: null,
  city: null,
  avatar_url: null,
  links: {},
  updated_at: '0',
};

export async function getProfile(): Promise<LocalProfile> {
  const stored = await metaGet<LocalProfile>(META_PROFILE);
  if (stored) return { ...EMPTY, ...stored };

  /*
   * First run. The name may already be known from sign-up, which was collected
   * before this screen existed — carry it over so the field is not blank for
   * someone who already typed it once.
   */
  const name = await metaGet<string>('user.name');
  return { ...EMPTY, full_name: name ?? null };
}

export async function saveProfile(patch: Partial<LocalProfile>): Promise<LocalProfile> {
  const current = await getProfile();
  const next: LocalProfile = {
    ...current,
    ...patch,
    links: (patch.links ?? current.links) as ProfileLinks,
    updated_at: new Date().toISOString(),
  };

  await metaSet(META_PROFILE, next);
  // The shell reads the display name from here, so keep the two in step.
  if (next.full_name) await metaSet('user.name', next.full_name);

  await enqueue({
    kind: 'profile.save',
    groupKey: 'profile',
    payload: {
      full_name: next.full_name,
      handle: next.handle,
      headline: next.headline,
      bio: next.bio,
      city: next.city,
      avatar_url: next.avatar_url,
      links: next.links as Record<string, string>,
    },
  });

  notifyChange();
  return next;
}

export interface AvatarOutcome {
  ok: boolean;
  url?: string | null;
  error?: string;
}

/**
 * Uploads an avatar.
 *
 * With no project configured there is no bucket, so the image becomes a data URL
 * held in `meta`. That is acceptable only because the size is capped hard: a
 * 2 MB ceiling keeps the row small enough that IndexedDB does not care, and it
 * means the demo shows a real picture instead of a broken one.
 */
export async function uploadAvatar(file: File): Promise<AvatarOutcome> {
  if (file.size > MAX_AVATAR_BYTES) {
    return { ok: false, error: 'الصورة أكبر من ٢ ميجابايت.' };
  }
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'الملف ليس صورة.' };
  }

  const supabase = getSupabaseBrowser();

  if (!supabase || !isSupabaseConfigured) {
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
    if (!dataUrl) return { ok: false, error: 'تعذّر قراءة الصورة.' };
    return { ok: true, url: dataUrl };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'تحتاج تسجيل الدخول.' };

  const extension = file.name.split('.').pop()?.toLowerCase() ?? 'png';
  const path = `${user.id}/${uuid()}.${extension}`;

  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: true });

  if (error) return { ok: false, error: error.message };

  const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  return { ok: true, url: data.publicUrl };
}

/** Pulls the server copy over the local one. Called from `refreshFromServer`. */
export async function hydrateProfileFromServer(): Promise<void> {
  const supabase = getSupabaseBrowser();
  const db = await getDb();
  if (!supabase || !db || !isSupabaseConfigured) return;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data } = await supabase
    .from('profiles')
    .select('full_name, handle, headline, bio, city, avatar_url, links, updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (!data) return;

  const local = await getProfile();
  // Last write wins, and an unsent local edit is newer than what the server has.
  if (local.updated_at > (data.updated_at ?? '0')) return;

  await metaSet(META_PROFILE, {
    full_name: data.full_name,
    handle: data.handle,
    headline: data.headline,
    bio: data.bio,
    city: data.city,
    avatar_url: data.avatar_url,
    links: data.links ?? {},
    updated_at: data.updated_at ?? new Date().toISOString(),
  } satisfies LocalProfile);

  if (data.full_name) await metaSet('user.name', data.full_name);
}
