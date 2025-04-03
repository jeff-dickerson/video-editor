declare const MAIN_WINDOW_WEBPACK_ENTRY: string;

import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { WhisperTranscriptionManager } from './services/transcription/WhisperTranscriptionManager';
import { TranscriptionResult } from './services/transcription/TranscriptionService';
import { TranscriptionServiceManager } from './services/transcription/TranscriptionServiceManager';
import { TranscriptionServiceType } from './services/transcription/TranscriptionServiceFactory';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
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
      preload: path.join(__dirname, '../preload/preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    title: 'Video Editor',
  });

  // and load the index.html of the app.
  mainWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);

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
app.on('ready', createWindow);

// Quit when all windows are closed, except on macOS where it's common
// for applications to stay open until the user quits explicitly with Cmd + Q
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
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