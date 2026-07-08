import React, { useState, useCallback, DragEvent } from 'react';
import { useMedia, MediaItem } from '../../contexts/MediaContext';
import './MediaBrowser.css';

interface MediaBrowserProps {
  onSelectMedia?: (item: MediaItem) => void;
  onImportClick?: () => void;
}

type MediaFilter = 'all' | 'video' | 'audio' | 'image';

const MediaBrowser: React.FC<MediaBrowserProps> = ({ onSelectMedia, onImportClick }) => {
  const {
    items,
    isLoading,
    error,
    selectedItem,
    searchQuery,
    importFiles,
    importFromDialog,
    deleteItem,
    searchItems,
    setSelectedItem,
  } = useMedia();

  const [filter, setFilter] = useState<MediaFilter>('all');
  const [isDragging, setIsDragging] = useState(false);

  const filteredItems = items.filter(item => {
    if (filter === 'all') return true;
    return item.type === filter;
  });

  const formatDuration = (seconds?: number): string => {
    if (!seconds) return '';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };

  const handleDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(async (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    const validPaths = files
      .filter(file => {
        const ext = file.name.split('.').pop()?.toLowerCase();
        const validExts = ['mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v', 'mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];
        return ext && validExts.includes(ext);
      })
      .map(file => (file as any).path);

    if (validPaths.length > 0) {
      await importFiles(validPaths);
    }
  }, [importFiles]);

  const handleItemClick = useCallback((item: MediaItem) => {
    setSelectedItem(item);
    onSelectMedia?.(item);
  }, [setSelectedItem, onSelectMedia]);

  const handleImportClick = useCallback(async () => {
    if (onImportClick) {
      onImportClick();
    } else {
      await importFromDialog();
    }
  }, [onImportClick, importFromDialog]);

  const handleDelete = useCallback(async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await deleteItem(id);
  }, [deleteItem]);

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    searchItems(e.target.value);
  }, [searchItems]);

  const getMediaIcon = (type: string): string => {
    switch (type) {
      case 'video': return '🎬';
      case 'audio': return '🎵';
      case 'image': return '🖼️';
      default: return '📄';
    }
  };

  const handleItemDragStart = useCallback((e: DragEvent, item: MediaItem) => {
    e.dataTransfer.setData('application/json', JSON.stringify({
      id: item.id,
      name: item.name,
      path: item.path,
      type: item.type,
      duration: item.duration || 5,
      size: item.size
    }));
    e.dataTransfer.effectAllowed = 'copy';
  }, []);

  return (
    <div
      className={`media-browser ${isDragging ? 'drag-active' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="media-browser-header">
        <h3 className="media-browser-title">Media Library</h3>
        <button className="media-import-button" onClick={handleImportClick}>
          <span>➕</span>
          Import
        </button>
      </div>

      <div className="media-search-container">
        <input
          type="text"
          className="media-search-input"
          placeholder="Search media..."
          value={searchQuery}
          onChange={handleSearchChange}
        />
      </div>

      <div className="media-tabs">
        <button
          className={`media-tab ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          All ({items.length})
        </button>
        <button
          className={`media-tab ${filter === 'video' ? 'active' : ''}`}
          onClick={() => setFilter('video')}
        >
          Video ({items.filter(i => i.type === 'video').length})
        </button>
        <button
          className={`media-tab ${filter === 'audio' ? 'active' : ''}`}
          onClick={() => setFilter('audio')}
        >
          Audio ({items.filter(i => i.type === 'audio').length})
        </button>
        <button
          className={`media-tab ${filter === 'image' ? 'active' : ''}`}
          onClick={() => setFilter('image')}
        >
          Image ({items.filter(i => i.type === 'image').length})
        </button>
      </div>

      <div className="media-list">
        {isLoading && (
          <div className="media-empty-state">
            <p>Loading...</p>
          </div>
        )}

        {error && (
          <div className="media-empty-state">
            <p>Error: {error}</p>
          </div>
        )}

        {!isLoading && !error && filteredItems.length === 0 && (
          <div className={`drop-zone ${isDragging ? 'dragging' : ''}`}>
            <div className="drop-zone-icon">📁</div>
            <p className="drop-zone-text">
              Drag & drop media files here<br />
              or click Import to browse
            </p>
          </div>
        )}

        {!isLoading && !error && filteredItems.length > 0 && (
          <div className="media-grid">
            {filteredItems.map(item => (
              <div
                key={item.id}
                className={`media-item ${selectedItem?.id === item.id ? 'selected' : ''}`}
                onClick={() => handleItemClick(item)}
                draggable
                onDragStart={(e) => handleItemDragStart(e, item)}
              >
                <div className="media-item-thumbnail">
                  {item.thumbnail ? (
                    <img src={`file://${item.thumbnail}`} alt={item.name} />
                  ) : (
                    <span className="placeholder-icon">{getMediaIcon(item.type)}</span>
                  )}
                </div>
                <div className="media-item-info">
                  <div className="media-item-name" title={item.name}>
                    {item.name}
                  </div>
                  <div className="media-item-meta">
                    <span>{formatFileSize(item.size)}</span>
                    {item.duration && (
                      <span className="media-item-duration">{formatDuration(item.duration)}</span>
                    )}
                  </div>
                </div>
                <button
                  className="media-delete-button"
                  onClick={(e) => handleDelete(e, item.id)}
                  title="Remove from library"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default MediaBrowser;