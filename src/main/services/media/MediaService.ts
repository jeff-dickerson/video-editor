import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';
import {
  MediaItem,
  MediaLibrary,
  MediaType,
  ImportResult,
  ImportOptions,
  getMediaTypeFromExtension,
  SUPPORTED_VIDEO_EXTENSIONS,
  SUPPORTED_AUDIO_EXTENSIONS,
  SUPPORTED_IMAGE_EXTENSIONS
} from '../../../shared/types/media';

export class MediaService {
  private static instance: MediaService;
  private library: MediaLibrary;
  private libraryPath: string;
  private thumbnailDir: string;

  private constructor() {
    const userDataPath = app.getPath('userData');
    this.libraryPath = path.join(userDataPath, 'media-library.json');
    this.thumbnailDir = path.join(userDataPath, 'thumbnails');
    
    this.library = { items: [], lastUpdated: Date.now() };
    this.ensureDirectories();
    this.loadLibrary();
  }

  public static getInstance(): MediaService {
    if (!MediaService.instance) {
      MediaService.instance = new MediaService();
    }
    return MediaService.instance;
  }

  private ensureDirectories(): void {
    if (!fs.existsSync(this.thumbnailDir)) {
      fs.mkdirSync(this.thumbnailDir, { recursive: true });
    }
  }

  private loadLibrary(): void {
    try {
      if (fs.existsSync(this.libraryPath)) {
        const data = fs.readFileSync(this.libraryPath, 'utf-8');
        this.library = JSON.parse(data);
      }
    } catch (error) {
      console.error('Failed to load media library:', error);
      this.library = { items: [], lastUpdated: Date.now() };
    }
  }

  private saveLibrary(): void {
    try {
      this.library.lastUpdated = Date.now();
      fs.writeFileSync(this.libraryPath, JSON.stringify(this.library, null, 2));
    } catch (error) {
      console.error('Failed to save media library:', error);
    }
  }

  public async importFile(
    filePath: string,
    options: ImportOptions = {}
  ): Promise<ImportResult> {
    try {
      await fs.promises.access(filePath, fs.constants.R_OK);
      const stats = await fs.promises.stat(filePath);
      
      if (stats.size === 0) {
        return { success: false, error: 'File is empty' };
      }

      const fileName = path.basename(filePath);
      const mediaType = getMediaTypeFromExtension(fileName);
      
      if (!mediaType) {
        return { 
          success: false, 
          error: `Unsupported file format. Supported: ${[...SUPPORTED_VIDEO_EXTENSIONS, ...SUPPORTED_AUDIO_EXTENSIONS, ...SUPPORTED_IMAGE_EXTENSIONS].join(', ')}`
        };
      }

      const existingItem = this.library.items.find(item => item.path === filePath);
      if (existingItem) {
        return { success: true, mediaItem: existingItem };
      }

      const mediaItem: MediaItem = {
        id: uuidv4(),
        name: fileName,
        path: filePath,
        type: mediaType,
        size: stats.size,
        importedAt: Date.now()
      };

      if (options.extractMetadata) {
        const metadata = await this.extractMetadata(filePath, mediaType);
        mediaItem.metadata = metadata;
        if (metadata?.duration) {
          mediaItem.duration = metadata.duration;
        }
      }

      if (options.generateThumbnails && mediaType === 'video') {
        mediaItem.thumbnail = await this.generateThumbnail(filePath, mediaItem.id);
      }

      this.library.items.push(mediaItem);
      this.saveLibrary();

      return { success: true, mediaItem };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error during import';
      return { success: false, error: errorMessage };
    }
  }

  private async extractMetadata(
    filePath: string,
    _mediaType: MediaType
  ): Promise<{ duration?: number; width?: number; height?: number }> {
    return {};
  }

  private async generateThumbnail(
    _filePath: string,
    _itemId: string
  ): Promise<string | undefined> {
    return undefined;
  }

  public async importFiles(
    filePaths: string[],
    options: ImportOptions = {}
  ): Promise<ImportResult[]> {
    const results: ImportResult[] = [];
    for (const filePath of filePaths) {
      const result = await this.importFile(filePath, options);
      results.push(result);
    }
    return results;
  }

  public getLibrary(): MediaLibrary {
    return { ...this.library };
  }

  public getItem(id: string): MediaItem | undefined {
    return this.library.items.find(item => item.id === id);
  }

  public getItemByPath(filePath: string): MediaItem | undefined {
    return this.library.items.find(item => item.path === filePath);
  }

  public getAllItems(): MediaItem[] {
    return [...this.library.items];
  }

  public getItemsByType(type: MediaType): MediaItem[] {
    return this.library.items.filter(item => item.type === type);
  }

  public searchItems(query: string): MediaItem[] {
    const lowerQuery = query.toLowerCase();
    return this.library.items.filter(item =>
      item.name.toLowerCase().includes(lowerQuery) ||
      item.path.toLowerCase().includes(lowerQuery)
    );
  }

  public async deleteItem(id: string): Promise<boolean> {
    const index = this.library.items.findIndex(item => item.id === id);
    if (index === -1) {
      return false;
    }

    const item = this.library.items[index];
    
    if (item.thumbnail) {
      try {
        await fs.promises.unlink(item.thumbnail);
      } catch (error) {
        console.error('Failed to delete thumbnail:', error);
      }
    }

    this.library.items.splice(index, 1);
    this.saveLibrary();
    return true;
  }

  public async removeFileFromLibrary(filePath: string): Promise<boolean> {
    const index = this.library.items.findIndex(item => item.path === filePath);
    if (index === -1) {
      return false;
    }

    this.library.items.splice(index, 1);
    this.saveLibrary();
    return true;
  }

  public clearLibrary(): void {
    this.library = { items: [], lastUpdated: Date.now() };
    this.saveLibrary();
  }

  public async validateItem(id: string): Promise<boolean> {
    const item = this.getItem(id);
    if (!item) return false;
    
    try {
      await fs.promises.access(item.path, fs.constants.R_OK);
      return true;
    } catch {
      return false;
    }
  }

  public async getValidItems(): Promise<MediaItem[]> {
    const validItems: MediaItem[] = [];
    for (const item of this.library.items) {
      const isValid = await this.validateItem(item.id);
      if (isValid) {
        validItems.push(item);
      }
    }
    return validItems;
  }
}

export default MediaService.getInstance();