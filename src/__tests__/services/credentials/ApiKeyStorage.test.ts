import { ApiKeyStorage, ApiKeyResult } from '../../../main/services/credentials/ApiKeyStorage';
import { CredentialManager } from '../../../main/services/credentials/CredentialManager';
import { TranscriptionServiceType } from '../../../main/services/transcription/TranscriptionServiceFactory';

// Mock the CredentialManager class
jest.mock('../../../main/services/credentials/CredentialManager', () => {
  return {
    CredentialManager: {
      getInstance: jest.fn().mockReturnValue({
        setApiKey: jest.fn(),
        getApiKey: jest.fn(),
        deleteApiKey: jest.fn(),
        hasApiKey: jest.fn(),
        listApiKeys: jest.fn()
      })
    }
  };
});

describe('ApiKeyStorage', () => {
  let apiKeyStorage: ApiKeyStorage;
  let mockCredentialManager: jest.Mocked<CredentialManager>;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Get the instance
    apiKeyStorage = ApiKeyStorage.getInstance();
    
    // Get mocked credential manager
    mockCredentialManager = CredentialManager.getInstance() as jest.Mocked<CredentialManager>;
  });

  describe('getInstance', () => {
    it('should return the same instance when called multiple times', () => {
      const instance1 = ApiKeyStorage.getInstance();
      const instance2 = ApiKeyStorage.getInstance();
      
      expect(instance1).toBe(instance2);
    });
  });

  describe('setApiKey', () => {
    it('should set API key and return success', async () => {
      mockCredentialManager.setApiKey.mockResolvedValue(true);
      
      const result = await apiKeyStorage.setApiKey('openai-whisper', 'sk-test-api-key');
      
      expect(result).toEqual({ success: true });
      expect(mockCredentialManager.setApiKey).toHaveBeenCalledWith('openai-whisper', 'sk-test-api-key');
    });
    
    it('should handle errors when setting API key', async () => {
      const errorMessage = 'Failed to set API key';
      mockCredentialManager.setApiKey.mockRejectedValue(new Error(errorMessage));
      
      const result = await apiKeyStorage.setApiKey('openai-whisper', 'sk-test-api-key');
      
      expect(result).toEqual({ success: false, error: errorMessage });
      expect(mockCredentialManager.setApiKey).toHaveBeenCalledWith('openai-whisper', 'sk-test-api-key');
    });
  });
  
  describe('getApiKey', () => {
    it('should retrieve API key successfully', async () => {
      const apiKey = 'sk-test-api-key';
      mockCredentialManager.getApiKey.mockResolvedValue(apiKey);
      
      const result = await apiKeyStorage.getApiKey('openai-whisper');
      
      expect(result).toBe(apiKey);
      expect(mockCredentialManager.getApiKey).toHaveBeenCalledWith('openai-whisper');
    });
    
    it('should return null when API key retrieval fails', async () => {
      mockCredentialManager.getApiKey.mockRejectedValue(new Error('Failed to get API key'));
      
      const result = await apiKeyStorage.getApiKey('openai-whisper');
      
      expect(result).toBeNull();
      expect(mockCredentialManager.getApiKey).toHaveBeenCalledWith('openai-whisper');
    });
  });
  
  describe('deleteApiKey', () => {
    it('should delete API key and return success', async () => {
      mockCredentialManager.deleteApiKey.mockResolvedValue(true);
      
      const result = await apiKeyStorage.deleteApiKey('openai-whisper');
      
      expect(result).toEqual({ success: true });
      expect(mockCredentialManager.deleteApiKey).toHaveBeenCalledWith('openai-whisper');
    });
    
    it('should handle errors when deleting API key', async () => {
      const errorMessage = 'Failed to delete API key';
      mockCredentialManager.deleteApiKey.mockRejectedValue(new Error(errorMessage));
      
      const result = await apiKeyStorage.deleteApiKey('openai-whisper');
      
      expect(result).toEqual({ success: false, error: errorMessage });
      expect(mockCredentialManager.deleteApiKey).toHaveBeenCalledWith('openai-whisper');
    });
  });
  
  describe('getApiKeyInfo', () => {
    it('should return info about all stored API keys', async () => {
      const servicesList = ['openai-whisper', 'google-cloud-speech', 'azure-cognitive'];
      mockCredentialManager.listApiKeys.mockResolvedValue(servicesList);
      
      const result = await apiKeyStorage.getApiKeyInfo();
      
      expect(result).toEqual([
        { service: 'openai-whisper', exists: true, lastUpdated: undefined },
        { service: 'google-cloud-speech', exists: true, lastUpdated: undefined },
        { service: 'azure-cognitive', exists: true, lastUpdated: undefined }
      ]);
      expect(mockCredentialManager.listApiKeys).toHaveBeenCalled();
    });
    
    it('should return empty array when listing fails', async () => {
      mockCredentialManager.listApiKeys.mockRejectedValue(new Error('Failed to list API keys'));
      
      const result = await apiKeyStorage.getApiKeyInfo();
      
      expect(result).toEqual([]);
      expect(mockCredentialManager.listApiKeys).toHaveBeenCalled();
    });
  });
  
  describe('hasApiKey', () => {
    it('should return true when API key exists', async () => {
      mockCredentialManager.hasApiKey.mockResolvedValue(true);
      
      const result = await apiKeyStorage.hasApiKey('openai-whisper');
      
      expect(result).toBe(true);
      expect(mockCredentialManager.hasApiKey).toHaveBeenCalledWith('openai-whisper');
    });
    
    it('should return false when API key does not exist', async () => {
      mockCredentialManager.hasApiKey.mockResolvedValue(false);
      
      const result = await apiKeyStorage.hasApiKey('openai-whisper');
      
      expect(result).toBe(false);
      expect(mockCredentialManager.hasApiKey).toHaveBeenCalledWith('openai-whisper');
    });
    
    it('should return false when check fails', async () => {
      mockCredentialManager.hasApiKey.mockRejectedValue(new Error('Failed to check API key'));
      
      const result = await apiKeyStorage.hasApiKey('openai-whisper');
      
      expect(result).toBe(false);
      expect(mockCredentialManager.hasApiKey).toHaveBeenCalledWith('openai-whisper');
    });
  });
  
  describe('validateApiKey', () => {
    it('should validate a correctly formatted OpenAI API key', async () => {
      const result = await apiKeyStorage.validateApiKey('openai-whisper', 'sk-valid-api-key-longer-than-20-chars');
      
      expect(result).toEqual({ success: true });
    });
    
    it('should reject empty API keys', async () => {
      const result = await apiKeyStorage.validateApiKey('openai-whisper', '');
      
      expect(result).toEqual({
        success: false,
        error: 'API key cannot be empty'
      });
    });
    
    it('should validate based on service specific rules', async () => {
      // Test OpenAI validation
      expect(await apiKeyStorage.validateApiKey('openai-whisper', 'invalid-key')).toEqual({
        success: false,
        error: 'Invalid OpenAI API key format'
      });
      
      // Test Google validation
      expect(await apiKeyStorage.validateApiKey('google-cloud-speech', 'short')).toEqual({
        success: false,
        error: 'Invalid Google API key format'
      });
      
      // Test Azure validation
      expect(await apiKeyStorage.validateApiKey('azure-cognitive', 'short')).toEqual({
        success: false,
        error: 'Invalid Azure API key format'
      });
      
      // Test AWS validation
      expect(await apiKeyStorage.validateApiKey('aws-transcribe', 'invalid-key')).toEqual({
        success: false,
        error: 'Invalid AWS credentials format. Expected format: ACCESS_KEY:SECRET_KEY'
      });
      
      // Test valid formats
      expect(await apiKeyStorage.validateApiKey('openai-whisper', 'sk-valid-api-key-longer-than-20-chars')).toEqual({
        success: true
      });
      
      expect(await apiKeyStorage.validateApiKey('google-cloud-speech', 'valid-key-longer-than-20-characters')).toEqual({
        success: true
      });
      
      expect(await apiKeyStorage.validateApiKey('azure-cognitive', 'valid-key-longer-than-10')).toEqual({
        success: true
      });
      
      expect(await apiKeyStorage.validateApiKey('aws-transcribe', 'ACCESS_KEY:SECRET_KEY_LONG_ENOUGH')).toEqual({
        success: true
      });
    });
  });
}); 