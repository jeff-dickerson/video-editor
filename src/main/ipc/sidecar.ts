/**
 * IPC bridge renderer ↔ Python sidecar. All HTTP happens in the main process
 * so cloud API keys (looked up from CredentialManager by provider name) are
 * injected here and never cross into the renderer.
 */

import { ipcMain } from 'electron';
import { CredentialManager } from '../services/credentials/CredentialManager';
import { sidecarManager } from '../services/sidecar/SidecarManager';

export const SIDECAR_CHANNELS = {
  STATUS: 'sidecar:status',
  START: 'sidecar:start',
  PROBE: 'sidecar:probe',
  TRANSCRIBE: 'sidecar:transcribe',
  JOB: 'sidecar:job',
  JOB_CANCEL: 'sidecar:job-cancel',
  KEPT_RANGES: 'sidecar:kept-ranges',
  DETECT_GAPS: 'sidecar:detect-gaps',
  DETECT_FILLERS: 'sidecar:detect-fillers',
  EXPORT: 'sidecar:export',
  REMUX: 'sidecar:remux',
  CAPTIONS: 'sidecar:captions',
  AI_CHAT: 'sidecar:ai-chat',
  OLLAMA_MODELS: 'sidecar:ollama-models',
  UNLOAD_ASR: 'sidecar:unload-asr',
} as const;

/** Providers whose requests need a stored key injected. */
async function withProviderKey<T extends { provider?: string; api_key?: string }>(
  payload: T
): Promise<T> {
  const provider = payload.provider ?? 'ollama';
  if (provider === 'ollama' || payload.api_key) return payload;
  const key = await CredentialManager.getInstance().getApiKey(provider);
  return key ? { ...payload, api_key: key } : payload;
}

export function setupSidecarIPC(): void {
  ipcMain.handle(SIDECAR_CHANNELS.START, async () => {
    await sidecarManager.start();
    return sidecarManager.status();
  });

  ipcMain.handle(SIDECAR_CHANNELS.STATUS, () => sidecarManager.status());

  ipcMain.handle(SIDECAR_CHANNELS.PROBE, (_e, path: string) =>
    sidecarManager.request('GET', `/probe?path=${encodeURIComponent(path)}`)
  );

  ipcMain.handle(SIDECAR_CHANNELS.TRANSCRIBE, (_e, payload: Record<string, unknown>) =>
    sidecarManager.request('POST', '/transcribe', payload)
  );

  ipcMain.handle(SIDECAR_CHANNELS.JOB, (_e, jobId: string) =>
    sidecarManager.request('GET', `/jobs/${jobId}`)
  );

  ipcMain.handle(SIDECAR_CHANNELS.JOB_CANCEL, (_e, jobId: string) =>
    sidecarManager.request('POST', `/jobs/${jobId}/cancel`)
  );

  ipcMain.handle(SIDECAR_CHANNELS.KEPT_RANGES, (_e, payload: Record<string, unknown>) =>
    sidecarManager.request('POST', '/edl/kept-ranges', payload)
  );

  ipcMain.handle(SIDECAR_CHANNELS.DETECT_GAPS, (_e, payload: Record<string, unknown>) =>
    sidecarManager.request('POST', '/detect/gaps', payload)
  );

  ipcMain.handle(
    SIDECAR_CHANNELS.DETECT_FILLERS,
    async (_e, payload: { provider?: string; api_key?: string }) =>
      sidecarManager.request('POST', '/detect/fillers', await withProviderKey(payload))
  );

  ipcMain.handle(SIDECAR_CHANNELS.EXPORT, (_e, payload: Record<string, unknown>) =>
    sidecarManager.request('POST', '/export', payload)
  );

  ipcMain.handle(SIDECAR_CHANNELS.REMUX, (_e, payload: Record<string, unknown>) =>
    sidecarManager.request('POST', '/media/remux', payload)
  );

  ipcMain.handle(SIDECAR_CHANNELS.CAPTIONS, (_e, payload: Record<string, unknown>) =>
    sidecarManager.request('POST', '/captions', payload)
  );

  ipcMain.handle(
    SIDECAR_CHANNELS.AI_CHAT,
    async (_e, payload: { provider?: string; api_key?: string }) =>
      sidecarManager.request('POST', '/ai/chat', await withProviderKey(payload))
  );

  ipcMain.handle(SIDECAR_CHANNELS.OLLAMA_MODELS, () =>
    sidecarManager.request('GET', '/ai/ollama/models')
  );

  ipcMain.handle(SIDECAR_CHANNELS.UNLOAD_ASR, () =>
    sidecarManager.request('POST', '/asr/unload')
  );
}

export function teardownSidecarIPC(): void {
  Object.values(SIDECAR_CHANNELS).forEach((channel) => ipcMain.removeHandler(channel));
  sidecarManager.stop();
}
