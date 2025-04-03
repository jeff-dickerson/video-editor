import { AudioExtractor } from '../audio/AudioExtractor';
import { OpenAIWhisperService } from './providers/OpenAIWhisperService';
import { TranscriptionService, TranscriptionOptions, TranscriptionResult } from './TranscriptionService';
import * as fs from 'fs';
import * as path from 'path';
import { EventEmitter } from 'events';

export interface TranscriptionProgress {
  phase: 'extracting' | 'transcribing' | 'processing';
  progress: number;
  message?: string;
}

/**
 * Manager class to coordinate audio extraction and transcription
 */
export class WhisperTranscriptionManager extends EventEmitter {
  private audioExtractor: AudioExtractor;
  private transcriptionService: TranscriptionService;
  private isProcessing: boolean = false;
  private currentFilePath: string | null = null;
  private currentAudioPath: string | null = null;

  constructor(apiKey: string, ffmpegPath?: string) {
    super();
    this.audioExtractor = new AudioExtractor(ffmpegPath);
    this.transcriptionService = new OpenAIWhisperService(apiKey);
  }

  /**
   * Transcribes a video file
   * 
   * @param videoPath Path to the video file
   * @param options Options for transcription
   * @returns Transcription result
   */
  async transcribeVideo(
    videoPath: string, 
    options: TranscriptionOptions = {}
  ): Promise<TranscriptionResult> {
    if (this.isProcessing) {
      throw new Error('A transcription is already in progress');
    }

    this.isProcessing = true;
    this.currentFilePath = videoPath;

    try {
      // Phase 1: Extract audio
      this.emit('progress', {
        phase: 'extracting',
        progress: 0,
        message: 'Starting audio extraction'
      } as TranscriptionProgress);

      this.currentAudioPath = await this.audioExtractor.extractAudio(
        videoPath,
        'mp3',
        (progress) => {
          this.emit('progress', {
            phase: 'extracting',
            progress,
            message: `Extracting audio: ${Math.round(progress * 100)}%`
          } as TranscriptionProgress);
        }
      );

      // Phase 2: Transcribe with OpenAI Whisper
      this.emit('progress', {
        phase: 'transcribing',
        progress: 0,
        message: 'Starting transcription'
      } as TranscriptionProgress);

      // Check file size - Whisper API has a 25MB limit
      const fileStats = await fs.promises.stat(this.currentAudioPath);
      const fileSizeMB = fileStats.size / (1024 * 1024);
      
      if (fileSizeMB > 25) {
        throw new Error('Audio file exceeds the 25MB limit for the Whisper API');
      }

      // Set up progress monitoring by extending the transcription options
      const transcriptionOptions = {
        ...options,
        onProgress: (progress: number) => {
          this.emit('progress', {
            phase: 'transcribing',
            progress,
            message: `Transcribing audio: ${Math.round(progress * 100)}%`
          } as TranscriptionProgress);
        }
      };

      const result = await this.transcriptionService.transcribeAudio(
        this.currentAudioPath,
        transcriptionOptions
      );

      // Phase 3: Process and format the results
      this.emit('progress', {
        phase: 'processing',
        progress: 0.5,
        message: 'Processing transcription results'
      } as TranscriptionProgress);

      // Additional processing could be added here

      this.emit('progress', {
        phase: 'processing',
        progress: 1.0,
        message: 'Transcription complete'
      } as TranscriptionProgress);

      this.isProcessing = false;
      return result;

    } catch (error) {
      this.isProcessing = false;
      throw error;
    } finally {
      // Clean up temp audio file
      if (this.currentAudioPath) {
        await this.audioExtractor.cleanup(this.currentAudioPath);
        this.currentAudioPath = null;
      }
      this.currentFilePath = null;
    }
  }

  /**
   * Cancels the current transcription process
   */
  async cancelTranscription(): Promise<void> {
    if (!this.isProcessing) {
      return;
    }

    // Cancel the transcription service
    await this.transcriptionService.cancelTranscription();
    
    // Clean up resources
    if (this.currentAudioPath) {
      await this.audioExtractor.cleanup(this.currentAudioPath);
      this.currentAudioPath = null;
    }
    
    this.isProcessing = false;
    this.currentFilePath = null;
    
    this.emit('cancelled');
  }

  /**
   * Checks if a transcription is currently in progress
   */
  isCurrentlyProcessing(): boolean {
    return this.isProcessing;
  }

  /**
   * Gets the current file being processed, if any
   */
  getCurrentFile(): string | null {
    return this.currentFilePath;
  }
} 