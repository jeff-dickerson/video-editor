import React, { useState, useRef, useEffect, MouseEvent } from 'react';
import './Timeline.css';
import Waveform from './Waveform';

interface SceneMarker {
  id: string;
  time: number;
  label?: string;
}

// Add new interface for scene clips with start/end times
interface SceneClip {
  id: string;
  startTime: number;
  endTime: number;
  label?: string;
  transcriptText?: string;
}

interface TimelineProps {
  /**
   * Path to the current video or audio file
   */
  filePath: string;
  
  /**
   * Current playback time in seconds
   */
  currentTime: number;
  
  /**
   * Total duration of the media in seconds
   */
  duration: number;
  
  /**
   * Callback when seeking to a new position
   */
  onSeek: (time: number) => void;
  
  /**
   * List of scene markers with timestamps (legacy)
   */
  sceneMarkers: SceneMarker[];
  
  /**
   * List of scene clips with start and end times
   */
  sceneClips?: SceneClip[];
  
  /**
   * Callback when a scene marker is clicked
   */
  onSceneMarkerClick?: (id: string, time: number) => void;
  
  /**
   * Callback when a scene clip is clicked
   */
  onSceneClipClick?: (id: string, startTime: number) => void;
  
  /**
   * Callback when scene boundaries are changed
   */
  onSceneBoundaryChange?: (clipId: string, newStartTime: number, newEndTime: number) => void;
  
  /**
   * Callback when scenes are rearranged via drag and drop
   */
  onSceneRearrange?: (draggedClipId: string, targetClipId: string) => void;
  
  /**
   * Callback when a scene is deleted
   */
  onSceneDelete?: (clipId: string) => void;
  
  /**
   * Callback when a scene is split at a specific time
   */
  onSceneSplit?: (clipId: string, splitTime: number) => void;
  
  /**
   * Callback when scenes are merged
   */
  onSceneMerge?: (firstClipId: string, secondClipId: string) => void;
  
  /**
   * Callback when a scene is duplicated
   */
  onSceneDuplicate?: (clipId: string) => void;
  
  /**
   * Callback when a scene is renamed
   */
  onSceneRename?: (clipId: string, newLabel: string) => void;
  
  /**
   * Show audio level indicators in waveform
   */
  showAudioLevels?: boolean;
  
  /**
   * Initial track height in pixels
   */
  initialTrackHeight?: number;
}

/**
 * Timeline component that displays waveform and time markings
 */
const Timeline: React.FC<TimelineProps> = ({
  filePath,
  currentTime,
  duration,
  onSeek,
  sceneMarkers,
  sceneClips = [],
  onSceneMarkerClick,
  onSceneClipClick,
  onSceneBoundaryChange,
  onSceneRearrange,
  onSceneDelete,
  onSceneSplit,
  onSceneMerge,
  onSceneDuplicate,
  onSceneRename,
  showAudioLevels = true,
  initialTrackHeight = 60
}) => {
  // State for zoom control
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [timelineWidth, setTimelineWidth] = useState<number>(0);
  const [audioLevelsEnabled, setAudioLevelsEnabled] = useState<boolean>(showAudioLevels);
  
  // State for track height adjustment
  const [trackHeight, setTrackHeight] = useState<number>(initialTrackHeight);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  
  // State for scene clip selection and manipulation
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [hoveredClipId, setHoveredClipId] = useState<string | null>(null);
  const [draggingBoundary, setDraggingBoundary] = useState<{
    clipId: string;
    isStartBoundary: boolean;
    initialX: number;
    initialTime: number;
  } | null>(null);
  const [draggingClip, setDraggingClip] = useState<{
    clipId: string;
    initialX: number;
    initialTime: number;
  } | null>(null);
  const [dragOverClipId, setDragOverClipId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    clipId: string;
    x: number;
    y: number;
  } | null>(null);
  
  // Refs
  const timelineRef = useRef<HTMLDivElement>(null);
  const timelineContainerRef = useRef<HTMLDivElement>(null);
  const resizeStartY = useRef<number>(0);
  const resizeStartHeight = useRef<number>(0);
  // Drag handlers are registered on document inside mousedown, so they must
  // read drag state through refs — their closures would otherwise capture the
  // still-null state from the render in which they were created.
  const draggingBoundaryRef = useRef<{
    clipId: string;
    isStartBoundary: boolean;
    initialX: number;
    initialTime: number;
  } | null>(null);
  const draggingClipRef = useRef<{
    clipId: string;
    initialX: number;
    initialTime: number;
  } | null>(null);
  const dragOverClipIdRef = useRef<string | null>(null);
  
  // Calculate the width of the timeline based on zoom
  const getZoomedWidth = () => {
    if (!timelineRef.current) return 0;
    const baseWidth = timelineRef.current.clientWidth;
    return baseWidth * zoomLevel;
  };
  
  // Update dimensions when zoom changes
  useEffect(() => {
    if (timelineRef.current) {
      setTimelineWidth(getZoomedWidth());
    }
  }, [zoomLevel]);
  
  // Update dimensions on window resize
  useEffect(() => {
    const handleResize = () => {
      if (timelineRef.current) {
        setTimelineWidth(getZoomedWidth());
      }
    };
    
    window.addEventListener('resize', handleResize);
    handleResize();
    
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [zoomLevel]);
  
  // Generate time markings based on duration and zoom
  const generateTimeMarkings = () => {
    if (duration <= 0) return [];
    
    const markings = [];
    const step = getTimeStep();
    const totalMarks = Math.ceil(duration / step);
    
    for (let i = 0; i <= totalMarks; i++) {
      const time = i * step;
      if (time <= duration) {
        markings.push({
          time,
          label: formatTime(time)
        });
      }
    }
    
    return markings;
  };
  
  // Determine time step based on duration and zoom
  const getTimeStep = () => {
    const baseDuration = duration;
    
    // Adjust step based on zoom level and duration
    if (baseDuration > 7200) return 600; // 10 min steps for > 2 hours
    if (baseDuration > 3600) return 300; // 5 min steps for > 1 hour
    if (baseDuration > 1800) return 120; // 2 min steps for > 30 min
    if (baseDuration > 600) return 60;  // 1 min steps for > 10 min
    if (baseDuration > 300) return 30;  // 30 sec steps for > 5 min
    if (baseDuration > 60) return 10;   // 10 sec steps for > 1 min
    
    return 5; // 5 sec steps for short media
  };
  
  // Format time for display
  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    
    return `${m}:${s.toString().padStart(2, '0')}`;
  };
  
  // Calculate position on timeline based on time
  const timeToPosition = (time: number) => {
    if (duration <= 0) return 0;
    return (time / duration) * timelineWidth;
  };
  
  // Calculate time based on position
  const positionToTime = (position: number) => {
    if (timelineWidth <= 0) return 0;
    const time = (position / timelineWidth) * duration;
    return Math.max(0, Math.min(duration, time));
  };
  
  // Zoom in/out handlers
  const handleZoomIn = () => {
    setZoomLevel(prev => Math.min(prev + 0.5, 5));
  };
  
  const handleZoomOut = () => {
    setZoomLevel(prev => Math.max(prev - 0.5, 1));
  };
  
  // Handle mouse wheel for zoom
  const handleWheel = (e: React.WheelEvent) => {
    // Check if ctrl key is pressed for zoom
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      if (e.deltaY < 0) {
        handleZoomIn();
      } else {
        handleZoomOut();
      }
    }
  };
  
  // Handle clicking on timeline to seek
  const handleTimelineClick = (e: MouseEvent) => {
    if (!timelineRef.current) return;
    
    const rect = timelineRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left + (timelineContainerRef.current?.scrollLeft || 0);
    const time = positionToTime(clickX);
    
    onSeek(time);
  };
  
  // Handle scene marker click
  const handleSceneMarkerClick = (id: string, time: number, e: MouseEvent) => {
    e.stopPropagation(); // Prevent timeline click
    
    if (onSceneMarkerClick) {
      onSceneMarkerClick(id, time);
    } else {
      onSeek(time);
    }
  };
  
  // Handle scene clip drag start (for rearrangement)
  const handleClipDragStart = (e: React.MouseEvent, clipId: string, startTime: number) => {
    // Only allow dragging if not clicking on boundary handles
    if ((e.target as HTMLElement).closest('.scene-boundary-handle')) {
      return;
    }
    
    e.preventDefault();

    const dragState = {
      clipId,
      initialX: e.clientX,
      initialTime: startTime
    };
    draggingClipRef.current = dragState;
    setDraggingClip(dragState);

    document.addEventListener('mousemove', handleClipDragMove);
    document.addEventListener('mouseup', handleClipDragEnd);
  };

  // Handle scene clip drag move
  const handleClipDragMove = (e: globalThis.MouseEvent) => {
    const dragState = draggingClipRef.current;
    if (!dragState || !timelineRef.current) return;

    const rect = timelineRef.current.getBoundingClientRect();
    const deltaX = e.clientX - dragState.initialX;
    const deltaTime = rect.width > 0 ? (deltaX / rect.width) * duration / zoomLevel : 0;
    const newStartTime = Math.max(0, Math.min(duration, dragState.initialTime + deltaTime));

    // Find the clip being dragged
    const clip = getEffectiveSceneClips().find(c => c.id === dragState.clipId);
    if (!clip) return;

    const clipDuration = clip.endTime - clip.startTime;
    const newEndTime = Math.min(duration, newStartTime + clipDuration);

    // Check for collision with other clips and find drop target
    const otherClips = getEffectiveSceneClips().filter(c => c.id !== dragState.clipId);
    const dropTarget = otherClips.find(otherClip =>
      newStartTime >= otherClip.startTime && newStartTime <= otherClip.endTime ||
      newEndTime >= otherClip.startTime && newEndTime <= otherClip.endTime ||
      (newStartTime <= otherClip.startTime && newEndTime >= otherClip.endTime)
    );

    dragOverClipIdRef.current = dropTarget?.id || null;
    setDragOverClipId(dropTarget?.id || null);

    // Update clip position for visual feedback
    if (onSceneBoundaryChange) {
      onSceneBoundaryChange(clip.id, newStartTime, newEndTime);
    }
  };

  // Handle scene clip drag end
  const handleClipDragEnd = () => {
    const dragState = draggingClipRef.current;
    if (dragState && dragOverClipIdRef.current && onSceneRearrange) {
      // Perform the rearrangement
      onSceneRearrange(dragState.clipId, dragOverClipIdRef.current);
    }

    draggingClipRef.current = null;
    dragOverClipIdRef.current = null;
    setDraggingClip(null);
    setDragOverClipId(null);
    document.removeEventListener('mousemove', handleClipDragMove);
    document.removeEventListener('mouseup', handleClipDragEnd);
  };

  // Handle scene clip click (updated to support drag initiation)
  const handleSceneClipClick = (clip: SceneClip, e: React.MouseEvent) => {
    // Don't handle click if we started a drag operation
    if (draggingClip || draggingBoundary) return;
    
    e.stopPropagation(); // Prevent timeline click
    
    setSelectedClipId(clip.id);
    
    if (onSceneClipClick) {
      onSceneClipClick(clip.id, clip.startTime);
    } else {
      onSeek(clip.startTime);
    }
  };
  
  // Handle track height adjustment
  const handleTrackHeightIncrease = () => {
    setTrackHeight(prev => Math.min(prev + 20, 200)); // Max height 200px
  };

  const handleTrackHeightDecrease = () => {
    setTrackHeight(prev => Math.max(prev - 20, 40)); // Min height 40px
  };

  // Handle mouse down for track resize
  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    resizeStartY.current = e.clientY;
    resizeStartHeight.current = trackHeight;
    
    document.addEventListener('mousemove', handleResizeMove);
    document.addEventListener('mouseup', handleResizeEnd);
  };

  // Handle mouse move during resize
  const handleResizeMove = (e: globalThis.MouseEvent) => {
    if (!isResizing) return;
    
    const deltaY = e.clientY - resizeStartY.current;
    const newHeight = Math.max(40, Math.min(200, resizeStartHeight.current + deltaY));
    setTrackHeight(newHeight);
  };

  // Handle mouse up to end resize
  const handleResizeEnd = () => {
    setIsResizing(false);
    document.removeEventListener('mousemove', handleResizeMove);
    document.removeEventListener('mouseup', handleResizeEnd);
  };

  // Cleanup resize listeners on unmount
  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleResizeMove);
      document.removeEventListener('mouseup', handleResizeEnd);
    };
  }, []);

  // Save track height preference to localStorage
  useEffect(() => {
    localStorage.setItem('timeline-track-height', trackHeight.toString());
  }, [trackHeight]);

  // Load track height preference on mount
  useEffect(() => {
    const savedHeight = localStorage.getItem('timeline-track-height');
    if (savedHeight) {
      const height = parseInt(savedHeight, 10);
      if (!isNaN(height) && height >= 40 && height <= 200) {
        setTrackHeight(height);
      }
    }
  }, []);

  // Get the current scene clip that contains the current time
  const getCurrentSceneClip = (): SceneClip | null => {
    return sceneClips.find(clip => 
      currentTime >= clip.startTime && currentTime < clip.endTime
    ) || null;
  };

  // Generate scene clips from legacy scene markers if no clips provided
  const getEffectiveSceneClips = (): SceneClip[] => {
    if (sceneClips.length > 0) {
      return sceneClips;
    }
    
    // Convert markers to clips by calculating duration between markers
    const clips: SceneClip[] = [];
    for (let i = 0; i < sceneMarkers.length; i++) {
      const marker = sceneMarkers[i];
      const nextMarker = sceneMarkers[i + 1];
      const endTime = nextMarker ? nextMarker.time : duration;
      
      if (marker) {
        clips.push({
          id: marker.id,
          startTime: marker.time,
          endTime: endTime,
          label: marker.label || `Scene ${i + 1}`
        });
      }
    }
    
    return clips;
  };

  // Handle scene boundary drag start
  const handleBoundaryDragStart = (
    e: React.MouseEvent,
    clipId: string,
    isStartBoundary: boolean,
    currentTime: number
  ) => {
    e.preventDefault();
    e.stopPropagation(); // Prevent clip selection

    const dragState = {
      clipId,
      isStartBoundary,
      initialX: e.clientX,
      initialTime: currentTime
    };
    draggingBoundaryRef.current = dragState;
    setDraggingBoundary(dragState);

    document.addEventListener('mousemove', handleBoundaryDragMove);
    document.addEventListener('mouseup', handleBoundaryDragEnd);
  };

  // Handle scene boundary drag move
  const handleBoundaryDragMove = (e: globalThis.MouseEvent) => {
    const dragState = draggingBoundaryRef.current;
    if (!dragState || !timelineRef.current) return;

    const rect = timelineRef.current.getBoundingClientRect();
    const deltaX = e.clientX - dragState.initialX;
    const deltaTime = rect.width > 0 ? (deltaX / rect.width) * duration / zoomLevel : 0;
    const newTime = Math.max(0, Math.min(duration, dragState.initialTime + deltaTime));

    // Find the clip being dragged
    const clip = getEffectiveSceneClips().find(c => c.id === dragState.clipId);
    if (!clip) return;

    let newStartTime = clip.startTime;
    let newEndTime = clip.endTime;

    if (dragState.isStartBoundary) {
      // Dragging start boundary - ensure it doesn't go past the end
      newStartTime = Math.min(newTime, clip.endTime - 1); // Minimum 1 second duration
    } else {
      // Dragging end boundary - ensure it doesn't go before the start
      newEndTime = Math.max(newTime, clip.startTime + 1); // Minimum 1 second duration
    }
    
    // Update the clip boundaries immediately for visual feedback
    // This would typically update a local state that overrides the clip data
    if (onSceneBoundaryChange) {
      onSceneBoundaryChange(clip.id, newStartTime, newEndTime);
    }
  };

  // Handle scene boundary drag end
  const handleBoundaryDragEnd = () => {
    draggingBoundaryRef.current = null;
    setDraggingBoundary(null);
    document.removeEventListener('mousemove', handleBoundaryDragMove);
    document.removeEventListener('mouseup', handleBoundaryDragEnd);
  };

  // Handle right-click context menu
  const handleContextMenu = (e: React.MouseEvent, clipId: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    setContextMenu({
      clipId,
      x: e.clientX,
      y: e.clientY
    });
  };

  // Close context menu
  const closeContextMenu = () => {
    setContextMenu(null);
  };

  // Helper functions for scene operations
  const splitSceneAtTime = (clipId: string, splitTime: number) => {
    const clip = getEffectiveSceneClips().find(c => c.id === clipId);
    if (!clip || splitTime <= clip.startTime || splitTime >= clip.endTime) {
      return false;
    }
    
    // Create two new clips from the split
    const firstClip: SceneClip = {
      ...clip,
      id: `${clip.id}_1`,
      endTime: splitTime,
      label: clip.label ? `${clip.label} (Part 1)` : `Scene ${clip.id} (Part 1)`
    };
    
    const secondClip: SceneClip = {
      ...clip,
      id: `${clip.id}_2`,
      startTime: splitTime,
      label: clip.label ? `${clip.label} (Part 2)` : `Scene ${clip.id} (Part 2)`
    };
    
    // Call the callback with the split operation
    if (onSceneSplit) {
      onSceneSplit(clipId, splitTime);
    }
    
    return true;
  };

  const mergeScenes = (firstClipId: string, secondClipId: string) => {
    const firstClip = getEffectiveSceneClips().find(c => c.id === firstClipId);
    const secondClip = getEffectiveSceneClips().find(c => c.id === secondClipId);
    
    if (!firstClip || !secondClip) {
      return false;
    }
    
    // Ensure clips are adjacent
    if (firstClip.endTime !== secondClip.startTime) {
      return false;
    }
    
    // Create merged clip
    const mergedClip: SceneClip = {
      id: `${firstClip.id}_${secondClip.id}`,
      startTime: firstClip.startTime,
      endTime: secondClip.endTime,
      label: `${firstClip.label || `Scene ${firstClip.id}`} + ${secondClip.label || `Scene ${secondClip.id}`}`,
      transcriptText: [firstClip.transcriptText, secondClip.transcriptText]
        .filter(Boolean)
        .join(' ')
    };
    
    // Call the callback with the merge operation
    if (onSceneMerge) {
      onSceneMerge(firstClipId, secondClipId);
    }
    
    return true;
  };

  const duplicateScene = (clipId: string) => {
    const clip = getEffectiveSceneClips().find(c => c.id === clipId);
    if (!clip) {
      return false;
    }
    
    // Create duplicate clip positioned after the original
    const duplicateClip: SceneClip = {
      ...clip,
      id: `${clip.id}_copy`,
      startTime: clip.endTime,
      endTime: clip.endTime + (clip.endTime - clip.startTime), // Same duration
      label: clip.label ? `${clip.label} (Copy)` : `Scene ${clip.id} (Copy)`
    };
    
    // Call the callback with the duplicate operation
    if (onSceneDuplicate) {
      onSceneDuplicate(clipId);
    }
    
    return true;
  };

  // Enhanced handle context menu actions with proper operation logic
  const handleContextMenuAction = (action: string, clipId: string) => {
    const clip = getEffectiveSceneClips().find(c => c.id === clipId);
    if (!clip) return;
    
    switch (action) {
      case 'delete':
        if (onSceneDelete) {
          onSceneDelete(clipId);
        }
        break;
      case 'split':
        splitSceneAtTime(clipId, currentTime);
        break;
      case 'duplicate':
        duplicateScene(clipId);
        break;
      case 'merge-next':
        const nextClip = getEffectiveSceneClips().find(c => c.startTime === clip.endTime);
        if (nextClip) {
          mergeScenes(clipId, nextClip.id);
        }
        break;
      case 'merge-prev':
        const prevClip = getEffectiveSceneClips().find(c => c.endTime === clip.startTime);
        if (prevClip) {
          mergeScenes(prevClip.id, clipId);
        }
        break;
      case 'rename':
        if (onSceneRename) {
          const newLabel = prompt('Enter new scene name:', clip.label || `Scene ${clip.id}`);
          if (newLabel && newLabel.trim()) {
            onSceneRename(clipId, newLabel.trim());
          }
        }
        break;
    }
    
    closeContextMenu();
  };

  // Close context menu when clicking outside
  useEffect(() => {
    const handleClickOutside = () => {
      if (contextMenu) {
        closeContextMenu();
      }
    };
    
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [contextMenu]);

  // Keyboard shortcuts for scene editing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle shortcuts when a scene is selected
      if (!selectedClipId) return;
      
      const clip = getEffectiveSceneClips().find(c => c.id === selectedClipId);
      if (!clip) return;
      
      // Don't handle shortcuts if user is typing in an input field
      if (document.activeElement?.tagName === 'INPUT' || 
          document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }
      
      const clips = getEffectiveSceneClips();
      const clipIndex = clips.findIndex(c => c.id === selectedClipId);
      
      switch (e.key) {
        case 'Delete':
        case 'Backspace':
          e.preventDefault();
          if (onSceneDelete) {
            onSceneDelete(selectedClipId);
          }
          break;
          
        case 's':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            // Split scene at current time
            if (currentTime > clip.startTime && currentTime < clip.endTime && onSceneSplit) {
              onSceneSplit(selectedClipId, currentTime);
            }
          }
          break;
          
        case 'd':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            // Duplicate scene
            if (onSceneDuplicate) {
              onSceneDuplicate(selectedClipId);
            }
          }
          break;
          
        case 'ArrowLeft':
          if (e.shiftKey && e.ctrlKey) {
            e.preventDefault();
            // Merge with previous scene
            if (clipIndex > 0 && clips[clipIndex - 1]?.endTime === clip.startTime && onSceneMerge) {
              onSceneMerge(clips[clipIndex - 1]!.id, selectedClipId);
            }
          } else if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            // Select previous scene
            if (clipIndex > 0 && clips[clipIndex - 1]) {
              setSelectedClipId(clips[clipIndex - 1]!.id);
              onSeek(clips[clipIndex - 1]!.startTime);
            }
          }
          break;
          
        case 'ArrowRight':
          if (e.shiftKey && e.ctrlKey) {
            e.preventDefault();
            // Merge with next scene
            if (clipIndex < clips.length - 1 && clips[clipIndex + 1]?.startTime === clip.endTime && onSceneMerge) {
              onSceneMerge(selectedClipId, clips[clipIndex + 1]!.id);
            }
          } else if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            // Select next scene
            if (clipIndex < clips.length - 1) {
              setSelectedClipId(clips[clipIndex + 1].id);
              onSeek(clips[clipIndex + 1].startTime);
            }
          }
          break;
          
        case 'Enter':
          e.preventDefault();
          // Rename scene
          if (onSceneRename) {
            const newLabel = prompt('Enter new scene name:', clip.label || `Scene ${clip.id}`);
            if (newLabel && newLabel.trim()) {
              onSceneRename(selectedClipId, newLabel.trim());
            }
          }
          break;
          
        case 'Home':
          e.preventDefault();
          // Go to scene start
          onSeek(clip.startTime);
          break;
          
        case 'End':
          e.preventDefault();
          // Go to scene end
          onSeek(clip.endTime);
          break;
          
        case 'Escape':
          e.preventDefault();
          // Deselect scene
          setSelectedClipId(null);
          break;
      }
    };
    
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedClipId, currentTime, onSceneDelete, onSceneSplit, onSceneDuplicate, onSceneMerge, onSceneRename, onSeek]);

  // Updated context menu with keyboard shortcuts displayed
  const renderContextMenu = () => {
    if (!contextMenu) return null;
    
    const clip = getEffectiveSceneClips().find(c => c.id === contextMenu.clipId);
    if (!clip) return null;
    
    const clips = getEffectiveSceneClips();
    const clipIndex = clips.findIndex(c => c.id === contextMenu.clipId);
    const canMergeNext = clipIndex < clips.length - 1 && clips[clipIndex + 1].startTime === clip.endTime;
    const canMergePrev = clipIndex > 0 && clips[clipIndex - 1].endTime === clip.startTime;
    const canSplit = currentTime > clip.startTime && currentTime < clip.endTime;
    
    return (
      <div 
        className="scene-context-menu"
        style={{ 
          left: `${contextMenu.x}px`, 
          top: `${contextMenu.y}px` 
        }}
        onClick={e => e.stopPropagation()}
      >
        <div className="context-menu-item" onClick={() => handleContextMenuAction('rename', contextMenu.clipId)}>
          ✏️ <span className="menu-label">Rename Scene</span>
          <span className="shortcut">Enter</span>
        </div>
        <div className="context-menu-separator"></div>
        <div 
          className={`context-menu-item ${canSplit ? '' : 'disabled'}`}
          onClick={() => canSplit && handleContextMenuAction('split', contextMenu.clipId)}
          title={!canSplit ? 'Move playhead inside scene to split' : ''}
        >
          ✂️ <span className="menu-label">Split at Playhead</span>
          <span className="shortcut">Ctrl+S</span>
        </div>
        <div className="context-menu-item" onClick={() => handleContextMenuAction('duplicate', contextMenu.clipId)}>
          📋 <span className="menu-label">Duplicate Scene</span>
          <span className="shortcut">Ctrl+D</span>
        </div>
        <div className="context-menu-separator"></div>
        <div 
          className={`context-menu-item ${canMergePrev ? '' : 'disabled'}`}
          onClick={() => canMergePrev && handleContextMenuAction('merge-prev', contextMenu.clipId)}
        >
          ⬅️ Merge with Previous
          <span className="shortcut">Ctrl+Shift+←</span>
        </div>
        <div 
          className={`context-menu-item ${canMergeNext ? '' : 'disabled'}`}
          onClick={() => canMergeNext && handleContextMenuAction('merge-next', contextMenu.clipId)}
        >
          ➡️ Merge with Next
          <span className="shortcut">Ctrl+Shift+→</span>
        </div>
        <div className="context-menu-separator"></div>
        <div className="context-menu-item danger" onClick={() => handleContextMenuAction('delete', contextMenu.clipId)}>
          🗑️ <span className="menu-label">Delete Scene</span>
          <span className="shortcut">Del</span>
        </div>
      </div>
    );
  };

  // Updated scene clips rendering with drag support
  const renderSceneClips = () => {
    return getEffectiveSceneClips().map(clip => {
      const isSelected = selectedClipId === clip.id;
      const isHovered = hoveredClipId === clip.id;
      const isCurrent = getCurrentSceneClip()?.id === clip.id;
      const isDragging = draggingClip?.clipId === clip.id;
      const isDragTarget = dragOverClipId === clip.id;
      const isBoundaryDragging = draggingBoundary?.clipId === clip.id;
      
      return (
        <div 
          key={clip.id}
          className={`scene-clip ${isSelected ? 'selected' : ''} ${isHovered ? 'hovered' : ''} ${isCurrent ? 'current' : ''} ${isDragging ? 'clip-dragging' : ''} ${isDragTarget ? 'drag-target' : ''} ${isBoundaryDragging ? 'boundary-dragging' : ''}`}
          style={{ 
            left: `${timeToPosition(clip.startTime)}px`,
            width: `${timeToPosition(clip.endTime) - timeToPosition(clip.startTime)}px`
          }}
          onMouseDown={(e) => {
            // Start drag operation for clip rearrangement
            if (!e.defaultPrevented) {
              handleClipDragStart(e, clip.id, clip.startTime);
            }
          }}
          onClick={(e) => handleSceneClipClick(clip, e)}
          onContextMenu={(e) => handleContextMenu(e, clip.id)}
          onMouseEnter={() => setHoveredClipId(clip.id)}
          onMouseLeave={() => setHoveredClipId(null)}
          title={`${clip.label || `Scene ${clip.id}`} (${formatTime(clip.startTime)} - ${formatTime(clip.endTime)})`}
        >
          {/* Left boundary drag handle */}
          <div 
            className="scene-boundary-handle scene-boundary-start"
            onMouseDown={(e) => handleBoundaryDragStart(e, clip.id, true, clip.startTime)}
            title="Drag to adjust scene start time"
          >
            <div className="boundary-grip"></div>
          </div>
          
          <div className="scene-clip-content">
            <span className="scene-clip-label">
              {clip.label || `Scene ${clip.id}`}
            </span>
            {clip.transcriptText && isHovered && !isDragging && (
              <div className="scene-clip-preview">
                {clip.transcriptText.substring(0, 60)}
                {clip.transcriptText.length > 60 ? '...' : ''}
              </div>
            )}
          </div>
          
          {/* Right boundary drag handle */}
          <div 
            className="scene-boundary-handle scene-boundary-end"
            onMouseDown={(e) => handleBoundaryDragStart(e, clip.id, false, clip.endTime)}
            title="Drag to adjust scene end time"
          >
            <div className="boundary-grip"></div>
          </div>
          
          {/* Duration indicator */}
          <div className="scene-clip-duration">
            {formatTime(clip.endTime - clip.startTime)}
          </div>
        </div>
      );
    });
  };

  return (
    <div className="timeline-container">
      {/* Enhanced controls with track height adjustment */}
      <div className="timeline-controls">
        <div className="zoom-controls">
          <button className="zoom-button" onClick={handleZoomOut} disabled={zoomLevel <= 1}>
            −
          </button>
          <span className="zoom-level">{Math.round(zoomLevel * 100)}%</span>
          <button className="zoom-button" onClick={handleZoomIn} disabled={zoomLevel >= 5}>
            +
          </button>
        </div>
        
        <div className="track-height-controls">
          <span className="control-label">Track Height:</span>
          <button 
            className="height-button" 
            onClick={handleTrackHeightDecrease}
            disabled={trackHeight <= 40}
            title="Decrease track height"
          >
            ↕ −
          </button>
          <span className="height-display">{trackHeight}px</span>
          <button 
            className="height-button" 
            onClick={handleTrackHeightIncrease}
            disabled={trackHeight >= 200}
            title="Increase track height"
          >
            ↕ +
          </button>
        </div>
        
        <div className="audio-controls">
          <button 
            className={`audio-levels-toggle ${audioLevelsEnabled ? 'active' : ''}`}
            onClick={() => setAudioLevelsEnabled(!audioLevelsEnabled)}
            title="Toggle audio level indicators"
          >
            📊 Audio Levels
          </button>
        </div>
      </div>
      
      {/* Scrollable timeline */}
      <div 
        className="timeline-scroll-container" 
        ref={timelineContainerRef}
        onWheel={handleWheel}
      >
        <div 
          className="timeline" 
          ref={timelineRef} 
          style={{ width: `${timelineWidth}px` }}
          onClick={handleTimelineClick}
        >
          {/* Time markings */}
          <div className="time-markings">
            {generateTimeMarkings().map((mark, index) => (
              <div 
                key={index} 
                className="time-marking"
                style={{ left: `${timeToPosition(mark.time)}px` }}
              >
                <div className="time-marking-line"></div>
                <span className="time-marking-label">{mark.label}</span>
              </div>
            ))}
          </div>
          
          {/* Waveform track with adjustable height */}
          <div 
            className={`waveform-track ${isResizing ? 'resizing' : ''}`} 
            style={{ height: `${trackHeight}px` }}
          >
            <Waveform 
              filePath={filePath}
              width={timelineWidth}
              height={trackHeight}
              zoom={zoomLevel}
              showAudioLevels={audioLevelsEnabled}
              levelColors={{
                quiet: 'rgba(76, 175, 80, 0.25)',   
                medium: 'rgba(255, 193, 7, 0.25)',  
                loud: 'rgba(244, 67, 54, 0.25)'     
              }}
            />
            
            {/* Resize handle */}
            <div 
              className="resize-handle"
              onMouseDown={handleResizeStart}
              title="Drag to resize track height"
            >
              <div className="resize-line"></div>
            </div>
          </div>
          
          {/* Scene clips track */}
          <div className="scene-clips-track" style={{ height: '40px' }}>
            {renderSceneClips()}
          </div>
          
          {/* Scene markers (legacy - only show if no clips) */}
          {getEffectiveSceneClips().length === 0 && (
            <div className="scene-markers">
              {sceneMarkers.map(marker => (
                <div 
                  key={marker.id}
                  className="scene-marker"
                  style={{ 
                    left: `${timeToPosition(marker.time)}px`,
                    height: `${trackHeight}px`
                  }}
                  onClick={(e) => handleSceneMarkerClick(marker.id, marker.time, e)}
                  title={marker.label || `Scene at ${formatTime(marker.time)}`}
                >
                  <div className="marker-line" style={{ height: `${trackHeight}px` }}></div>
                  {marker.label && (
                    <span className="marker-label">{marker.label}</span>
                  )}
                </div>
              ))}
            </div>
          )}
          
          {/* Playhead */}
          <div 
            className="playhead"
            style={{ 
              left: `${timeToPosition(currentTime)}px`,
              height: `${trackHeight + 60}px` // Height to cover waveform + clips
            }}
          >
            <div className="playhead-line" style={{ height: `${trackHeight + 60}px` }}></div>
            <div className="playhead-time">{formatTime(currentTime)}</div>
          </div>
        </div>
      </div>
      
      {/* Context menu */}
      {renderContextMenu()}
    </div>
  );
};

export default Timeline; 