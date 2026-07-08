/**
 * API key operation result
 */
export interface ApiKeyResult {
  success: boolean;
  error?: string;
}

/**
 * API key information
 */
export interface ApiKeyInfo {
  service: string;
  exists: boolean;
  lastUpdated?: Date;
}

/**
 * Service for managing API keys in the renderer process.
 *
 * Keys are stored by provider id (a plain string) via the main process —
 * cloud transcription providers and BYO-key AI providers (openai, anthropic)
 * share the same store. The local Ollama/WhisperX path needs no key.
 */
export class ApiKeyService {
  private static instance: ApiKeyService;

  /**
   * Private constructor for singleton pattern
   */
  private constructor() {}

  /**
   * Get singleton instance
   */
  public static getInstance(): ApiKeyService {
    if (!ApiKeyService.instance) {
      ApiKeyService.instance = new ApiKeyService();
    }
    return ApiKeyService.instance;
  }

  /**
   * Store API key for a service
   */
  public async setApiKey(service: string, apiKey: string): Promise<ApiKeyResult> {
    return await window.api.apiKey.set(service, apiKey);
  }

  /**
   * Retrieve API key for a service
   */
  public async getApiKey(service: string): Promise<string | null> {
    return await window.api.apiKey.get(service);
  }

  /**
   * Delete API key for a service
   */
  public async deleteApiKey(service: string): Promise<ApiKeyResult> {
    return await window.api.apiKey.delete(service);
  }

  /**
   * Check if a service has an API key stored
   */
  public async hasApiKey(service: string): Promise<boolean> {
    return await window.api.apiKey.exists(service);
  }

  /**
   * Get information about all stored API keys
   */
  public async getApiKeyInfo(): Promise<ApiKeyInfo[]> {
    return await window.api.apiKey.list();
  }

  /**
   * Validates API key with the service
   */
  public async validateApiKey(service: string, apiKey: string): Promise<ApiKeyResult> {
    return await window.api.apiKey.validate(service, apiKey);
  }

  /**
   * Gets a list of services that accept an API key
   */
  public getAvailableServices(): string[] {
    return ['openai', 'anthropic', 'google', 'azure', 'aws'];
  }

  /**
   * Get user-friendly name for a service
   */
  public getServiceName(service: string): string {
    const names: Record<string, string> = {
      openai: 'OpenAI',
      anthropic: 'Anthropic (Claude)',
      google: 'Google Cloud',
      azure: 'Azure Speech',
      aws: 'Amazon Transcribe',
    };

    return names[service] || service;
  }

  /**
   * Get description for a service
   */
  public getServiceDescription(service: string): string {
    const descriptions: Record<string, string> = {
      openai: 'OpenAI API for cloud AI features (summaries, titles, edits).',
      anthropic: 'Anthropic Claude API for cloud AI features.',
      google: 'Google Cloud Speech-to-Text API for enterprise-grade transcription.',
      azure: 'Azure Speech Services for accurate transcription with Microsoft AI.',
      aws: 'Amazon Transcribe for scalable, high-accuracy speech recognition.',
    };

    return descriptions[service] || 'Bring-your-own-key AI or transcription service';
  }
}
