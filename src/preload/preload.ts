import { contextBridge, ipcRenderer } from 'electron';
import { ApiKeyInfo, ApiKeyResult } from '../main/services/credentials/ApiKeyStorage';
import { MediaItem, ImportResult, MediaLibrary } from '../shared/types/media';
import { MEDIA_CHANNELS } from '../main/ipc/media';

contextBridge.exposeInMainWorld('api', {
  ping: () => ipcRenderer.invoke('ping'),
  handleVideoFile: (filePath: string) => ipcRenderer.invoke('handle-video-file', filePath),
  onVideoLoaded: (callback: (event: any, filePath: string) => void) => 
    ipcRenderer.on('video-loaded', callback),
  onVideoError: (callback: (event: any, error: string) => void) => 
    ipcRenderer.on('video-error', callback),
  
  // File dialog
  showOpenDialog: () => ipcRenderer.invoke('show-open-dialog'),
  
  // Transcription APIs
  setApiKey: (service: string, apiKey: string) => 
    ipcRenderer.invoke('set-api-key', service, apiKey),
  setPreferredService: (service: string) =>
    ipcRenderer.invoke('set-preferred-service', service),
  setDefaultLanguage: (language: string) =>
    ipcRenderer.invoke('set-default-language', language),
  getTranscriptionServices: () =>
    ipcRenderer.invoke('get-transcription-services'),
  transcribeVideo: (filePath: string, options = {}) => 
    ipcRenderer.invoke('transcribe-video', filePath, options),
  cancelTranscription: () => 
    ipcRenderer.invoke('cancel-transcription'),
  
  // Event listeners
  onTranscriptionProgress: (callback: (event: any, progress: any) => void) => 
    ipcRenderer.on('transcription-progress', callback),
  onTranscriptionComplete: (callback: (event: any, result: any) => void) => 
    ipcRenderer.on('transcription-complete', callback),
  onTranscriptionError: (callback: (event: any, error: string) => void) => 
    ipcRenderer.on('transcription-error', callback),
    
  // API Key Management
  apiKey: {
    set: (service: string, apiKey: string) => 
      ipcRenderer.invoke('api-key:set', service, apiKey),
    get: (service: string) => 
      ipcRenderer.invoke('api-key:get', service),
    delete: (service: string) => 
      ipcRenderer.invoke('api-key:delete', service),
    exists: (service: string) => 
      ipcRenderer.invoke('api-key:exists', service),
    list: () => 
      ipcRenderer.invoke('api-key:list'),
    validate: (service: string, apiKey: string) => 
      ipcRenderer.invoke('api-key:validate', service, apiKey),
  },
  
  // Local Python sidecar (WhisperX transcription, EDL export, AI)
  sidecar: {
    start: () => ipcRenderer.invoke('sidecar:start'),
    status: () => ipcRenderer.invoke('sidecar:status'),
    probe: (path: string) => ipcRenderer.invoke('sidecar:probe', path),
    transcribe: (payload: object) => ipcRenderer.invoke('sidecar:transcribe', payload),
    job: (jobId: string) => ipcRenderer.invoke('sidecar:job', jobId),
    cancelJob: (jobId: string) => ipcRenderer.invoke('sidecar:job-cancel', jobId),
    keptRanges: (payload: object) => ipcRenderer.invoke('sidecar:kept-ranges', payload),
    detectGaps: (payload: object) => ipcRenderer.invoke('sidecar:detect-gaps', payload),
    detectFillers: (payload: object) => ipcRenderer.invoke('sidecar:detect-fillers', payload),
    export: (payload: object) => ipcRenderer.invoke('sidecar:export', payload),
    remux: (payload: object) => ipcRenderer.invoke('sidecar:remux', payload),
    captions: (payload: object) => ipcRenderer.invoke('sidecar:captions', payload),
    aiChat: (payload: object) => ipcRenderer.invoke('sidecar:ai-chat', payload),
    ollamaModels: () => ipcRenderer.invoke('sidecar:ollama-models'),
    unloadAsr: () => ipcRenderer.invoke('sidecar:unload-asr'),
  },

  // Application settings
  settings: {
    getAll: () => ipcRenderer.invoke('settings:get-all'),
    update: (settings: object) => ipcRenderer.invoke('settings:update', settings),
    reset: () => ipcRenderer.invoke('settings:reset'),
    getTranscription: () => ipcRenderer.invoke('settings:get-transcription'),
    updateTranscription: (s: object) => ipcRenderer.invoke('settings:update-transcription', s),
    getApplication: () => ipcRenderer.invoke('settings:get-application'),
    updateApplication: (s: object) => ipcRenderer.invoke('settings:update-application', s),
    getExport: () => ipcRenderer.invoke('settings:get-export'),
    updateExport: (s: object) => ipcRenderer.invoke('settings:update-export', s),
    getAppearance: () => ipcRenderer.invoke('settings:get-appearance'),
    updateAppearance: (s: object) => ipcRenderer.invoke('settings:update-appearance', s),
  },

  // Waveform generation
  waveform: {
    generate: (filePath: string, options?: object) =>
      ipcRenderer.invoke('waveform:generate', filePath, options),
    checkCache: (filePath: string, options?: object) =>
      ipcRenderer.invoke('waveform:check-cache', filePath, options),
    clearCache: () => ipcRenderer.invoke('waveform:clear-cache'),
    clearCacheForFile: (filePath: string) =>
      ipcRenderer.invoke('waveform:clear-cache-for-file', filePath),
    onProgress: (channel: string, callback: (progress: number) => void) => {
      if (channel.startsWith('waveform:')) {
        ipcRenderer.on(channel, (_event, progress: number) => callback(progress));
      }
    },
    offProgress: (channel: string) => {
      if (channel.startsWith('waveform:')) {
        ipcRenderer.removeAllListeners(channel);
      }
    },
  },

  // Recording (screen sources + chunked file writer)
  recording: {
    getSources: () => ipcRenderer.invoke('recording:get-sources'),
    begin: (opts?: object) => ipcRenderer.invoke('recording:begin', opts || {}),
    append: (id: string, chunk: ArrayBuffer) => ipcRenderer.invoke('recording:append', id, chunk),
    end: (id: string) => ipcRenderer.invoke('recording:end', id),
    discard: (id: string) => ipcRenderer.invoke('recording:discard', id),
  },

  // Media Management
  media: {
    importFile: (filePath: string, options?: { generateThumbnails?: boolean; extractMetadata?: boolean }) =>
      ipcRenderer.invoke(MEDIA_CHANNELS.IMPORT_FILE, filePath, options) as Promise<ImportResult>,
    importFiles: (filePaths: string[], options?: { generateThumbnails?: boolean; extractMetadata?: boolean }) =>
      ipcRenderer.invoke(MEDIA_CHANNELS.IMPORT_FILES, filePaths, options) as Promise<ImportResult[]>,
    getLibrary: () =>
      ipcRenderer.invoke(MEDIA_CHANNELS.GET_LIBRARY) as Promise<MediaLibrary>,
    getItem: (id: string) =>
      ipcRenderer.invoke(MEDIA_CHANNELS.GET_ITEM, id) as Promise<MediaItem | undefined>,
    getByType: (type: 'video' | 'audio' | 'image') =>
      ipcRenderer.invoke(MEDIA_CHANNELS.GET_BY_TYPE, type) as Promise<MediaItem[]>,
    search: (query: string) =>
      ipcRenderer.invoke(MEDIA_CHANNELS.SEARCH, query) as Promise<MediaItem[]>,
    delete: (id: string) =>
      ipcRenderer.invoke(MEDIA_CHANNELS.DELETE, id) as Promise<boolean>,
    validate: (id: string) =>
      ipcRenderer.invoke(MEDIA_CHANNELS.VALIDATE, id) as Promise<boolean>,
    showImportDialog: () =>
      ipcRenderer.invoke(MEDIA_CHANNELS.SHOW_IMPORT_DIALOG) as Promise<MediaItem[]>,
  }
});