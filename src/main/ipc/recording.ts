/**
 * Recording support (main-process side).
 *
 * - Screen/window enumeration via desktopCapturer (main-only since Electron 17);
 *   the renderer feeds the chosen source id to getUserMedia.
 * - Chunked recording writer: MediaRecorder blobs stream here as ArrayBuffers
 *   and append to a WriteStream, so hour-long takes never sit in renderer
 *   memory. Files land in <Videos>/Vid Studio Recordings/.
 */

import { app, desktopCapturer, ipcMain } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

export const RECORDING_CHANNELS = {
  GET_SOURCES: 'recording:get-sources',
  BEGIN: 'recording:begin',
  APPEND: 'recording:append',
  END: 'recording:end',
  DISCARD: 'recording:discard',
} as const;

interface ActiveRecording {
  filePath: string;
  stream: fs.WriteStream;
  bytes: number;
}

const active = new Map<string, ActiveRecording>();

function recordingsDir(): string {
  const dir = path.join(app.getPath('videos'), 'Vid Studio Recordings');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function timestampName(prefix: string, ext: string): string {
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  return `${prefix} ${stamp}.${ext}`;
}

export function setupRecordingIPC(): void {
  ipcMain.handle(RECORDING_CHANNELS.GET_SOURCES, async () => {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 320, height: 180 },
      fetchWindowIcons: false,
    });
    return sources.map((s) => ({
      id: s.id,
      name: s.name,
      kind: s.id.startsWith('screen') ? 'screen' : 'window',
      thumbnail: s.thumbnail.toDataURL(),
    }));
  });

  ipcMain.handle(
    RECORDING_CHANNELS.BEGIN,
    (_e, opts: { prefix?: string; ext?: string }) => {
      const filePath = path.join(
        recordingsDir(),
        timestampName(opts.prefix || 'Recording', opts.ext || 'webm')
      );
      const id = `rec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      active.set(id, {
        filePath,
        stream: fs.createWriteStream(filePath),
        bytes: 0,
      });
      return { id, filePath };
    }
  );

  ipcMain.handle(RECORDING_CHANNELS.APPEND, async (_e, id: string, chunk: ArrayBuffer) => {
    const rec = active.get(id);
    if (!rec) throw new Error(`unknown recording: ${id}`);
    const buf = Buffer.from(chunk);
    rec.bytes += buf.length;
    await new Promise<void>((resolve, reject) => {
      rec.stream.write(buf, (err) => (err ? reject(err) : resolve()));
    });
    return { bytes: rec.bytes };
  });

  ipcMain.handle(RECORDING_CHANNELS.END, async (_e, id: string) => {
    const rec = active.get(id);
    if (!rec) throw new Error(`unknown recording: ${id}`);
    active.delete(id);
    await new Promise<void>((resolve, reject) => {
      rec.stream.end((err?: Error | null) => (err ? reject(err) : resolve()));
    });
    return { filePath: rec.filePath, bytes: rec.bytes };
  });

  ipcMain.handle(RECORDING_CHANNELS.DISCARD, async (_e, id: string) => {
    const rec = active.get(id);
    if (!rec) return { discarded: false };
    active.delete(id);
    await new Promise<void>((resolve) => rec.stream.end(() => resolve()));
    await fs.promises.unlink(rec.filePath).catch(() => undefined);
    return { discarded: true };
  });
}

export function teardownRecordingIPC(): void {
  Object.values(RECORDING_CHANNELS).forEach((c) => ipcMain.removeHandler(c));
  for (const [, rec] of active) {
    rec.stream.end();
  }
  active.clear();
}
