import type { EventProposal, UserRole } from '../types/index.ts';
import { getEffectiveEventStatus } from './slotBidding.ts';

export const DEFAULT_BAR_PHOTO = '/images/default-bar.jpg';
export const DEFAULT_MUSICIAN_PHOTO = '/images/default-musician.jpg';
export const DEFAULT_EVENT_PHOTO = DEFAULT_BAR_PHOTO;

export const MAX_EVENT_PHOTO_LENGTH = 180000;
export const MAX_PROFILE_PHOTO_LENGTH = MAX_EVENT_PHOTO_LENGTH;

const DATA_IMAGE_REGEX = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const LOCAL_RELATIVE_IMAGE_REGEX = /^\/(?!\/)[A-Za-z0-9._/-]+$/;

export function validateEventPhotoInput(rawUrl?: string | null): {
  valid: boolean;
  sanitized?: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Subí una foto o ingresá un enlace válido (https://...).',
    };
  }
  if (trimmed.length > MAX_EVENT_PHOTO_LENGTH) {
    return {
      valid: false,
      error: 'La imagen supera el tamaño permitido. Probá con otra foto o un enlace https://.',
    };
  }
  if (DATA_IMAGE_REGEX.test(trimmed)) {
    return { valid: true, sanitized: trimmed };
  }
  if (LOCAL_RELATIVE_IMAGE_REGEX.test(trimmed) && !trimmed.includes('..')) {
    return { valid: true, sanitized: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { valid: true, sanitized: trimmed };
    }
  } catch {
    // fall through to error
  }
  return {
    valid: false,
    error: 'Formato de imagen inválido. Usá una foto JPG/PNG/WebP o un enlace https://.',
  };
}

export function resolveEventPhotoUrl(
  rawUrl?: string | null,
  fallbackUrl: string = DEFAULT_EVENT_PHOTO
): string {
  const checked = validateEventPhotoInput(rawUrl);
  if (checked.valid && checked.sanitized) {
    return checked.sanitized;
  }
  const fallbackChecked = validateEventPhotoInput(fallbackUrl);
  return fallbackChecked.valid && fallbackChecked.sanitized
    ? fallbackChecked.sanitized
    : DEFAULT_EVENT_PHOTO;
}

export function canActorEditEventPhoto(params: {
  event: EventProposal;
  role: UserRole;
  venueId?: string;
  musicianId?: string;
  nowMs?: number;
}): boolean {
  const { event, role, venueId, musicianId, nowMs = Date.now() } = params;
  const eff = getEffectiveEventStatus(event, nowMs);
  if (eff === 'archivado' || eff === 'cancelada') {
    return false;
  }

  if (role === 'bar') {
    if (!venueId || event.venueId !== venueId) {
      return false;
    }
    if (event.isDirectEvent && event.directCreatorRole === 'musico') {
      return false;
    }
    return true;
  }

  if (role === 'musico') {
    if (!musicianId) return false;
    if (event.isDirectEvent && event.directCreatorRole === 'musico') {
      return event.directCreatorId === musicianId;
    }
    if (event.originType === 'musico') {
      return event.slots.some((s) => s.assignedMusicianId === musicianId);
    }
    return false;
  }

  return false;
}

export async function compressEventPhotoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Seleccioná un archivo de imagen válido (JPG, PNG o WebP).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('La imagen seleccionada supera los 12 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer la imagen seleccionada.'));
      }
    };
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo procesar el archivo de imagen.'));
    image.src = rawDataUrl;
  });

  const attemptEncode = (maxDim: number, quality: number): string => {
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || maxDim) * scale));
    const height = Math.max(1, Math.round((img.height || maxDim) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el compresor de imagen.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  };

  let encoded = attemptEncode(720, 0.72);
  if (encoded.length > MAX_EVENT_PHOTO_LENGTH) {
    encoded = attemptEncode(560, 0.6);
  }
  if (encoded.length > MAX_EVENT_PHOTO_LENGTH) {
    encoded = attemptEncode(440, 0.5);
  }
  if (encoded.length > MAX_EVENT_PHOTO_LENGTH) {
    throw new Error('La foto sigue siendo muy pesada tras comprimirla. Probá con otra imagen.');
  }
  return encoded;
}
