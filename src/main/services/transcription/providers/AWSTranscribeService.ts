import {
  ServiceCapabilities,
  ServiceStatus,
  TranscriptionResult,
  TranscriptionService,
} from '../TranscriptionService';

/**
 * AWS Transcribe service — unimplemented stub kept for the provider registry.
 * Local transcription (Python sidecar / WhisperX) is the supported path.
 */
export class AWSTranscribeService extends TranscriptionService {
  async transcribeAudio(): Promise<TranscriptionResult> {
    throw new Error('AWS Transcribe service not implemented — use local transcription');
  }

  async cancelTranscription(): Promise<void> {
    this.isProcessing = false;
  }

  async checkServiceStatus(): Promise<ServiceStatus> {
    return { available: false, message: 'not implemented' };
  }

  async getServiceCapabilities(): Promise<ServiceCapabilities> {
    return {
      supportedLanguages: ['en', 'es', 'fr', 'de', 'it', 'ja', 'ko', 'pt', 'ru', 'zh'],
      supportsSpeakerDiarization: true,
      supportsWordTimestamps: true,
      supportedFormats: ['mp3', 'mp4', 'wav', 'flac'],
      models: [],
    };
  }

  async verifyApiKey(): Promise<boolean> {
    return this.apiKey.length > 0;
  }
}
