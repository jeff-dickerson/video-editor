const { contextBridge, ipcRenderer } = require('electron');

// Runtime preload bridge. Keep in sync with preload.ts (typed mirror) —
// this file is what main/index.ts copies next to the webpack output and
// loads into the BrowserWindow.
contextBridge.exposeInMainWorld('api', {
  ping: () => ipcRenderer.invoke('ping'),
  handleVideoFile: (filePath) => ipcRenderer.invoke('handle-video-file', filePath),
  onVideoLoaded: (callback) => ipcRenderer.on('video-loaded', callback),
  onVideoError: (callback) => ipcRenderer.on('video-error', callback),

  // File dialog
  showOpenDialog: () => ipcRenderer.invoke('show-open-dialog'),

  // Transcription APIs (legacy cloud providers)
  setApiKey: (service, apiKey) => ipcRenderer.invoke('set-api-key', service, apiKey),
  setPreferredService: (service) => ipcRenderer.invoke('set-preferred-service', service),
  setDefaultLanguage: (language) => ipcRenderer.invoke('set-default-language', language),
  getTranscriptionServices: () => ipcRenderer.invoke('get-transcription-services'),
  transcribeVideo: (filePath, options = {}) => ipcRenderer.invoke('transcribe-video', filePath, options),
  cancelTranscription: () => ipcRenderer.invoke('cancel-transcription'),

  // Event listeners
  onTranscriptionProgress: (callback) => ipcRenderer.on('transcription-progress', callback),
  onTranscriptionComplete: (callback) => ipcRenderer.on('transcription-complete', callback),
  onTranscriptionError: (callback) => ipcRenderer.on('transcription-error', callback),

  // API Key Management
  apiKey: {
    set: (service, apiKey) => ipcRenderer.invoke('api-key:set', service, apiKey),
    get: (service) => ipcRenderer.invoke('api-key:get', service),
    delete: (service) => ipcRenderer.invoke('api-key:delete', service),
    exists: (service) => ipcRenderer.invoke('api-key:exists', service),
    list: () => ipcRenderer.invoke('api-key:list'),
    validate: (service, apiKey) => ipcRenderer.invoke('api-key:validate', service, apiKey),
  },

  // Local Python sidecar (WhisperX transcription, EDL export, AI)
  sidecar: {
    start: () => ipcRenderer.invoke('sidecar:start'),
    status: () => ipcRenderer.invoke('sidecar:status'),
    probe: (path) => ipcRenderer.invoke('sidecar:probe', path),
    transcribe: (payload) => ipcRenderer.invoke('sidecar:transcribe', payload),
    job: (jobId) => ipcRenderer.invoke('sidecar:job', jobId),
    cancelJob: (jobId) => ipcRenderer.invoke('sidecar:job-cancel', jobId),
    keptRanges: (payload) => ipcRenderer.invoke('sidecar:kept-ranges', payload),
    detectGaps: (payload) => ipcRenderer.invoke('sidecar:detect-gaps', payload),
    detectFillers: (payload) => ipcRenderer.invoke('sidecar:detect-fillers', payload),
    export: (payload) => ipcRenderer.invoke('sidecar:export', payload),
    remux: (payload) => ipcRenderer.invoke('sidecar:remux', payload),
    captions: (payload) => ipcRenderer.invoke('sidecar:captions', payload),
    aiChat: (payload) => ipcRenderer.invoke('sidecar:ai-chat', payload),
    ollamaModels: () => ipcRenderer.invoke('sidecar:ollama-models'),
    unloadAsr: () => ipcRenderer.invoke('sidecar:unload-asr'),
  },

  // Application settings
  settings: {
    getAll: () => ipcRenderer.invoke('settings:get-all'),
    update: (settings) => ipcRenderer.invoke('settings:update', settings),
    reset: () => ipcRenderer.invoke('settings:reset'),
    getTranscription: () => ipcRenderer.invoke('settings:get-transcription'),
    updateTranscription: (s) => ipcRenderer.invoke('settings:update-transcription', s),
    getApplication: () => ipcRenderer.invoke('settings:get-application'),
    updateApplication: (s) => ipcRenderer.invoke('settings:update-application', s),
    getExport: () => ipcRenderer.invoke('settings:get-export'),
    updateExport: (s) => ipcRenderer.invoke('settings:update-export', s),
    getAppearance: () => ipcRenderer.invoke('settings:get-appearance'),
    updateAppearance: (s) => ipcRenderer.invoke('settings:update-appearance', s),
  },

  // Waveform generation
  waveform: {
    generate: (filePath, options) => ipcRenderer.invoke('waveform:generate', filePath, options),
    checkCache: (filePath, options) => ipcRenderer.invoke('waveform:check-cache', filePath, options),
    clearCache: () => ipcRenderer.invoke('waveform:clear-cache'),
    clearCacheForFile: (filePath) => ipcRenderer.invoke('waveform:clear-cache-for-file', filePath),
    // Progress arrives on dynamic channels; only waveform-prefixed ones are bridged.
    onProgress: (channel, callback) => {
      if (typeof channel === 'string' && channel.startsWith('waveform:')) {
        ipcRenderer.on(channel, (_event, progress) => callback(progress));
      }
    },
    offProgress: (channel) => {
      if (typeof channel === 'string' && channel.startsWith('waveform:')) {
        ipcRenderer.removeAllListeners(channel);
      }
    },
  },

  // Recording (screen sources + chunked file writer)
  recording: {
    getSources: () => ipcRenderer.invoke('recording:get-sources'),
    begin: (opts) => ipcRenderer.invoke('recording:begin', opts || {}),
    append: (id, chunk) => ipcRenderer.invoke('recording:append', id, chunk),
    end: (id) => ipcRenderer.invoke('recording:end', id),
    discard: (id) => ipcRenderer.invoke('recording:discard', id),
  },

  // Media Management
  media: {
    importFile: (filePath, options) => ipcRenderer.invoke('media:import-file', filePath, options),
    importFiles: (filePaths, options) => ipcRenderer.invoke('media:import-files', filePaths, options),
    getLibrary: () => ipcRenderer.invoke('media:get-library'),
    getItem: (id) => ipcRenderer.invoke('media:get-item', id),
    getByType: (type) => ipcRenderer.invoke('media:get-by-type', type),
    search: (query) => ipcRenderer.invoke('media:search', query),
    delete: (id) => ipcRenderer.invoke('media:delete', id),
    validate: (id) => ipcRenderer.invoke('media:validate', id),
    showImportDialog: () => ipcRenderer.invoke('media:show-import-dialog'),
  },
});
