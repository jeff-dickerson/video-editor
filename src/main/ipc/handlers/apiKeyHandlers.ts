import { ipcMain } from 'electron';
import { ApiKeyStorage, ApiKeyResult, ApiKeyInfo } from '../../services/credentials/ApiKeyStorage';
import { TranscriptionServiceType } from '../../services/transcription/TranscriptionServiceFactory';

/**
 * Registers all API key related IPC handlers
 */
export function registerApiKeyHandlers(): void {
  const apiKeyStorage = ApiKeyStorage.getInstance();

  // Handler to set an API key
  ipcMain.handle('api-key:set', async (_, service: TranscriptionServiceType, apiKey: string): Promise<ApiKeyResult> => {
    return await apiKeyStorage.setApiKey(service, apiKey);
  });

  // Handler to get an API key
  ipcMain.handle('api-key:get', async (_, service: TranscriptionServiceType): Promise<string | null> => {
    return await apiKeyStorage.getApiKey(service);
  });

  // Handler to delete an API key
  ipcMain.handle('api-key:delete', async (_, service: TranscriptionServiceType): Promise<ApiKeyResult> => {
    return await apiKeyStorage.deleteApiKey(service);
  });

  // Handler to check if an API key exists
  ipcMain.handle('api-key:exists', async (_, service: TranscriptionServiceType): Promise<boolean> => {
    return await apiKeyStorage.hasApiKey(service);
  });

  // Handler to list all API keys info
  ipcMain.handle('api-key:list', async (): Promise<ApiKeyInfo[]> => {
    return await apiKeyStorage.getApiKeyInfo();
  });

  // Handler to validate an API key
  ipcMain.handle('api-key:validate', async (_, service: TranscriptionServiceType, apiKey: string): Promise<ApiKeyResult> => {
    return await apiKeyStorage.validateApiKey(service, apiKey);
  });
}

/**
 * Unregisters all API key related IPC handlers
 */
export function unregisterApiKeyHandlers(): void {
  ipcMain.removeHandler('api-key:set');
  ipcMain.removeHandler('api-key:get');
  ipcMain.removeHandler('api-key:delete');
  ipcMain.removeHandler('api-key:exists');
  ipcMain.removeHandler('api-key:list');
  ipcMain.removeHandler('api-key:validate');
} 