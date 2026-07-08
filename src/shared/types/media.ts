export type MediaType = 'video' | 'audio' | 'image';

export interface MediaMetadata {
  duration?: number;
  width?: number;
  height?: number;
  fps?: number;
  bitrate?: number;
  codec?: string;
}

export interface MediaItem {
  id: string;
  name: string;
  path: string;
  type: MediaType;
  size: number;
  duration?: number;
  thumbnail?: string;
  importedAt: number;
  metadata?: MediaMetadata;
}

export interface ImportOptions {
  generateThumbnails?: boolean;
  extractMetadata?: boolean;
}

export interface ImportResult {
  success: boolean;
  mediaItem?: MediaItem;
  error?: string;
}

export interface MediaLibrary {
  items: MediaItem[];
  lastUpdated: number;
}

export const SUPPORTED_VIDEO_EXTENSIONS = ['mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v'];
export const SUPPORTED_AUDIO_EXTENSIONS = ['mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac'];
export const SUPPORTED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];

export function getMediaTypeFromExtension(filename: string): MediaType | null {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (!ext) return null;
  
  if (SUPPORTED_VIDEO_EXTENSIONS.includes(ext)) return 'video';
  if (SUPPORTED_AUDIO_EXTENSIONS.includes(ext)) return 'audio';
  if (SUPPORTED_IMAGE_EXTENSIONS.includes(ext)) return 'image';
  
  return null;
}

export function isMediaFile(filename: string): boolean {
  return getMediaTypeFromExtension(filename) !== null;
}

export function getMediaFilter(): { name: string; extensions: string[] }[] {
  return [
    { name: 'All Media', extensions: [...SUPPORTED_VIDEO_EXTENSIONS, ...SUPPORTED_AUDIO_EXTENSIONS, ...SUPPORTED_IMAGE_EXTENSIONS] },
    { name: 'Videos', extensions: SUPPORTED_VIDEO_EXTENSIONS },
    { name: 'Audio', extensions: SUPPORTED_AUDIO_EXTENSIONS },
    { name: 'Images', extensions: SUPPORTED_IMAGE_EXTENSIONS }
  ];
}