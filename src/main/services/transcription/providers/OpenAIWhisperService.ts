import { 
  TranscriptionService, 
  TranscriptionOptions, 
  TranscriptionResult,
  ServiceStatus,
  ServiceCapabilities,
  AuthenticationError,
  RateLimitError,
  NetworkError,
  UnsupportedFormatError
} from '../TranscriptionService';
import * as fs from 'fs';
import fetch from 'node-fetch';
import FormData from 'form-data';

/**
 * OpenAI Whisper API implementation of TranscriptionService
 */
export class OpenAIWhisperService extends TranscriptionService {
  private baseUrl = 'https://api.openai.com/v1';
  private abortController: AbortController | null = null;

  constructor(apiKey: string) {
    super(apiKey);
  }

  /**
   * Transcribes audio using the OpenAI Whisper API
   */
  async transcribeAudio(
    audioPath: string, 
    options: TranscriptionOptions = {}
  ): Promise<TranscriptionResult> {
    try {
      this.isProcessing = true;
      this.abortController = new AbortController();

      // Validate the file exists
      if (!fs.existsSync(audioPath)) {
        throw new Error(`File does not exist: ${audioPath}`);
      }

      // Validate file format
      const fileExtension = audioPath.split('.').pop()?.toLowerCase();
      const supportedFormats = ['mp3', 'mp4', 'mpeg', 'mpga', 'm4a', 'wav', 'webm'];
      
      if (!fileExtension || !supportedFormats.includes(fileExtension)) {
        throw new UnsupportedFormatError(fileExtension || 'unknown');
      }

      // Create form data for the API request
      const formData = new FormData();
      formData.append('file', fs.createReadStream(audioPath));
      formData.append('model', options.model || 'whisper-1');
      
      if (options.language) {
        formData.append('language', options.language);
      }
      
      formData.append('response_format', options.format || 'verbose_json');
      
      if (options.promptText) {
        formData.append('prompt', options.promptText);
      }

      // Send the API request
      const response = await fetch(`${this.baseUrl}/audio/transcriptions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: formData,
        signal: this.abortController.signal
      });

      // Check for errors
      if (!response.ok) {
        const errorData = await response.json() as {
          error?: {
            message?: string;
          };
        };
        
        if (response.status === 401) {
          throw new AuthenticationError();
        } else if (response.status === 429) {
          // Try to extract reset time from headers
          const resetTime = response.headers.get('x-ratelimit-reset')
            ? new Date(parseInt(response.headers.get('x-ratelimit-reset') || '0') * 1000)
            : new Date(Date.now() + 60 * 1000); // Default to 1 minute if header not present
            
          throw new RateLimitError(
            errorData.error?.message || 'Rate limit exceeded',
            resetTime
          );
        } else {
          throw new Error(errorData.error?.message || `API Error: ${response.statusText}`);
        }
      }

      // Parse the API response
      const data = await response.json() as {
        text: string;
        duration: number;
        language: string;
        segments?: Array<{
          id: number;
          start: number;
          end: number;
          text: string;
          words?: Array<{
            word: string;
            start: number;
            end: number;
            confidence: number;
          }>;
        }>;
      };
      
      // Transform response into our standard format
      const result: TranscriptionResult = {
        text: data.text,
        durationSeconds: data.duration,
        languageDetected: data.language,
      };

      // If we have segments (from verbose_json format), process them
      if (data.segments) {
        result.segments = data.segments.map((segment) => ({
          id: segment.id,
          start: segment.start,
          end: segment.end,
          text: segment.text,
          words: segment.words ? segment.words.map((word) => ({
            word: word.word,
            start: word.start,
            end: word.end,
            confidence: word.confidence
          })) : undefined
        }));
      }

      this.isProcessing = false;
      return result;
      
    } catch (error: unknown) {
      this.isProcessing = false;
      
      // Handle network errors
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new Error('Transcription was cancelled');
        } else if (error.name === 'FetchError' || 'code' in error && error.code === 'ENOTFOUND') {
          throw new NetworkError();
        }
      }
      
      // Re-throw our custom errors
      if (
        error instanceof AuthenticationError || 
        error instanceof RateLimitError || 
        error instanceof UnsupportedFormatError
      ) {
        throw error;
      }
      
      // Otherwise wrap in a TranscriptionError
      throw new Error(`Transcription failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Cancels an ongoing transcription
   */
  async cancelTranscription(): Promise<void> {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.isProcessing = false;
  }

  /**
   * Checks if the service is currently available
   */
  async checkServiceStatus(): Promise<ServiceStatus> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          return {
            available: false,
            message: 'Authentication failed. Please check your API key.'
          };
        } else if (response.status === 429) {
          const resetTime = response.headers.get('x-ratelimit-reset')
            ? new Date(parseInt(response.headers.get('x-ratelimit-reset') || '0') * 1000)
            : new Date(Date.now() + 60 * 1000);
            
          return {
            available: false,
            message: 'Rate limit exceeded',
            rateLimit: {
              remaining: 0,
              reset: resetTime
            }
          };
        } else {
          return {
            available: false,
            message: `API Error: ${response.statusText}`
          };
        }
      }

      // Check if the Whisper model is available
      const data = await response.json() as {
        data: Array<{
          id: string;
          available: boolean;
        }>;
      };
      
      const whisperAvailable = data.data.some((model) => 
        model.id === 'whisper-1' && model.available
      );

      if (!whisperAvailable) {
        return {
          available: false,
          message: 'Whisper model is currently unavailable'
        };
      }

      // Extract rate limit information if available
      const rateLimit = response.headers.get('x-ratelimit-remaining')
        ? {
            remaining: parseInt(response.headers.get('x-ratelimit-remaining') || '0'),
            reset: new Date(parseInt(response.headers.get('x-ratelimit-reset') || '0') * 1000)
          }
        : undefined;

      return {
        available: true,
        message: 'Service is available',
        rateLimit
      };
      
    } catch (error: unknown) {
      return {
        available: false,
        message: `Error checking service status: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  /**
   * Retrieves information about the service's capabilities
   */
  getServiceCapabilities(): Promise<ServiceCapabilities> {
    return Promise.resolve({
      supportedLanguages: [
        'en', 'zh', 'de', 'es', 'ru', 'ko', 'fr', 'ja', 'pt', 'tr', 'pl', 'ca', 
        'nl', 'ar', 'sv', 'it', 'id', 'hi', 'fi', 'vi', 'uk', 'el', 'ms', 'cs'
      ],
      supportsSpeakerDiarization: false, // Whisper doesn't natively support this
      supportsWordTimestamps: true,
      supportedFormats: ['mp3', 'mp4', 'mpeg', 'mpga', 'm4a', 'wav', 'webm'],
      models: ['whisper-1'],
      maxDuration: 720 // 12 minutes in seconds
    });
  }

  /**
   * Verifies if the provided API key is valid
   */
  async verifyApiKey(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
        }
      });
      
      return response.status === 200;
    } catch (error) {
      return false;
    }
  }
} 