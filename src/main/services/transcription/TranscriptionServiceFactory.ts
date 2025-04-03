import { TranscriptionService } from './TranscriptionService';
import { OpenAIWhisperService } from './providers/OpenAIWhisperService';
import { GoogleCloudSpeechService } from './providers/GoogleCloudSpeechService';
import { AWSTranscribeService } from './providers/AWSTranscribeService';
import { AzureCognitiveService } from './providers/AzureCognitiveService';

export type TranscriptionServiceType = 
  | 'openai-whisper'
  | 'google-cloud-speech'
  | 'aws-transcribe'
  | 'azure-cognitive';

/**
 * Factory for creating transcription service instances
 */
export class TranscriptionServiceFactory {
  private static customServices: Record<string, new (apiKey: string) => TranscriptionService> = {};

  /**
   * Creates a transcription service instance
   * 
   * @param type The type of transcription service to create
   * @param apiKey The API key for the service
   * @returns A transcription service instance
   */
  static createService(type: TranscriptionServiceType, apiKey: string): TranscriptionService {
    switch (type) {
      case 'openai-whisper':
        return new OpenAIWhisperService(apiKey);
      case 'google-cloud-speech':
        return new GoogleCloudSpeechService(apiKey);
      case 'aws-transcribe':
        return new AWSTranscribeService(apiKey);
      case 'azure-cognitive':
        return new AzureCognitiveService(apiKey);
      default:
        throw new Error(`Unsupported transcription service type: ${type}`);
    }
  }

  /**
   * Registers a custom service implementation
   * 
   * @param name Name for the custom service
   * @param serviceClass Constructor for the service
   */
  static registerCustomService(
    name: string, 
    serviceClass: new (apiKey: string) => TranscriptionService
  ): void {
    this.customServices[name] = serviceClass;
  }

  /**
   * Creates a custom transcription service instance
   * 
   * @param name Name of the custom service
   * @param apiKey The API key for the service
   * @returns A transcription service instance
   */
  static createCustomService(name: string, apiKey: string): TranscriptionService {
    const ServiceClass = this.customServices[name];
    if (!ServiceClass) {
      throw new Error(`Custom service not registered: ${name}`);
    }
    return new ServiceClass(apiKey);
  }

  /**
   * Gets a list of all available service types
   */
  static getAvailableServices(): string[] {
    return [
      'openai-whisper',
      'google-cloud-speech',
      'aws-transcribe',
      'azure-cognitive',
      ...Object.keys(this.customServices)
    ];
  }
} 