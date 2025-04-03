import React, { useState, useEffect } from 'react';
import { Scene } from './SceneManager';
import SceneManager from './SceneManager';
import './SceneRail.css';

interface SceneRailProps {
  scenes?: Scene[];
  videoDuration: number;
  currentTime: number;
  onSceneClick?: (sceneId: string) => void;
  onAddScene?: (time: number) => void;
}

const SceneRail: React.FC<SceneRailProps> = ({
  scenes: propScenes,
  videoDuration,
  currentTime,
  onSceneClick,
  onAddScene
}) => {
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [hoveredScene, setHoveredScene] = useState<string | null>(null);
  const [draggingBoundary, setDraggingBoundary] = useState<{ 
    sceneId: string, 
    isStart: boolean, 
    initialTime: number,
    initialX: number 
  } | null>(null);

  // Initialize scenes from props or SceneManager
  useEffect(() => {
    if (propScenes) {
      setScenes(propScenes);
    } else {
      // If no scenes were provided, get from SceneManager
      SceneManager.setVideoDuration(videoDuration);
      setScenes(SceneManager.getScenes());
    }
  }, [propScenes, videoDuration]);

  // Get current scene at current time
  const currentScene = scenes.find(scene => 
    currentTime >= scene.startTime && currentTime < scene.endTime
  );

  // Calculate position based on time
  const getPositionPercent = (time: number): number => {
    if (videoDuration <= 0) return 0;
    return (time / videoDuration) * 100;
  };

  // Generate scene styles
  const getSceneStyle = (scene: Scene) => {
    const left = getPositionPercent(scene.startTime);
    const width = getPositionPercent(scene.endTime - scene.startTime);
    
    return {
      left: `${left}%`,
      width: `${width}%`,
    };
  };

  // Handle boundary drag start
  const handleBoundaryDragStart = (
    e: React.MouseEvent, 
    sceneId: string, 
    isStart: boolean,
    currentTime: number
  ) => {
    e.preventDefault();
    setDraggingBoundary({
      sceneId,
      isStart,
      initialTime: currentTime,
      initialX: e.clientX
    });
  };

  // Handle boundary drag move
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!draggingBoundary) return;

    const railRect = e.currentTarget.getBoundingClientRect();
    const railWidth = railRect.width;
    const deltaX = e.clientX - draggingBoundary.initialX;
    const deltaTime = (deltaX / railWidth) * videoDuration;
    const newTime = Math.max(0, Math.min(videoDuration, draggingBoundary.initialTime + deltaTime));

    // Create a new scenes array with the updated boundary
    const updatedScenes = scenes.map(scene => {
      if (scene.id !== draggingBoundary.sceneId) return scene;

      if (draggingBoundary.isStart) {
        // Don't allow start to go past the scene's end
        const newStartTime = Math.min(newTime, scene.endTime - 1);
        return { ...scene, startTime: newStartTime };
      } else {
        // Don't allow end to go before the scene's start
        const newEndTime = Math.max(newTime, scene.startTime + 1);
        return { ...scene, endTime: newEndTime };
      }
    });

    // Update state
    setScenes(updatedScenes);
  };

  // Handle boundary drag end
  const handleMouseUp = () => {
    if (!draggingBoundary) return;

    // Update the SceneManager with the new scene boundaries
    const updatedScene = scenes.find(scene => scene.id === draggingBoundary.sceneId);
    if (updatedScene) {
      try {
        SceneManager.updateScene(updatedScene);
      } catch (err) {
        console.error('Error updating scene boundary:', err);
        // Reset to the original scenes from SceneManager
        setScenes(SceneManager.getScenes());
      }
    }

    setDraggingBoundary(null);
  };

  // Handle add scene at current time
  const handleAddScene = () => {
    if (onAddScene) {
      onAddScene(currentTime);
    } else {
      try {
        const newScene = SceneManager.createSceneAt(currentTime);
        setScenes(SceneManager.getScenes());
      } catch (err) {
        console.error('Error creating scene:', err);
      }
    }
  };

  // Render a timeline marker at current time
  const renderCurrentTimeMarker = () => {
    const position = getPositionPercent(currentTime);
    return (
      <div 
        className="current-time-marker"
        style={{ left: `${position}%` }}
      />
    );
  };

  return (
    <div 
      className="scene-rail"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <div className="scene-rail-header">
        <h3>Scenes</h3>
        <button 
          className="add-scene-button"
          onClick={handleAddScene}
          title="Add scene at current position"
        >
          Add Scene
        </button>
      </div>
      
      <div className="scenes-container">
        {scenes.map(scene => (
          <div 
            key={scene.id}
            className={`scene-block ${scene.id === currentScene?.id ? 'current' : ''} ${hoveredScene === scene.id ? 'hovered' : ''}`}
            style={getSceneStyle(scene)}
            onClick={() => onSceneClick?.(scene.id)}
            onMouseEnter={() => setHoveredScene(scene.id)}
            onMouseLeave={() => setHoveredScene(null)}
          >
            <div 
              className="scene-boundary scene-start"
              onMouseDown={e => handleBoundaryDragStart(e, scene.id, true, scene.startTime)}
              title={`Start: ${formatTime(scene.startTime)}`}
            />
            
            <div className="scene-title">
              {scene.title || `Scene ${scenes.indexOf(scene) + 1}`}
            </div>
            
            <div 
              className="scene-boundary scene-end"
              onMouseDown={e => handleBoundaryDragStart(e, scene.id, false, scene.endTime)}
              title={`End: ${formatTime(scene.endTime)}`}
            />
          </div>
        ))}
        
        {renderCurrentTimeMarker()}
      </div>
    </div>
  );
};

// Helper to format time as MM:SS
const formatTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export default SceneRail; 