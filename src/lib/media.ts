import { useEffect, useState } from 'react';
import { CHUNK_BYTES, MEDIA_LIMITS, mediaKindOf } from '../../shared/rules';
import type { MediaPurpose } from '../../shared/types';
import { ApiError, getFile, post, putBytes } from './api';

const IMAGE_EDGE = 1600;

/** Shrinks photos before upload. GIFs are left alone because redrawing one keeps only its first frame. */
export async function prepareImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ApiError('file_type');
  }
  const scale = Math.min(1, IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84));
  if (!blob) throw new ApiError('file_type');
  return blob;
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
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ApiError('file_type');
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = AVATAR_EDGE;
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_EDGE, AVATAR_EDGE);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) throw new ApiError('file_type');
  return blob;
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
