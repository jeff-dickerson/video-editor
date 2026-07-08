import React, { useState, useEffect } from 'react';
import { ApiKeyService, ApiKeyInfo, ApiKeyResult } from '../../services/ApiKeyService';
import './ApiKeyManager.css';

/**
 * Component for managing API keys for transcription services
 */
const ApiKeyManager: React.FC = () => {
  const apiKeyService = ApiKeyService.getInstance();
  
  // State for API key data
  const [apiKeys, setApiKeys] = useState<ApiKeyInfo[]>([]);
  const [availableServices] = useState<string[]>(apiKeyService.getAvailableServices());
  const [selectedService, setSelectedService] = useState<string>('');
  const [apiKeyValue, setApiKeyValue] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  
  // Load API keys on component mount
  useEffect(() => {
    loadApiKeys();
  }, []);
  
  // Load API keys from storage
  const loadApiKeys = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const keys = await apiKeyService.getApiKeyInfo();
      setApiKeys(keys);
      
      // Pre-select first service if none selected
      if (!selectedService && availableServices.length > 0) {
        setSelectedService(availableServices[0]);
      }
    } catch (err) {
      setError('Failed to load API keys');
      console.error('Error loading API keys:', err);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Handle service selection change
  const handleServiceChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const service = event.target.value;
    setSelectedService(service);
    setApiKeyValue('');
    setError(null);
    setSuccessMessage(null);
    
    // Load existing key if available
    if (service) {
      setIsLoading(true);
      try {
        const key = await apiKeyService.getApiKey(service);
        if (key) {
          setApiKeyValue('••••••••••••••••••••••••••••••'); // Masked value
        }
      } catch (err) {
        console.error('Error fetching existing key:', err);
      } finally {
        setIsLoading(false);
      }
    }
  };
  
  // Handle API key input change
  const handleApiKeyChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setApiKeyValue(event.target.value);
    setError(null);
    setSuccessMessage(null);
  };
  
  // Save API key
  const handleSaveApiKey = async () => {
    if (!selectedService || !apiKeyValue) {
      setError('Please select a service and enter an API key');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);
    
    try {
      // First validate the key format
      const validationResult = await apiKeyService.validateApiKey(selectedService, apiKeyValue);
      
      if (!validationResult.success) {
        setError(validationResult.error || 'Invalid API key format');
        setIsLoading(false);
        return;
      }
      
      // Save the key if validation passes
      const result = await apiKeyService.setApiKey(selectedService, apiKeyValue);
      
      if (result.success) {
        setSuccessMessage(`API key for ${apiKeyService.getServiceName(selectedService)} saved successfully`);
        await loadApiKeys(); // Refresh the list
      } else {
        setError(result.error || 'Failed to save API key');
      }
    } catch (err) {
      setError('An error occurred while saving the API key');
      console.error('Error saving API key:', err);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Delete API key
  const handleDeleteApiKey = async (service: string) => {
    if (!window.confirm(`Are you sure you want to delete the API key for ${apiKeyService.getServiceName(service)}?`)) {
      return;
    }
    
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);
    
    try {
      const result = await apiKeyService.deleteApiKey(service);
      
      if (result.success) {
        setSuccessMessage(`API key for ${apiKeyService.getServiceName(service)} deleted successfully`);
        // Clear input if it's the currently selected service
        if (service === selectedService) {
          setApiKeyValue('');
        }
        await loadApiKeys(); // Refresh the list
      } else {
        setError(result.error || 'Failed to delete API key');
      }
    } catch (err) {
      setError('An error occurred while deleting the API key');
      console.error('Error deleting API key:', err);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Clear form
  const handleClearForm = () => {
    setApiKeyValue('');
    setError(null);
    setSuccessMessage(null);
  };
  
  return (
    <div className="api-key-manager">
      <h2>API Key Management</h2>
      <p className="description">
        Manage your API keys for various transcription services. These keys are stored securely
        in your system's credential manager.
      </p>
      
      {/* Error message */}
      {error && (
        <div className="error-message">
          <span className="error-icon">⚠️</span> {error}
        </div>
      )}
      
      {/* Success message */}
      {successMessage && (
        <div className="success-message">
          <span className="success-icon">✓</span> {successMessage}
        </div>
      )}
      
      {/* API Key Form */}
      <div className="api-key-form">
        <div className="form-group">
          <label htmlFor="service-select">Service:</label>
          <select
            id="service-select"
            value={selectedService}
            onChange={handleServiceChange}
            disabled={isLoading}
          >
            <option value="" disabled>Select a service</option>
            {availableServices.map(service => (
              <option key={service} value={service}>
                {apiKeyService.getServiceName(service)}
              </option>
            ))}
          </select>
        </div>
        
        {selectedService && (
          <div className="service-description">
            {apiKeyService.getServiceDescription(selectedService)}
          </div>
        )}
        
        <div className="form-group">
          <label htmlFor="api-key-input">API Key:</label>
          <input
            id="api-key-input"
            type="text"
            value={apiKeyValue}
            onChange={handleApiKeyChange}
            placeholder="Enter your API key"
            disabled={isLoading}
          />
        </div>
        
        <div className="form-actions">
          <button
            className="button primary"
            onClick={handleSaveApiKey}
            disabled={isLoading || !selectedService || !apiKeyValue}
          >
            {isLoading ? 'Saving...' : 'Save API Key'}
          </button>
          <button
            className="button secondary"
            onClick={handleClearForm}
            disabled={isLoading}
          >
            Clear
          </button>
        </div>
      </div>
      
      {/* API Keys List */}
      <div className="api-keys-list">
        <h3>Your API Keys</h3>
        {apiKeys.length === 0 ? (
          <p className="no-keys">No API keys stored yet</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {apiKeys.map((key) => (
                <tr key={key.service}>
                  <td>{apiKeyService.getServiceName(key.service)}</td>
                  <td>
                    <span className="status-badge">
                      {key.exists ? '✓ Active' : '❌ Missing'}
                    </span>
                  </td>
                  <td>
                    <button
                      className="button small danger"
                      onClick={() => handleDeleteApiKey(key.service)}
                      disabled={isLoading}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default ApiKeyManager; 