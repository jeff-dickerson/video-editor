/**
 * Waveform generation from the renderer, via the preload bridge
 * (window.api.waveform). Renderer code must never import 'electron' directly:
 * contextIsolation blocks it, and bundling the electron package crashes the
 * renderer at startup (__dirname is Node-only).
 */

export interface WaveformData {
  peaks: number[];
  duration: number;
  channels: number;
  sampleRate: number;
}

export interface AudioProcessingOptions {
  pointCount?: number;
  normalize?: boolean;
  forceReprocess?: boolean;
}

class WaveformService {
  /**
   * Generate waveform data for a file
   * @param filePath Path to audio or video file
   * @param options Processing options
   * @param onProgress Progress callback
   */
  async generateWaveform(
    filePath: string,
    options?: AudioProcessingOptions,
    onProgress?: (progress: number) => void
  ): Promise<WaveformData> {
    const result = await window.api.waveform.generate(filePath, options);
    const { data, progressEvent } = result as {
      data: WaveformData;
      progressEvent?: string;
    };

    if (onProgress && progressEvent) {
      window.api.waveform.onProgress(progressEvent, (progress) => {
        onProgress(progress);
        if (progress >= 1) {
          window.api.waveform.offProgress(progressEvent);
        }
      });
    }

    return data;
  }

  /**
   * Check if waveform data is cached for a file
   */
  async hasCachedWaveform(
    filePath: string,
    options?: AudioProcessingOptions
  ): Promise<boolean> {
    return window.api.waveform.checkCache(filePath, options);
  }

  /**
   * Clear all cached waveform data
   */
  async clearCache(): Promise<boolean> {
    return window.api.waveform.clearCache();
  }

  /**
   * Clear cached waveform data for a specific file
   */
  async clearCacheForFile(filePath: string): Promise<boolean> {
    return window.api.waveform.clearCacheForFile(filePath);
  }
}

export default new WaveformService();
