interface Window {
  api: {
    ping: () => Promise<string>;
    handleVideoFile: (filePath: string) => Promise<void>;
    onVideoLoaded: (callback: (event: any, filePath: string) => void) => void;
    onVideoError: (callback: (event: any, error: string) => void) => void;
    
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
  }
} 