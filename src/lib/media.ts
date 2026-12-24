import { useEffect, useState } from 'react';
import { CHUNK_BYTES, MEDIA_LIMITS, mediaKindOf } from '../../shared/rules';
import type { IconSize } from '../../shared/app';
import type { MediaPurpose } from '../../shared/types';
import { ApiError, getFile, post, putBytes } from './api';

const IMAGE_EDGE = 1600;

const openPicture = (file: File) =>
  createImageBitmap(file).catch(() => {
    throw new ApiError('file_type');
  });

async function saveCanvas(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new ApiError('file_type');
  return blob;
}

/** The middle square of a picture. */
function drawSquare(bitmap: ImageBitmap, edge: number): HTMLCanvasElement {
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = edge;
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, edge, edge);
  return canvas;
}

/** Shrinks photos before upload. GIFs are left alone because redrawing one keeps only its first frame. */
export async function prepareImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  const bitmap = await openPicture(file);
  const scale = Math.min(1, IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return saveCanvas(canvas, 'image/jpeg', 0.84);
}

/** Refuses a file the server would refuse, before spending the visitor's data on it. */
export function checkFile(file: Blob): 'image' | 'video' | 'audio' {
  const kind = mediaKindOf(file.type);
  if (!kind) throw new ApiError('file_type');
  if (file.size > MEDIA_LIMITS[kind]) throw new ApiError(`too_big_${kind}`);
  return kind;
}

const AVATAR_EDGE = 256;

/** Crops the middle square of a photo, the only part a profile picture shows. */
export async function prepareAvatar(file: File): Promise<Blob> {
  const bitmap = await openPicture(file);
  const canvas = drawSquare(bitmap, AVATAR_EDGE);
  bitmap.close();
  return saveCanvas(canvas, 'image/jpeg', 0.86);
}

/** The colour around a picture when its whole edge is about the same, as on a logo, or null for a photo. */
function edgeColor(canvas: HTMLCanvasElement): string | null {
  const { width } = canvas;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, width);
  const low = [255, 255, 255, 255];
  const high = [0, 0, 0, 0];
  for (let step = 0; step < width; step += 4) {
    for (const pixel of [step, (width - 1) * width + step, step * width, step * width + width - 1]) {
      for (let part = 0; part < 4; part++) {
        const value = data[pixel * 4 + part];
        low[part] = Math.min(low[part], value);
        high[part] = Math.max(high[part], value);
      }
    }
  }
  if (high[3] < 32) return APP_BACKGROUND;
  if (low[3] < 224 || low.some((value, part) => high[part] - value > 40)) return null;
  return `rgb(${low.slice(0, 3).map((value, part) => Math.round((value + high[part]) / 2)).join(' ')})`;
}

const APP_BACKGROUND = '#0a1519';

/**
 * The three pictures a phone needs for the icon. Phones cut the last one to a circle, so a logo is drawn
 * smaller on its own background colour, while a photo fills the whole of it.
 */
export async function prepareIcons(file: File): Promise<Record<IconSize, Blob>> {
  const bitmap = await openPicture(file);
  const large = drawSquare(bitmap, 512);
  const small = drawSquare(bitmap, 192);
  const cut = drawSquare(bitmap, 512);
  bitmap.close();
  const around = edgeColor(large);
  const context = cut.getContext('2d')!;
  context.fillStyle = around ?? APP_BACKGROUND;
  context.fillRect(0, 0, 512, 512);
  if (around) context.drawImage(large, 64, 64, 384, 384);
  else context.drawImage(large, 0, 0);
  const [any512, any192, maskable512] = await Promise.all([large, small, cut].map((canvas) => saveCanvas(canvas, 'image/png')));
  return { any512, any192, maskable512 };
}

export async function upload(
  file: Blob,
  purpose: MediaPurpose,
  target: { to?: string; roomId?: string } = {}
): Promise<string> {
  checkFile(file);
  const { id } = await post<{ id: string }>('media', { purpose, type: file.type, size: file.size, ...target });
  for (let start = 0, part = 0; start < file.size; start += CHUNK_BYTES, part++) {
    await putBytes(`media/${id}/${part}`, file.slice(start, start + CHUNK_BYTES));
  }
  return id;
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
};

/** Puts a file of the chat into the device's downloads. */
export async function download(mediaId: string): Promise<void> {
  const blob = await getFile(mediaId);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `chat-${mediaId.slice(0, 8)}.${EXTENSIONS[blob.type.split(';')[0]] ?? 'bin'}`;
  link.click();
  // Phones read the file a moment after the press.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Media needs the visitor's credentials, so it is fetched here instead of through a plain src. */
export function useMediaUrl(mediaId: string | null, wanted = true) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!mediaId || !wanted) return;
    let current = true;
    let created: string | null = null;
    setFailed(false);
    getFile(mediaId)
      .then((blob) => {
        if (!current) return;
        created = URL.createObjectURL(blob);
        setUrl(created);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
      setUrl(null);
      if (created) URL.revokeObjectURL(created);
    };
  }, [mediaId, wanted]);

  return { url, failed };
}

// AAC first: every current browser plays it, while older iPhones cannot play WebM.
const RECORDING_TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
export const RECORDING_MAX_SECONDS = 120;

export interface Recording {
  /** Ends the recording and returns the audio. */
  finish(): Promise<Blob>;
  cancel(): void;
}

export async function startRecording(): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new ApiError('mic_denied');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => {
    throw new ApiError('mic_denied');
  });
  const mimeType = RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 48_000 } : undefined);
  const parts: Blob[] = [];
  recorder.ondataavailable = (event) => event.data.size > 0 && parts.push(event.data);
  const release = () => stream.getTracks().forEach((track) => track.stop());
  recorder.start(1000);

  return {
    finish: () =>
      new Promise((resolve) => {
        const done = () => {
          release();
          resolve(new Blob(parts, { type: recorder.mimeType.split(';')[0] }));
        };
        if (recorder.state === 'inactive') return done();
        recorder.onstop = done;
        recorder.stop();
      }),
    cancel: () => {
      if (recorder.state !== 'inactive') recorder.stop();
      release();
    },
  };
}
