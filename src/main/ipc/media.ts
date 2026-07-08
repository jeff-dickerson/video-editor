import { ipcMain, dialog } from 'electron';
import MediaService from '../services/media/MediaService';
import { ImportOptions, MediaItem, MediaType } from '../../shared/types/media';

export const MEDIA_CHANNELS = {
  IMPORT_FILE: 'media:import-file',
  IMPORT_FILES: 'media:import-files',
  GET_LIBRARY: 'media:get-library',
  GET_ITEM: 'media:get-item',
  GET_BY_TYPE: 'media:get-by-type',
  SEARCH: 'media:search',
  DELETE: 'media:delete',
  VALIDATE: 'media:validate',
  SHOW_IMPORT_DIALOG: 'media:show-import-dialog',
};

export function setupMediaIPC(): void {
  ipcMain.handle(MEDIA_CHANNELS.IMPORT_FILE, async (_event, filePath: string, options?: ImportOptions) => {
    return MediaService.importFile(filePath, options);
  });

  ipcMain.handle(MEDIA_CHANNELS.IMPORT_FILES, async (_event, filePaths: string[], options?: ImportOptions) => {
    return MediaService.importFiles(filePaths, options);
  });

  ipcMain.handle(MEDIA_CHANNELS.GET_LIBRARY, () => {
    return MediaService.getLibrary();
  });

  ipcMain.handle(MEDIA_CHANNELS.GET_ITEM, (_event, id: string) => {
    return MediaService.getItem(id);
  });

  ipcMain.handle(MEDIA_CHANNELS.GET_BY_TYPE, (_event, type: MediaType) => {
    return MediaService.getItemsByType(type);
  });

  ipcMain.handle(MEDIA_CHANNELS.SEARCH, (_event, query: string) => {
    return MediaService.searchItems(query);
  });

  ipcMain.handle(MEDIA_CHANNELS.DELETE, async (_event, id: string) => {
    return MediaService.deleteItem(id);
  });

  ipcMain.handle(MEDIA_CHANNELS.VALIDATE, async (_event, id: string) => {
    return MediaService.validateItem(id);
  });

  ipcMain.handle(MEDIA_CHANNELS.SHOW_IMPORT_DIALOG, async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'All Media', extensions: ['mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v', 'mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'] },
        { name: 'Videos', extensions: ['mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v'] },
        { name: 'Audio', extensions: ['mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac'] },
        { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'] }
      ]
    });

    if (canceled || filePaths.length === 0) {
      return [];
    }

    const results = await MediaService.importFiles(filePaths, { generateThumbnails: true, extractMetadata: true });
    return results.filter(r => r.success).map(r => r.mediaItem as MediaItem);
  });
}

export function teardownMediaIPC(): void {
  Object.values(MEDIA_CHANNELS).forEach(channel => {
    ipcMain.removeHandler(channel);
  });
}