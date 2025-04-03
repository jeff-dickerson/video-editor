/**
 * Abstract base class for transcription services
 * Defines the interface that all concrete transcription services must implement
 */
export abstract class TranscriptionService {
  protected apiKey: string;
  protected isProcessing: boolean = false;
  protected language: string = 'en';

  /**
   * @param apiKey The API key for the transcription service
   */
  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  /**
   * Transcribes audio from a file path
   * @param audioPath Path to the audio file
   * @param options Optional parameters for transcription
   */
  abstract transcribeAudio(
    audioPath: string, 
    options?: TranscriptionOptions
  ): Promise<TranscriptionResult>;

  /**
   * Cancels an ongoing transcription
   */
  abstract cancelTranscription(): Promise<void>;

  /**
   * Checks if the service is currently available
   */
  abstract checkServiceStatus(): Promise<ServiceStatus>;

  /**
   * Retrieves information about the service's capabilities
   */
  abstract getServiceCapabilities(): Promise<ServiceCapabilities>;

  /**
   * Verifies if the provided API key is valid
   */
  abstract verifyApiKey(): Promise<boolean>;

  /**
   * Sets the language for transcription
   * @param languageCode ISO-639 language code
   */
  setLanguage(languageCode: string): void {
    this.language = languageCode;
  }
  
  /**
   * Returns whether the service is currently processing a transcription
   */
  isCurrentlyProcessing(): boolean {
    return this.isProcessing;
  }
}

/**
 * Options for transcription
 */
export interface TranscriptionOptions {
  language?: string;
  speakerDiarization?: boolean; 
  wordTimestamps?: boolean;
  format?: string;
  model?: string;
  maxDuration?: number;
  promptText?: string;
}

/**
 * Result of a transcription
 */
export interface TranscriptionResult {
  text: string;
  segments?: TranscriptionSegment[];
  languageDetected?: string;
  durationSeconds?: number;
}

/**
 * A segment in the transcription
 */
export interface TranscriptionSegment {
  id: number;
  start: number;
  end: number;
  text: string;
  speaker?: string;
  words?: TranscriptionWord[];
}

/**
 * A word in the transcription with timing
 */
export interface TranscriptionWord {
  word: string;
  start: number;
  end: number;
  confidence?: number;
}

/**
 * Status of the transcription service
 */
export interface ServiceStatus {
  available: boolean;
  message?: string;
  rateLimit?: {
    remaining: number;
    reset: Date;
  };
}

/**
 * Capabilities of the transcription service
 */
export interface ServiceCapabilities {
  supportedLanguages: string[];
  supportsSpeakerDiarization: boolean;
  supportsWordTimestamps: boolean;
  supportedFormats: string[];
  models: string[];
  maxDuration?: number;
}

/**
 * Custom error classes for transcription services
 */
export class TranscriptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TranscriptionError';
  }
}

export class AuthenticationError extends TranscriptionError {
  constructor(message: string = 'Authentication failed. Please check your API key.') {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export class RateLimitError extends TranscriptionError {
  resetTime: Date;
  
  constructor(message: string, resetTime: Date) {
    super(message);
    this.name = 'RateLimitError';
    this.resetTime = resetTime;
  }
}

export class NetworkError extends TranscriptionError {
  constructor(message: string = 'Network error occurred while contacting transcription service.') {
    super(message);
    this.name = 'NetworkError';
  }
}

export class UnsupportedFormatError extends TranscriptionError {
  constructor(format: string) {
    super(`Unsupported audio format: ${format}`);
    this.name = 'UnsupportedFormatError';
  }
} 