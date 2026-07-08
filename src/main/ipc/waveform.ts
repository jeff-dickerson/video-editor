import { ipcMain } from 'electron';
import { WaveformService, AudioProcessingOptions, WaveformData } from '../services/audio/WaveformService';

/**
 * IPC channel names for waveform operations
 */
export const WAVEFORM_CHANNELS = {
  GENERATE: 'waveform:generate',
  CHECK_CACHE: 'waveform:check-cache',
  CLEAR_CACHE: 'waveform:clear-cache',
  CLEAR_CACHE_FOR_FILE: 'waveform:clear-cache-for-file'
};

/**
 * Set up IPC handlers for waveform operations
 */
export function setupWaveformIPC(): void {
  const waveformService = WaveformService.getInstance();
  
  // Generate waveform data
  ipcMain.handle(WAVEFORM_CHANNELS.GENERATE, async (event, filePath: string, options?: AudioProcessingOptions) => {
    try {
      // Use a single event to track progress
      const progressEvent = `waveform:progress:${Date.now()}`;
      
      const progressCallback = (progress: number) => {
        // Only send progress if the window is still there
        if (!event.sender.isDestroyed()) {
          event.sender.send(progressEvent, progress);
        }
      };
      
      // Start the waveform generation
      const waveformData = await waveformService.generateWaveform(
        filePath,
        options,
        progressCallback
      );
      
      // Return both the data and the progress event name
      return {
        data: waveformData,
        progressEvent
      };
    } catch (error) {
      console.error('Error generating waveform:', error);
      throw error;
    }
  });
  
  // Check if waveform is cached
  ipcMain.handle(WAVEFORM_CHANNELS.CHECK_CACHE, async (event, filePath: string, options?: AudioProcessingOptions) => {
    return waveformService.hasCachedWaveform(filePath, options);
  });
  
  // Clear entire waveform cache
  ipcMain.handle(WAVEFORM_CHANNELS.CLEAR_CACHE, async () => {
    return waveformService.clearCache();
  });
  
  // Clear waveform cache for a specific file
  ipcMain.handle(WAVEFORM_CHANNELS.CLEAR_CACHE_FOR_FILE, async (event, filePath: string) => {
    return waveformService.clearCacheForFile(filePath);
  });
} 