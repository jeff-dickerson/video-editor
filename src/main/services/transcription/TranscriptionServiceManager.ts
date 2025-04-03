import { TranscriptionServiceFactory, TranscriptionServiceType } from './TranscriptionServiceFactory';
import { TranscriptionService } from './TranscriptionService';
import { WhisperTranscriptionManager } from './WhisperTranscriptionManager';
import { app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { EventEmitter } from 'events';

interface TranscriptionConfig {
  preferredService: TranscriptionServiceType;
  apiKeys: Record<TranscriptionServiceType, string>;
  defaultLanguage: string;
}

/**
 * Manages transcription services and configuration
 */
export class TranscriptionServiceManager extends EventEmitter {
  private static instance: TranscriptionServiceManager;
  private configPath: string;
  private config: TranscriptionConfig;
  private activeService: TranscriptionService | null = null;
  private transcriptionManager: WhisperTranscriptionManager | null = null;

  private constructor() {
    super();
    
    // Set up config path in user data directory
    this.configPath = path.join(app.getPath('userData'), 'transcription-config.json');
    
    // Default configuration
    this.config = {
      preferredService: 'openai-whisper',
      apiKeys: {
        'openai-whisper': '',
        'google-cloud-speech': '',
        'aws-transcribe': '',
        'azure-cognitive': ''
      },
      defaultLanguage: 'en'
    };
    
    // Load configuration
    this.loadConfig();
  }

  /**
   * Gets the singleton instance
   */
  static getInstance(): TranscriptionServiceManager {
    if (!TranscriptionServiceManager.instance) {
      TranscriptionServiceManager.instance = new TranscriptionServiceManager();
    }
    return TranscriptionServiceManager.instance;
  }

  /**
   * Loads configuration from disk
   */
  private loadConfig(): void {
    try {
      if (fs.existsSync(this.configPath)) {
        const fileContent = fs.readFileSync(this.configPath, 'utf-8');
        const loadedConfig = JSON.parse(fileContent);
        
        // Merge with defaults to ensure all fields exist
        this.config = {
          ...this.config,
          ...loadedConfig
        };
      }
    } catch (error) {
      console.error('Failed to load transcription configuration:', error);
    }
  }

  /**
   * Saves configuration to disk
   */
  private saveConfig(): void {
    try {
      // Save config without API keys for security
      const configToSave = {
        ...this.config,
        // Don't save actual API keys, just save which ones exist
        apiKeys: Object.fromEntries(
          Object.entries(this.config.apiKeys)
            .map(([key, value]) => [key, value ? '[API KEY SET]' : ''])
        )
      };
      
      fs.writeFileSync(this.configPath, JSON.stringify(configToSave, null, 2));
    } catch (error) {
      console.error('Failed to save transcription configuration:', error);
    }
  }

  /**
   * Sets an API key for a service
   */
  async setApiKey(service: TranscriptionServiceType, apiKey: string): Promise<boolean> {
    try {
      // Create a test service to verify the key
      const testService = TranscriptionServiceFactory.createService(service, apiKey);
      const isValid = await testService.verifyApiKey();
      
      if (isValid) {
        // Update config if key is valid
        this.config.apiKeys[service] = apiKey;
        
        // If this is the preferred service, create or update the transcription manager
        if (service === this.config.preferredService) {
          this.initializeTranscriptionManager();
        }
        
        this.saveConfig();
        return true;
      }
      
      return false;
    } catch (error) {
      console.error(`Failed to set API key for ${service}:`, error);
      return false;
    }
  }

  /**
   * Gets the API key for a service
   */
  getApiKey(service: TranscriptionServiceType): string {
    return this.config.apiKeys[service] || '';
  }

  /**
   * Sets the preferred transcription service
   */
  setPreferredService(service: TranscriptionServiceType): boolean {
    if (!this.config.apiKeys[service]) {
      return false;
    }
    
    this.config.preferredService = service;
    this.initializeTranscriptionManager();
    this.saveConfig();
    return true;
  }

  /**
   * Gets the preferred transcription service
   */
  getPreferredService(): TranscriptionServiceType {
    return this.config.preferredService;
  }

  /**
   * Sets the default language for transcription
   */
  setDefaultLanguage(language: string): void {
    this.config.defaultLanguage = language;
    
    // Update language in active services
    if (this.activeService) {
      this.activeService.setLanguage(language);
    }
    
    this.saveConfig();
  }

  /**
   * Gets the default language for transcription
   */
  getDefaultLanguage(): string {
    return this.config.defaultLanguage;
  }

  /**
   * Initializes the transcription manager with the preferred service
   */
  private initializeTranscriptionManager(): void {
    const service = this.config.preferredService;
    const apiKey = this.config.apiKeys[service];
    
    if (!apiKey) {
      this.transcriptionManager = null;
      this.activeService = null;
      return;
    }
    
    // Create service
    this.activeService = TranscriptionServiceFactory.createService(service, apiKey);
    this.activeService.setLanguage(this.config.defaultLanguage);
    
    // Create transcription manager for Whisper (currently the only supported manager)
    if (service === 'openai-whisper') {
      this.transcriptionManager = new WhisperTranscriptionManager(apiKey);
      
      // Forward events from the manager
      this.transcriptionManager.on('progress', (progress) => {
        this.emit('progress', progress);
      });
      
      this.transcriptionManager.on('cancelled', () => {
        this.emit('cancelled');
      });
    }
  }

  /**
   * Gets the active transcription manager
   */
  getTranscriptionManager(): WhisperTranscriptionManager | null {
    return this.transcriptionManager;
  }

  /**
   * Gets the active transcription service
   */
  getActiveService(): TranscriptionService | null {
    return this.activeService;
  }

  /**
   * Gets the available services with API keys configured
   */
  getAvailableServices(): TranscriptionServiceType[] {
    return Object.entries(this.config.apiKeys)
      .filter(([_, value]) => !!value)
      .map(([key]) => key as TranscriptionServiceType);
  }
} 