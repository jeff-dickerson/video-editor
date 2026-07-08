import { CredentialManager, CredentialError } from './CredentialManager';
import { TranscriptionServiceType } from '../transcription/TranscriptionServiceFactory';

/**
 * API key operations result
 */
export interface ApiKeyResult {
  success: boolean;
  error?: string;
}

/**
 * API key information
 */
export interface ApiKeyInfo {
  service: TranscriptionServiceType;
  exists: boolean;
  lastUpdated?: Date;
}

/**
 * Facade for CredentialManager that manages API keys for transcription services
 */
export class ApiKeyStorage {
  private credentialManager: CredentialManager;
  private static instance: ApiKeyStorage;

  // Metadata cache for API keys - in memory only, not persisted
  private metadataCache: Map<string, { lastUpdated: Date }> = new Map();

  /**
   * Private constructor for singleton pattern
   */
  private constructor() {
    this.credentialManager = CredentialManager.getInstance();
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): ApiKeyStorage {
    if (!ApiKeyStorage.instance) {
      ApiKeyStorage.instance = new ApiKeyStorage();
    }
    return ApiKeyStorage.instance;
  }

  /**
   * Store API key for a transcription service
   * @param service Transcription service type
   * @param apiKey API key to store
   * @returns Result object indicating success or failure
   */
  public async setApiKey(service: TranscriptionServiceType, apiKey: string): Promise<ApiKeyResult> {
    try {
      await this.credentialManager.setApiKey(service, apiKey);
      
      // Update metadata cache
      this.metadataCache.set(service, { lastUpdated: new Date() });
      
      return { success: true };
    } catch (error) {
      console.error('Failed to store API key:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : String(error) 
      };
    }
  }

  /**
   * Retrieve API key for a transcription service
   * @param service Transcription service type
   * @returns API key or null if not found
   */
  public async getApiKey(service: TranscriptionServiceType): Promise<string | null> {
    try {
      return await this.credentialManager.getApiKey(service);
    } catch (error) {
      console.error('Failed to retrieve API key:', error);
      return null;
    }
  }

  /**
   * Delete API key for a transcription service
   * @param service Transcription service type
   * @returns Result object indicating success or failure
   */
  public async deleteApiKey(service: TranscriptionServiceType): Promise<ApiKeyResult> {
    try {
      const result = await this.credentialManager.deleteApiKey(service);
      
      // Update metadata cache
      this.metadataCache.delete(service);
      
      return { success: result };
    } catch (error) {
      console.error('Failed to delete API key:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : String(error) 
      };
    }
  }

  /**
   * Get information about all stored API keys
   * @returns Array of API key info objects
   */
  public async getApiKeyInfo(): Promise<ApiKeyInfo[]> {
    try {
      const services = await this.credentialManager.listApiKeys();
      
      // Build information objects
      const infoPromises = services.map(async (service) => {
        const metadata = this.metadataCache.get(service);
        
        return {
          service: service as TranscriptionServiceType,
          exists: true,
          lastUpdated: metadata?.lastUpdated
        };
      });
      
      return await Promise.all(infoPromises);
    } catch (error) {
      console.error('Failed to get API key info:', error);
      return [];
    }
  }

  /**
   * Check if a service has an API key stored
   * @param service Transcription service type
   * @returns True if API key exists
   */
  public async hasApiKey(service: TranscriptionServiceType): Promise<boolean> {
    try {
      return await this.credentialManager.hasApiKey(service);
    } catch (error) {
      console.error('Failed to check if API key exists:', error);
      return false;
    }
  }

  /**
   * Validates API key with the transcription service
   * This is a placeholder method - actual implementation would depend
   * on the transcription service's API
   * 
   * @param service Transcription service type
   * @param apiKey API key to validate
   * @returns Result object indicating if the key is valid
   */
  public async validateApiKey(
    service: TranscriptionServiceType, 
    apiKey: string
  ): Promise<ApiKeyResult> {
    // This would typically call the specific service's validation endpoint
    // For now, just check that the key is non-empty and well-formed
    if (!apiKey || apiKey.trim().length === 0) {
      return {
        success: false,
        error: 'API key cannot be empty'
      };
    }
    
    // Basic validation based on service
    switch (service) {
      case 'openai-whisper':
        // OpenAI keys typically start with "sk-" and are 51 characters
        if (!apiKey.startsWith('sk-') || apiKey.length < 20) {
          return {
            success: false,
            error: 'Invalid OpenAI API key format'
          };
        }
        break;
        
      case 'google-cloud-speech':
        // Google API keys are typically 39 characters
        if (apiKey.length < 20) {
          return {
            success: false,
            error: 'Invalid Google API key format'
          };
        }
        break;
        
      case 'azure-cognitive':
        // Azure keys can be in different formats
        if (apiKey.length < 10) {
          return {
            success: false,
            error: 'Invalid Azure API key format'
          };
        }
        break;
        
      case 'aws-transcribe':
        // AWS typically uses access key and secret key pair
        if (!apiKey.includes(':') || apiKey.length < 20) {
          return {
            success: false,
            error: 'Invalid AWS credentials format. Expected format: ACCESS_KEY:SECRET_KEY'
          };
        }
        break;
        
      default:
        // Generic validation for other services
        if (apiKey.length < 10) {
          return {
            success: false,
            error: 'API key appears to be too short'
          };
        }
    }
    
    // For a real implementation, you would make a test API call to validate
    return { success: true };
  }
} 