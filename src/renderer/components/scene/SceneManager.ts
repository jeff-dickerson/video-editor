import { v4 as uuidv4 } from 'uuid';

/**
 * Scene data structure for organizing transcript content
 */
export interface Scene {
  id: string;
  startTime: number;
  endTime: number;
  title?: string;
  description?: string;
  transcriptText: string;
  tags?: string[];
}

/**
 * Class to manage scenes in a transcript
 */
export class SceneManager {
  private scenes: Scene[] = [];
  private videoDuration: number = 0;

  constructor(videoDuration: number = 0) {
    this.videoDuration = videoDuration;
    
    // Initialize with a single scene covering the entire video
    if (videoDuration > 0) {
      this.initializeDefaultScene();
    }
  }

  /**
   * Initialize the manager with a default scene covering the entire video
   */
  public initializeDefaultScene(): void {
    this.scenes = [{
      id: uuidv4(),
      startTime: 0,
      endTime: this.videoDuration,
      title: 'Scene 1',
      transcriptText: '',
      tags: []
    }];
  }

  /**
   * Set the video duration and reset scenes
   */
  public setVideoDuration(duration: number): void {
    this.videoDuration = duration;
    this.initializeDefaultScene();
  }

  /**
   * Get all scenes
   */
  public getScenes(): Scene[] {
    return [...this.scenes].sort((a, b) => a.startTime - b.startTime);
  }

  /**
   * Get a scene by ID
   */
  public getSceneById(id: string): Scene | undefined {
    return this.scenes.find(scene => scene.id === id);
  }

  /**
   * Find the scene at a specific timestamp
   */
  public getSceneAtTime(timestamp: number): Scene | undefined {
    return this.scenes.find(scene => 
      timestamp >= scene.startTime && timestamp < scene.endTime
    );
  }

  /**
   * Add a new scene
   */
  public addScene(scene: Omit<Scene, 'id'>): Scene {
    const newScene: Scene = {
      id: uuidv4(),
      ...scene
    };
    
    // Ensure scenes don't overlap
    this.validateSceneBoundaries(newScene);
    
    this.scenes.push(newScene);
    return newScene;
  }

  /**
   * Create a scene at a specific timestamp, splitting existing scenes if needed
   */
  public createSceneAt(timestamp: number, transcriptText: string = ''): Scene {
    if (timestamp <= 0 || timestamp >= this.videoDuration) {
      throw new Error('Scene boundary must be within video duration');
    }
    
    // Find the scene containing this timestamp
    const existingScene = this.getSceneAtTime(timestamp);
    if (!existingScene) {
      throw new Error('No scene found at the specified timestamp');
    }
    
    // Split the existing scene
    const newScene: Scene = {
      id: uuidv4(),
      startTime: timestamp,
      endTime: existingScene.endTime,
      title: `Scene ${this.scenes.length + 1}`,
      transcriptText: transcriptText,
      tags: []
    };
    
    // Update the end time of the existing scene
    const updatedExistingScene: Scene = {
      ...existingScene,
      endTime: timestamp,
    };
    
    // Update scenes array
    this.scenes = this.scenes.map(scene => 
      scene.id === existingScene.id ? updatedExistingScene : scene
    );
    this.scenes.push(newScene);
    
    return newScene;
  }

  /**
   * Update an existing scene
   */
  public updateScene(updatedScene: Scene): Scene {
    const existingScene = this.getSceneById(updatedScene.id);
    if (!existingScene) {
      throw new Error(`Scene with ID ${updatedScene.id} not found`);
    }
    
    // Validate time boundaries
    if (updatedScene.startTime !== existingScene.startTime || 
        updatedScene.endTime !== existingScene.endTime) {
      this.validateSceneBoundaries(updatedScene);
    }
    
    // Update the scene
    this.scenes = this.scenes.map(scene => 
      scene.id === updatedScene.id ? updatedScene : scene
    );
    
    return updatedScene;
  }

  /**
   * Delete a scene by ID
   */
  public deleteScene(id: string): void {
    const sceneToDelete = this.getSceneById(id);
    if (!sceneToDelete) {
      throw new Error(`Scene with ID ${id} not found`);
    }
    
    // If we're deleting a scene, we need to adjust adjacent scenes
    const scenes = this.getScenes(); // This sorts by start time
    const sceneIndex = scenes.findIndex(scene => scene.id === id);
    
    if (scenes.length <= 1) {
      throw new Error("Cannot delete the only scene");
    }
    
    // If this is the first scene, extend the next scene's start time
    if (sceneIndex === 0 && scenes.length > 1) {
      const nextScene = scenes[1];
      this.scenes = this.scenes.map(scene => 
        scene.id === nextScene.id 
          ? { ...scene, startTime: sceneToDelete.startTime } 
          : scene
      );
    } 
    // If this is the last scene, extend the previous scene's end time
    else if (sceneIndex === scenes.length - 1) {
      const prevScene = scenes[sceneIndex - 1];
      this.scenes = this.scenes.map(scene => 
        scene.id === prevScene.id 
          ? { ...scene, endTime: sceneToDelete.endTime } 
          : scene
      );
    } 
    // If this is a middle scene, extend the previous scene's end time
    else {
      const prevScene = scenes[sceneIndex - 1];
      this.scenes = this.scenes.map(scene => 
        scene.id === prevScene.id 
          ? { ...scene, endTime: sceneToDelete.endTime } 
          : scene
      );
    }
    
    // Remove the scene
    this.scenes = this.scenes.filter(scene => scene.id !== id);
  }

  /**
   * Validate scene boundaries to ensure no overlap
   */
  private validateSceneBoundaries(scene: Scene): void {
    // Ensure start time is before end time
    if (scene.startTime >= scene.endTime) {
      throw new Error('Scene start time must be before end time');
    }
    
    // Ensure times are within video duration
    if (scene.startTime < 0 || scene.endTime > this.videoDuration) {
      throw new Error('Scene boundaries must be within video duration');
    }
    
    // Check for overlaps with other scenes
    const overlappingScene = this.scenes.find(s => 
      s.id !== scene.id && (
        (scene.startTime >= s.startTime && scene.startTime < s.endTime) ||
        (scene.endTime > s.startTime && scene.endTime <= s.endTime) ||
        (scene.startTime <= s.startTime && scene.endTime >= s.endTime)
      )
    );
    
    if (overlappingScene) {
      throw new Error('Scene boundaries cannot overlap with existing scenes');
    }
  }

  /**
   * Merge two adjacent scenes
   */
  public mergeScenes(sceneId1: string, sceneId2: string): Scene {
    const scene1 = this.getSceneById(sceneId1);
    const scene2 = this.getSceneById(sceneId2);
    
    if (!scene1 || !scene2) {
      throw new Error('One or both scenes not found');
    }
    
    // Check if scenes are adjacent
    const scenes = this.getScenes();
    const index1 = scenes.findIndex(s => s.id === sceneId1);
    const index2 = scenes.findIndex(s => s.id === sceneId2);
    
    if (Math.abs(index1 - index2) !== 1) {
      throw new Error('Can only merge adjacent scenes');
    }
    
    // Determine the order
    const [firstScene, secondScene] = index1 < index2 
      ? [scene1, scene2] 
      : [scene2, scene1];
    
    // Create merged scene
    const mergedScene: Scene = {
      id: uuidv4(),
      startTime: firstScene.startTime,
      endTime: secondScene.endTime,
      title: firstScene.title || secondScene.title || `Merged Scene`,
      description: [firstScene.description, secondScene.description]
        .filter(Boolean)
        .join(' '),
      transcriptText: [firstScene.transcriptText, secondScene.transcriptText].join('\n'),
      tags: Array.from(new Set([...(firstScene.tags || []), ...(secondScene.tags || [])]))
    };
    
    // Remove the original scenes
    this.scenes = this.scenes.filter(s => 
      s.id !== sceneId1 && s.id !== sceneId2
    );
    
    // Add the merged scene
    this.scenes.push(mergedScene);
    
    return mergedScene;
  }
}

// Create and export a singleton instance
export default new SceneManager(); 