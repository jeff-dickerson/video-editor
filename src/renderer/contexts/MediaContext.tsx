import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';

export interface MediaItem {
  id: string;
  name: string;
  path: string;
  type: 'video' | 'audio' | 'image';
  size: number;
  duration?: number;
  thumbnail?: string;
  importedAt: number;
  metadata?: MediaMetadata;
}

export interface MediaMetadata {
  duration?: number;
  width?: number;
  height?: number;
  fps?: number;
  bitrate?: number;
  codec?: string;
}

export interface ImportResult {
  success: boolean;
  mediaItem?: MediaItem;
  error?: string;
}

interface MediaContextType {
  items: MediaItem[];
  isLoading: boolean;
  error: string | null;
  selectedItem: MediaItem | null;
  searchQuery: string;
  loadLibrary: () => Promise<void>;
  importFile: (filePath: string) => Promise<ImportResult>;
  importFiles: (filePaths: string[]) => Promise<ImportResult[]>;
  importFromDialog: () => Promise<MediaItem[]>;
  deleteItem: (id: string) => Promise<boolean>;
  searchItems: (query: string) => Promise<void>;
  setSelectedItem: (item: MediaItem | null) => void;
  getItem: (id: string) => Promise<MediaItem | undefined>;
  getItemsByType: (type: 'video' | 'audio' | 'image') => Promise<MediaItem[]>;
}

const MediaContext = createContext<MediaContextType | undefined>(undefined);

export const MediaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const loadLibrary = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const library = await window.api.media.getLibrary();
      setItems(library.items);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load media library';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const importFile = useCallback(async (filePath: string): Promise<ImportResult> => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await window.api.media.importFile(filePath, {
        generateThumbnails: true,
        extractMetadata: true
      });
      if (result.success && result.mediaItem) {
        setItems(prev => {
          const exists = prev.some(item => item.path === result.mediaItem!.path);
          if (exists) return prev;
          return [...prev, result.mediaItem!];
        });
      }
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to import file';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const importFiles = useCallback(async (filePaths: string[]): Promise<ImportResult[]> => {
    setIsLoading(true);
    setError(null);
    try {
      const results = await window.api.media.importFiles(filePaths, {
        generateThumbnails: true,
        extractMetadata: true
      });
      const successfulItems = results
        .filter(r => r.success && r.mediaItem)
        .map(r => r.mediaItem!);
      
      setItems(prev => {
        const existingPaths = new Set(prev.map(item => item.path));
        const newItems = successfulItems.filter(item => !existingPaths.has(item.path));
        return [...prev, ...newItems];
      });
      
      return results;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to import files';
      setError(errorMessage);
      return [{ success: false, error: errorMessage }];
    } finally {
      setIsLoading(false);
    }
  }, []);

  const importFromDialog = useCallback(async (): Promise<MediaItem[]> => {
    setIsLoading(true);
    setError(null);
    try {
      const importedItems = await window.api.media.showImportDialog();
      if (importedItems.length > 0) {
        setItems(prev => {
          const existingPaths = new Set(prev.map(item => item.path));
          const newItems = importedItems.filter(item => !existingPaths.has(item.path));
          return [...prev, ...newItems];
        });
      }
      return importedItems;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to import from dialog';
      setError(errorMessage);
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  const deleteItem = useCallback(async (id: string): Promise<boolean> => {
    try {
      const success = await window.api.media.delete(id);
      if (success) {
        setItems(prev => prev.filter(item => item.id !== id));
        if (selectedItem?.id === id) {
          setSelectedItem(null);
        }
      }
      return success;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to delete item';
      setError(errorMessage);
      return false;
    }
  }, [selectedItem]);

  const searchItems = useCallback(async (query: string): Promise<void> => {
    setSearchQuery(query);
    if (!query.trim()) {
      await loadLibrary();
      return;
    }
    
    setIsLoading(true);
    try {
      const results = await window.api.media.search(query);
      setItems(results);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Search failed';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [loadLibrary]);

  const getItem = useCallback(async (id: string): Promise<MediaItem | undefined> => {
    return window.api.media.getItem(id);
  }, []);

  const getItemsByType = useCallback(async (type: 'video' | 'audio' | 'image'): Promise<MediaItem[]> => {
    return window.api.media.getByType(type);
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const contextValue: MediaContextType = {
    items,
    isLoading,
    error,
    selectedItem,
    searchQuery,
    loadLibrary,
    importFile,
    importFiles,
    importFromDialog,
    deleteItem,
    searchItems,
    setSelectedItem,
    getItem,
    getItemsByType
  };

  return (
    <MediaContext.Provider value={contextValue}>
      {children}
    </MediaContext.Provider>
  );
};

export const useMedia = (): MediaContextType => {
  const context = useContext(MediaContext);
  if (context === undefined) {
    throw new Error('useMedia must be used within a MediaProvider');
  }
  return context;
};

export default MediaContext;