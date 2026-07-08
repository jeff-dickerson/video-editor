interface Window {
  api: {
    ping: () => Promise<string>;
    handleVideoFile: (filePath: string) => Promise<void>;
    onVideoLoaded: (callback: (event: any, filePath: string) => void) => void;
    onVideoError: (callback: (event: any, error: string) => void) => void;
    
    // File dialog
    showOpenDialog?: () => Promise<string | null>;
    
    // Transcription APIs
    setApiKey?: (service: string, apiKey: string) => Promise<{success: boolean, error?: string}>;
    setPreferredService?: (service: string) => Promise<{success: boolean, error?: string}>;
    setDefaultLanguage?: (language: string) => Promise<{success: boolean}>;
    getTranscriptionServices?: () => Promise<{
      preferred: string,
      available: string[],
      defaultLanguage: string
    }>;
    transcribeVideo?: (filePath: string, options?: any) => Promise<any>;
    cancelTranscription?: () => Promise<{success: boolean, error?: string}>;
    
    // Event listeners
    onTranscriptionProgress?: (callback: (event: any, progress: any) => void) => void;
    onTranscriptionComplete?: (callback: (event: any, result: any) => void) => void;
    onTranscriptionError?: (callback: (event: any, error: string) => void) => void;

    // API Key Management
    apiKey: {
      set: (service: string, apiKey: string) => Promise<{ success: boolean; error?: string }>;
      get: (service: string) => Promise<string | null>;
      delete: (service: string) => Promise<{ success: boolean; error?: string }>;
      exists: (service: string) => Promise<boolean>;
      list: () => Promise<Array<{ service: string; exists: boolean; lastUpdated?: Date }>>;
      validate: (service: string, apiKey: string) => Promise<{ success: boolean; error?: string }>;
    };

    // Local Python sidecar (WhisperX transcription, EDL export, AI)
    sidecar: {
      start: () => Promise<SidecarStatusInfo>;
      status: () => Promise<SidecarStatusInfo>;
      probe: (path: string) => Promise<{ duration: number; has_video: boolean; has_audio: boolean }>;
      transcribe: (payload: object) => Promise<{ job_id: string }>;
      job: (jobId: string) => Promise<SidecarJobInfo>;
      cancelJob: (jobId: string) => Promise<{ cancelled: boolean }>;
      keptRanges: (payload: object) => Promise<{ kept: [number, number][]; virtual_duration: number }>;
      detectGaps: (payload: object) => Promise<{ gaps: [number, number][] }>;
      detectFillers: (payload: object) => Promise<{ candidates: unknown[]; classify_error?: string }>;
      export: (payload: object) => Promise<{ job_id: string; ranges: number }>;
      remux: (payload: object) => Promise<{ output: string }>;
      captions: (payload: object) => Promise<{ format: string; cues: number; content: string }>;
      aiChat: (payload: object) => Promise<{ content: string }>;
      ollamaModels: () => Promise<{ models: string[]; error?: string }>;
      unloadAsr: () => Promise<{ unloaded: boolean }>;
    };

    // Application settings
    settings: {
      getAll: () => Promise<unknown>;
      update: (settings: object) => Promise<boolean>;
      reset: () => Promise<boolean>;
      getTranscription: () => Promise<unknown>;
      updateTranscription: (s: object) => Promise<boolean>;
      getApplication: () => Promise<unknown>;
      updateApplication: (s: object) => Promise<boolean>;
      getExport: () => Promise<unknown>;
      updateExport: (s: object) => Promise<boolean>;
      getAppearance: () => Promise<unknown>;
      updateAppearance: (s: object) => Promise<boolean>;
    };

    // Waveform generation
    waveform: {
      generate: (filePath: string, options?: object) => Promise<{ data: unknown; progressEvent?: string }>;
      checkCache: (filePath: string, options?: object) => Promise<boolean>;
      clearCache: () => Promise<boolean>;
      clearCacheForFile: (filePath: string) => Promise<boolean>;
      onProgress: (channel: string, callback: (progress: number) => void) => void;
      offProgress: (channel: string) => void;
    };

    // Recording (screen sources + chunked file writer)
    recording: {
      getSources: () => Promise<Array<{ id: string; name: string; kind: 'screen' | 'window'; thumbnail: string }>>;
      begin: (opts?: { prefix?: string; ext?: string }) => Promise<{ id: string; filePath: string }>;
      append: (id: string, chunk: ArrayBuffer) => Promise<{ bytes: number }>;
      end: (id: string) => Promise<{ filePath: string; bytes: number }>;
      discard: (id: string) => Promise<{ discarded: boolean }>;
    };

    // Media Management
    media: {
      importFile: (filePath: string, options?: { generateThumbnails?: boolean; extractMetadata?: boolean }) => Promise<ImportResult>;
      importFiles: (filePaths: string[], options?: { generateThumbnails?: boolean; extractMetadata?: boolean }) => Promise<ImportResult[]>;
      getLibrary: () => Promise<MediaLibrary>;
      getItem: (id: string) => Promise<MediaItem | undefined>;
      getByType: (type: 'video' | 'audio' | 'image') => Promise<MediaItem[]>;
      search: (query: string) => Promise<MediaItem[]>;
      delete: (id: string) => Promise<boolean>;
      validate: (id: string) => Promise<boolean>;
      showImportDialog: () => Promise<MediaItem[]>;
    };
  }
}

// Type imports for the window.api interface
interface SidecarStatusInfo {
  running: boolean;
  port: number | null;
  health: Record<string, unknown> | null;
  error: string | null;
}

interface SidecarJobInfo {
  id: string;
  kind: string;
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled';
  progress: number;
  stage: string;
  result: unknown;
  error: string | null;
}

interface ImportResult {
  success: boolean;
  mediaItem?: MediaItem;
  error?: string;
}

interface MediaLibrary {
  items: MediaItem[];
  lastUpdated: number;
}

interface MediaItem {
  id: string;
  name: string;
  path: string;
  type: 'video' | 'audio' | 'image';
  size: number;
  duration?: number;
  thumbnail?: string;
  importedAt: number;
  metadata?: MediaMetadata;
}

interface MediaMetadata {
  duration?: number;
  width?: number;
  height?: number;
  fps?: number;
  bitrate?: number;
  codec?: string;
}