import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Utility class for extracting audio from video files
 */
export class AudioExtractor {
  private ffmpegPath: string;
  private tempDir: string;

  constructor(ffmpegPath?: string) {
    // Default ffmpeg path or use provided path
    this.ffmpegPath = ffmpegPath || 'ffmpeg';
    this.tempDir = path.join(os.tmpdir(), 'video-editor-audio');
    
    // Ensure temp directory exists
    if (!fs.existsSync(this.tempDir)) {
      fs.mkdirSync(this.tempDir, { recursive: true });
    }
  }

  /**
   * Extracts audio from a video file
   * 
   * @param videoPath Path to the video file
   * @param format Output format (mp3, wav)
   * @param progressCallback Optional callback for progress updates
   * @returns Path to the extracted audio file
   */
  async extractAudio(
    videoPath: string, 
    format: 'mp3' | 'wav' = 'mp3',
    progressCallback?: (progress: number) => void
  ): Promise<string> {
    // Validate video file exists
    if (!fs.existsSync(videoPath)) {
      throw new Error(`Video file not found: ${videoPath}`);
    }

    // Create a unique output filename
    const hash = crypto.createHash('md5').update(videoPath).digest('hex');
    const outputFilename = `audio-${hash}.${format}`;
    const outputPath = path.join(this.tempDir, outputFilename);

    try {
      // Execute ffmpeg to extract audio
      const args = [
        '-i', videoPath,
        '-vn',                 // No video
        '-acodec', format === 'mp3' ? 'libmp3lame' : 'pcm_s16le', // Audio codec
        '-ar', '44100',        // Sampling rate
        '-ac', '2',            // Stereo
        '-b:a', '128k',        // Bitrate
        '-y',                  // Overwrite output file if exists
        outputPath
      ];

      // If progress callback is provided, handle progress reporting
      if (progressCallback) {
        // This is a simplified approach. Real progress tracking with ffmpeg
        // requires parsing the stderr output for duration and time info.
        await new Promise<void>((resolve, reject) => {
          const ffmpeg = execFile(this.ffmpegPath, args);
          
          ffmpeg.stderr?.on('data', (data) => {
            // Very basic progress estimation - this would need improvement
            // in a production environment to properly parse ffmpeg output
            const match = data.toString().match(/time=(\d+):(\d+):(\d+.\d+)/);
            if (match) {
              const hours = parseInt(match[1]);
              const minutes = parseInt(match[2]);
              const seconds = parseFloat(match[3]);
              const timeInSeconds = hours * 3600 + minutes * 60 + seconds;
              
              // Assuming we have the duration, calculate progress
              // This is a placeholder - you'd need to get actual duration
              const estimatedDuration = 100; // placeholder for actual duration
              const progress = Math.min(timeInSeconds / estimatedDuration, 1);
              progressCallback(progress);
            }
          });

          ffmpeg.on('close', (code) => {
            if (code === 0) {
              resolve();
            } else {
              reject(new Error(`FFmpeg exited with code ${code}`));
            }
          });
        });
      } else {
        // Simple execution without progress tracking
        await execFileAsync(this.ffmpegPath, args);
      }

      // Verify the output file exists and has content
      if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size === 0) {
        throw new Error('Audio extraction failed, output file is empty or missing');
      }

      return outputPath;
    } catch (error) {
      throw new Error(`Failed to extract audio: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Cleans up temporary files
   * 
   * @param filePath Specific file to delete, or all if not specified
   */
  async cleanup(filePath?: string): Promise<void> {
    if (filePath) {
      if (fs.existsSync(filePath) && filePath.startsWith(this.tempDir)) {
        await fs.promises.unlink(filePath);
      }
    } else {
      // Delete all files in temp directory
      const files = await fs.promises.readdir(this.tempDir);
      await Promise.all(files.map(file => 
        fs.promises.unlink(path.join(this.tempDir, file))
      ));
    }
  }

  /**
   * Determines if ffmpeg is available on the system
   * @returns Promise resolving to true if ffmpeg is available
   */
  async checkFfmpegAvailability(): Promise<boolean> {
    try {
      await execFileAsync(this.ffmpegPath, ['-version']);
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Gets information about a video file
   * @param videoPath Path to the video file
   * @returns Object containing video information
   */
  async getVideoInfo(videoPath: string): Promise<{ duration: number, format: string, audioTracks: number }> {
    try {
      const { stdout } = await execFileAsync(this.ffmpegPath, [
        '-i', videoPath,
        '-hide_banner',
        '-v', 'error',
        '-select_streams', 'a:0',
        '-show_entries', 'format=duration,format_name:stream=codec_type',
        '-of', 'json',
      ]);

      const info = JSON.parse(stdout);
      return {
        duration: parseFloat(info.format.duration || '0'),
        format: info.format.format_name,
        audioTracks: info.streams.filter((s: any) => s.codec_type === 'audio').length
      };
    } catch (error) {
      throw new Error(`Failed to get video info: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Converts audio file from one format to another
   * @param inputPath Path to input audio file
   * @param outputFormat Desired output format
   * @returns Path to converted audio file
   */
  async convertAudioFormat(inputPath: string, outputFormat: 'mp3' | 'wav'): Promise<string> {
    const outputPath = path.join(
      this.tempDir, 
      `${path.basename(inputPath, path.extname(inputPath))}.${outputFormat}`
    );
    
    const args = [
      '-i', inputPath,
      '-acodec', outputFormat === 'mp3' ? 'libmp3lame' : 'pcm_s16le',
      '-ar', '44100',
      '-ac', '2',
      '-y',
      outputPath
    ];
    
    await execFileAsync(this.ffmpegPath, args);
    return outputPath;
  }
} 