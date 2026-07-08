declare const MAIN_WINDOW_WEBPACK_ENTRY: string;
declare const MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY: string;

import { app, BrowserWindow, ipcMain, dialog, protocol } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { WhisperTranscriptionManager } from './services/transcription/WhisperTranscriptionManager';
import { TranscriptionResult } from './services/transcription/TranscriptionService';
import { TranscriptionServiceManager } from './services/transcription/TranscriptionServiceManager';
import { TranscriptionServiceType } from './services/transcription/TranscriptionServiceFactory';
import { registerApiKeyHandlers, unregisterApiKeyHandlers } from './ipc/handlers/apiKeyHandlers';
import { setupSettingsIPC } from './ipc/settings';
import { setupWaveformIPC } from './ipc/waveform';
import { setupMediaIPC, teardownMediaIPC } from './ipc/media';
import { setupSidecarIPC, teardownSidecarIPC } from './ipc/sidecar';
import { setupRecordingIPC, teardownRecordingIPC } from './ipc/recording';
import { sidecarManager } from './services/sidecar/SidecarManager';

// Copy preload.js to the output directory
const preloadPath = path.join(__dirname, 'preload.js');
const sourcePath = path.join(__dirname, '..', '..', 'src', 'preload', 'preload.js');

// Always refresh: a stale copy silently strips newly added bridge APIs.
try {
  if (fs.existsSync(sourcePath)) {
    fs.copyFileSync(sourcePath, preloadPath);
    console.log('Copied preload.js to output directory');
  }
} catch (err) {
  console.error('Failed to copy preload.js:', err);
}

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
}

// Local media is served over a custom media:// protocol: the renderer runs on
// an http(s) origin (dev server / packaged file), where Chromium blocks
// file:// subresources — <video src="file://..."> yields "no supported
// sources". Must be registered before app ready; `stream: true` enables
// range requests so <video> can seek.
protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { stream: true, supportFetchAPI: true } },
]);

/** media:///C:/path/to/file.mp4 → C:\path\to\file.mp4 */
function mediaUrlToPath(url: string): string {
  let p = decodeURI(url.replace(/^media:\/\//, ''));
  // strip the leading slash before a Windows drive letter
  if (/^\/[A-Za-z]:/.test(p)) {
    p = p.slice(1);
  }
  return path.normalize(p);
}

// Keep a global reference of the window object to prevent it from being garbage collected
let mainWindow: BrowserWindow | null = null;

// Transcription manager instance
let transcriptionManager: WhisperTranscriptionManager | null = null;

// Get the service manager
const transcriptionServiceManager = TranscriptionServiceManager.getInstance();

const createWindow = (): void => {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    title: 'Video Editor',
  });

  // Load the renderer. In dev, bypass the HTTP cache: Chromium happily
  // serves a stale bundle from disk cache across restarts, which resurrects
  // already-fixed renderer crashes.
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    mainWindow.webContents.session.clearCache().finally(() => {
      mainWindow?.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);
    });
  } else {
    mainWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);
  }

  // Open the DevTools in development mode
  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }

  // Log any errors that occur during page load
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error(`Failed to load: ${errorDescription}`);
  });

  // Emitted when the window is closed
  mainWindow.on('closed', () => {
    // Dereference the window object
    mainWindow = null;
  });
};

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
app.on('ready', () => {
  protocol.registerFileProtocol('media', (request, callback) => {
    try {
      callback({ path: mediaUrlToPath(request.url) });
    } catch (err) {
      console.error('media:// protocol error:', err);
      callback({ error: -6 }); // FILE_NOT_FOUND
    }
  });

  createWindow();

  // Register IPC handlers
  registerApiKeyHandlers();
  setupSettingsIPC();
  setupWaveformIPC();
  setupMediaIPC();
  setupSidecarIPC();
  setupRecordingIPC();
  // Warm the sidecar in the background; readiness is gated by its health poll.
  sidecarManager.start().catch((err) => {
    console.error('Sidecar failed to start:', err);
  });
});

// Quit when all windows are closed, except on macOS where it's common
// for applications to stay open until the user quits explicitly with Cmd + Q
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // Unregister IPC handlers before quitting
    unregisterApiKeyHandlers();
    app.quit();
  }
});

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (mainWindow === null) {
    createWindow();
  }
});

app.on('will-quit', () => {
  // Unregister IPC handlers when quitting
  unregisterApiKeyHandlers();
  teardownMediaIPC();
  teardownSidecarIPC();
  teardownRecordingIPC();
});

// Set up IPC handlers for file operations
ipcMain.handle('handle-video-file', async (event, filePath) => {
  try {
    // Verify file exists and is accessible
    await fs.promises.access(filePath, fs.constants.R_OK);

    // Get file stats
    const stats = await fs.promises.stat(filePath);
    
    // Basic validation
    if (stats.size === 0) {
      throw new Error('File is empty');
    }

    // Store file information in main process
    const fileInfo = {
      path: filePath,
      size: stats.size,
      lastModified: stats.mtime,
    };

    // Send success message back to renderer
    mainWindow?.webContents.send('video-loaded', filePath);

    return fileInfo;
  } catch (error: unknown) {
    console.error('Error handling video file:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    mainWindow?.webContents.send('video-error', errorMessage);
    throw error;
  }
});

// Set up any needed IPC handlers here
ipcMain.handle('ping', () => 'pong');

// Update API key handler
ipcMain.handle('set-api-key', async (event, service: TranscriptionServiceType, apiKey: string) => {
  const isValid = await transcriptionServiceManager.setApiKey(service, apiKey);
  
  return { 
    success: isValid,
    error: isValid ? undefined : 'Invalid API key or service unavailable'
  };
});

// Handle service preference
ipcMain.handle('set-preferred-service', (event, service: TranscriptionServiceType) => {
  const success = transcriptionServiceManager.setPreferredService(service);
  
  return {
    success,
    error: success ? undefined : 'Service not configured with API key'
  };
});

// Handle language preference
ipcMain.handle('set-default-language', (event, language: string) => {
  transcriptionServiceManager.setDefaultLanguage(language);
  return { success: true };
});

// Get transcription services info
ipcMain.handle('get-transcription-services', () => {
  return {
    preferred: transcriptionServiceManager.getPreferredService(),
    available: transcriptionServiceManager.getAvailableServices(),
    defaultLanguage: transcriptionServiceManager.getDefaultLanguage()
  };
});

// Updated transcribe video handler
ipcMain.handle('transcribe-video', async (event, filePath: string, options = {}) => {
  const transcriptionManager = transcriptionServiceManager.getTranscriptionManager();
  
  if (!transcriptionManager) {
    throw new Error('Transcription service not initialized. Please set an API key first.');
  }
  
  try {
    // Forward progress events to the renderer
    transcriptionManager.on('progress', (progress) => {
      mainWindow?.webContents.send('transcription-progress', progress);
    });
    
    // Start transcription with language preference
    const transcriptionOptions = {
      language: transcriptionServiceManager.getDefaultLanguage(),
      ...options
    };
    
    const result = await transcriptionManager.transcribeVideo(filePath, transcriptionOptions);
    mainWindow?.webContents.send('transcription-complete', result);
    
    return result;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown transcription error';
    mainWindow?.webContents.send('transcription-error', errorMessage);
    console.error('Transcription error:', error);
    throw error;
  }
});

// Handle transcription cancellation
ipcMain.handle('cancel-transcription', async () => {
  const manager = transcriptionServiceManager.getTranscriptionManager();
  if (manager && manager.isCurrentlyProcessing()) {
    await manager.cancelTranscription();
    return { success: true };
  }
  return { success: false, error: 'No transcription in progress' };
});

// Add the showOpenDialog handler after the other IPC handlers
ipcMain.handle('show-open-dialog', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [
      { name: 'Videos', extensions: ['mp4', 'webm', 'mov', 'avi', 'mkv'] }
    ]
  });
  
  return canceled ? null : filePaths[0];
}); 