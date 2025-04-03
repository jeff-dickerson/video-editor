import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('api', {
  ping: () => ipcRenderer.invoke('ping'),
  handleVideoFile: (filePath: string) => ipcRenderer.invoke('handle-video-file', filePath),
  onVideoLoaded: (callback: (event: any, filePath: string) => void) => 
    ipcRenderer.on('video-loaded', callback),
  onVideoError: (callback: (event: any, error: string) => void) => 
    ipcRenderer.on('video-error', callback),
  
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
});

// Add type definitions for the API
declare global {
  interface Window {
    api: {
      ping: () => Promise<string>;
      handleVideoFile: (filePath: string) => Promise<void>;
      onVideoLoaded: (callback: (event: any, filePath: string) => void) => void;
      onVideoError: (callback: (event: any, error: string) => void) => void;
      
      // Transcription APIs
      setApiKey: (service: string, apiKey: string) => Promise<{success: boolean, error?: string}>;
      setPreferredService: (service: string) => Promise<{success: boolean, error?: string}>;
      setDefaultLanguage: (language: string) => Promise<{success: boolean}>;
      getTranscriptionServices: () => Promise<{
        preferred: string,
        available: string[],
        defaultLanguage: string
      }>;
      transcribeVideo: (filePath: string, options?: any) => Promise<any>;
      cancelTranscription: () => Promise<{success: boolean, error?: string}>;
      
      // Event listeners
      onTranscriptionProgress: (callback: (event: any, progress: any) => void) => void;
      onTranscriptionComplete: (callback: (event: any, result: any) => void) => void;
      onTranscriptionError: (callback: (event: any, error: string) => void) => void;
    }
  }
} 