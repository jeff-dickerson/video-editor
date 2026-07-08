import * as crypto from 'crypto';
import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';

// Try to import keytar, but provide fallback if it fails
let keytar: any = null;
try {
  keytar = require('keytar');
} catch (error) {
  console.warn('Keytar module could not be loaded. Using fallback storage mechanism.');
}

/**
 * Service name used for storing API credentials
 */
const SERVICE_NAME = 'vid-studio-api-credentials';

/**
 * Error thrown when credential operations fail
 */
export class CredentialError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CredentialError';
  }
}

/**
 * Manages secure storage of API credentials using the OS-specific secure storage:
 * - Windows: Windows Credential Manager
 * - macOS: Keychain
 * - Linux: libsecret / Secret Service API
 * 
 * If native secure storage is not available, falls back to file-based storage
 */
export class CredentialManager {
  private static instance: CredentialManager;
  private platformName: string;
  private fallbackFile: string;
  private fallbackData: Map<string, string> = new Map();
  private useNativeKeychain: boolean;

  /**
   * Private constructor for singleton pattern
   */
  private constructor() {
    this.platformName = this.getPlatformName();
    this.useNativeKeychain = !!keytar;
    this.fallbackFile = path.join(os.homedir(), '.vid-studio-credentials.json');
    
    // Initialize fallback storage if needed
    if (!this.useNativeKeychain) {
      this.loadFallbackCredentials();
    }
  }

  /**
   * Get singleton instance of the CredentialManager
   */
  public static getInstance(): CredentialManager {
    if (!CredentialManager.instance) {
      CredentialManager.instance = new CredentialManager();
    }
    return CredentialManager.instance;
  }

  /**
   * Get the platform-specific name for logging and error messages
   */
  private getPlatformName(): string {
    const platform = os.platform();
    switch (platform) {
      case 'win32':
        return 'Windows Credential Manager';
      case 'darwin':
        return 'macOS Keychain';
      case 'linux':
        return 'Linux Secret Service';
      default:
        return `Unknown (${platform})`;
    }
  }

  /**
   * Store an API key securely
   * @param service The service identifier (e.g., 'openai', 'google')
   * @param apiKey The API key to store
   * @returns Promise resolving to true if successful
   * @throws CredentialError if the operation fails
   */
  public async setApiKey(service: string, apiKey: string): Promise<boolean> {
    try {
      const encryptedKey = this.encrypt(apiKey);
      
      if (this.useNativeKeychain) {
        await keytar.setPassword(SERVICE_NAME, service, encryptedKey);
      } else {
        // Use fallback storage
        this.fallbackData.set(service, encryptedKey);
        await this.saveFallbackCredentials();
      }
      
      return true;
    } catch (error) {
      console.error(`Failed to store API key in ${this.platformName}:`, error);
      throw new CredentialError(`Failed to store API key: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Retrieve an API key
   * @param service The service identifier (e.g., 'openai', 'google')
   * @returns Promise resolving to the API key, or null if not found
   * @throws CredentialError if the operation fails
   */
  public async getApiKey(service: string): Promise<string | null> {
    try {
      let encryptedKey: string | null = null;
      
      if (this.useNativeKeychain) {
        encryptedKey = await keytar.getPassword(SERVICE_NAME, service);
      } else {
        // Use fallback storage
        encryptedKey = this.fallbackData.get(service) || null;
      }
      
      if (!encryptedKey) {
        return null;
      }
      
      // Decrypt the API key
      return this.decrypt(encryptedKey);
    } catch (error) {
      console.error(`Failed to retrieve API key from ${this.platformName}:`, error);
      throw new CredentialError(`Failed to retrieve API key: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Delete an API key
   * @param service The service identifier (e.g., 'openai', 'google')
   * @returns Promise resolving to true if successful, false if entry not found
   * @throws CredentialError if the operation fails
   */
  public async deleteApiKey(service: string): Promise<boolean> {
    try {
      if (this.useNativeKeychain) {
        return await keytar.deletePassword(SERVICE_NAME, service);
      } else {
        // Use fallback storage
        const hadKey = this.fallbackData.has(service);
        this.fallbackData.delete(service);
        
        if (hadKey) {
          await this.saveFallbackCredentials();
          return true;
        }
        
        return false;
      }
    } catch (error) {
      console.error(`Failed to delete API key from ${this.platformName}:`, error);
      throw new CredentialError(`Failed to delete API key: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * List all stored API keys
   * @returns Promise resolving to array of service names
   * @throws CredentialError if the operation fails
   */
  public async listApiKeys(): Promise<string[]> {
    try {
      if (this.useNativeKeychain) {
        const credentials = await keytar.findCredentials(SERVICE_NAME);
        return credentials.map((cred: { account: string }) => cred.account);
      } else {
        // Use fallback storage
        return Array.from(this.fallbackData.keys());
      }
    } catch (error) {
      console.error(`Failed to list API keys from ${this.platformName}:`, error);
      throw new CredentialError(`Failed to list API keys: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Check if an API key exists for a service
   * @param service The service identifier
   * @returns Promise resolving to true if API key exists
   */
  public async hasApiKey(service: string): Promise<boolean> {
    const apiKey = await this.getApiKey(service);
    return apiKey !== null;
  }

  /**
   * Load credentials from fallback file
   */
  private loadFallbackCredentials(): void {
    try {
      if (fs.existsSync(this.fallbackFile)) {
        const data = fs.readFileSync(this.fallbackFile, 'utf8');
        const parsed = JSON.parse(data);
        
        this.fallbackData = new Map(Object.entries(parsed));
      }
    } catch (error) {
      console.warn('Failed to load fallback credentials:', error);
      // Initialize with empty map
      this.fallbackData = new Map();
    }
  }

  /**
   * Save credentials to fallback file
   */
  private async saveFallbackCredentials(): Promise<void> {
    try {
      const data = JSON.stringify(Object.fromEntries(this.fallbackData));
      await fs.promises.writeFile(this.fallbackFile, data, 'utf8');
    } catch (error) {
      console.error('Failed to save fallback credentials:', error);
      throw new CredentialError(`Failed to save credentials: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Simple encryption of API keys
   * Note: This adds another layer of protection but is not foolproof since the encryption key
   * is stored in the code. For a production app, consider more sophisticated approaches.
   */
  private encrypt(text: string): string {
    // A fixed key for encryption - in a real app, use a more secure approach
    // This is just to add an extra layer on top of the system credential store
    const key = crypto.scryptSync('vid-studio-secret-key', 'salt', 32);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    // Return IV + encrypted data
    return iv.toString('hex') + ':' + encrypted;
  }

  /**
   * Decrypt an encrypted API key
   */
  private decrypt(encryptedText: string): string {
    const key = crypto.scryptSync('vid-studio-secret-key', 'salt', 32);
    const parts = encryptedText.split(':');
    const iv = Buffer.from(parts[0], 'hex');
    const encryptedData = parts[1];
    
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  }
} 