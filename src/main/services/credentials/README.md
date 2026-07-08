# API Credential Management

This module provides secure storage for API keys and other sensitive credentials used in transcription services. It leverages the OS-native secure storage mechanisms for maximum security.

## Architecture

The credential management system consists of three main components:

1. **CredentialManager**: Core class that interfaces directly with the OS-specific credential stores:
   - Windows: Windows Credential Manager
   - macOS: Keychain
   - Linux: libsecret / Secret Service API

2. **ApiKeyStorage**: Facade that provides a simplified interface for application-specific credential management, with additional features like metadata tracking and validation.

3. **IPC Handlers**: Bridge between main process secure storage and renderer process UI.

## Security Features

- **Native OS Security**: Keys are stored in the OS's secure credential storage, which typically provides:
  - Encryption at rest
  - Access control
  - Process isolation

- **Additional Encryption**: Keys are encrypted using AES-256-CBC before storage, adding an extra security layer.

- **Key Validation**: Format validation for different service API keys helps prevent storing invalid keys.

- **Minimal Exposure**: Keys are never stored in application state or localStorage where they could be compromised.

## Usage

### Main Process (Electron)

```typescript
import { ApiKeyStorage } from './services/credentials/ApiKeyStorage';

const apiKeyStorage = ApiKeyStorage.getInstance();

// Store an API key
await apiKeyStorage.setApiKey('openai', 'sk-your-api-key');

// Retrieve an API key
const apiKey = await apiKeyStorage.getApiKey('openai');

// Check if a service has an API key
const hasKey = await apiKeyStorage.hasApiKey('google');

// Delete an API key
await apiKeyStorage.deleteApiKey('azure');

// Get information about all stored API keys
const keyInfo = await apiKeyStorage.getApiKeyInfo();
```

### Renderer Process (React)

```typescript
import { ApiKeyService } from '../../services/ApiKeyService';

const apiKeyService = ApiKeyService.getInstance();

// Store an API key
const result = await apiKeyService.setApiKey('openai', 'sk-your-api-key');

// Retrieve an API key
const apiKey = await apiKeyService.getApiKey('openai');

// Validate an API key format before storing
const isValid = await apiKeyService.validateApiKey('openai', 'sk-test-key');
```

## Error Handling

All methods in both `CredentialManager` and `ApiKeyStorage` include comprehensive error handling to ensure that credential operations fail gracefully and provide meaningful error messages.

## Future Improvements

Potential future enhancements include:

- Key rotation policies
- Automatic validation with service endpoints
- Usage monitoring and reporting
- Support for more complex credential types (token pairs, certificates, etc.) 