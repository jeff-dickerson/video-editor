import { Descendant } from 'slate';

// Define interfaces for transcript data
export interface TranscriptWord {
  word: string;
  start: number;
  end: number;
  confidence?: number;
  text?: string;
}

export interface TranscriptSegment {
  id: number;
  start: number;
  end: number;
  text: string;
  speaker?: string;
  words?: TranscriptWord[];
}

export interface TranscriptResult {
  text: string;
  segments?: TranscriptSegment[];
  languageDetected?: string;
  durationSeconds?: number;
}

/**
 * Formats a timestamp in seconds to MM:SS format
 */
export const formatTimestamp = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

/**
 * Convert transcript result with word timestamps to Slate document structure
 */
export const transcriptToSlateWithTimestamps = (
  transcript: TranscriptResult
): Descendant[] => {
  // If no segments or words, return plain text
  if (!transcript.segments || transcript.segments.length === 0) {
    return [
      {
        type: 'paragraph',
        children: [{ text: transcript.text || '' }]
      }
    ];
  }

  // Process segments with timestamps
  return transcript.segments.map(segment => {
    // If no word-level timestamps, return the segment text as a paragraph
    if (!segment.words || segment.words.length === 0) {
      return {
        type: 'paragraph',
        children: [{ text: segment.text }]
      };
    }

    // Process words with timestamps
    const children = [];
    let currentText = '';
    let lastWordEnd = 0;

    for (const word of segment.words) {
      // Add space between words
      if (currentText) {
        children.push({ text: currentText });
        currentText = '';
      }

      // Add the word with timestamp
      children.push({
        text: word.word,
        timestamp: word.start
      });

      lastWordEnd = word.end;
    }

    // Add any remaining text
    if (currentText) {
      children.push({ text: currentText });
    }

    return {
      type: 'paragraph',
      children
    };
  });
};

/**
 * Find the timestamp associated with a position in the transcript text
 * @param transcriptResult The transcript result object
 * @param position Character position in the transcript text
 * @returns The timestamp in seconds, or null if not found
 */
export function findTimestampForPosition(
  transcriptResult: TranscriptResult,
  position: number
): number | null {
  if (!transcriptResult || !transcriptResult.segments) {
    return null;
  }

  let currentPosition = 0;
  
  // Iterate through segments
  for (const segment of transcriptResult.segments) {
    if (!segment.words) continue;
    
    // Iterate through words in this segment
    for (const word of segment.words) {
      const wordText = word.text || word.word;
      const wordLength = wordText.length;
      
      // Check if the position is within this word's range
      if (
        position >= currentPosition && 
        position < currentPosition + wordLength + 1 // +1 for space
      ) {
        return word.start;
      }
      
      currentPosition += wordLength + 1; // +1 for space
    }
  }
  
  return null;
}

/**
 * Find the word at a specific timestamp in the transcript
 * @param transcriptResult The transcript result object
 * @param timestamp The timestamp in seconds
 * @returns The word and its position, or null if not found
 */
export function findWordAtTimestamp(
  transcriptResult: TranscriptResult,
  timestamp: number
): { word: string; position: number } | null {
  if (!transcriptResult || !transcriptResult.segments) {
    return null;
  }
  
  let currentPosition = 0;
  
  // Find the word that is at or closest after the timestamp
  for (const segment of transcriptResult.segments) {
    if (!segment.words) continue;
    
    for (const word of segment.words) {
      const wordText = word.text || word.word;
      
      // If the timestamp is within this word's range or this is the first word after the timestamp
      if (timestamp >= word.start && timestamp <= word.end) {
        return {
          word: wordText,
          position: currentPosition
        };
      }
      
      currentPosition += wordText.length + 1; // +1 for space
    }
  }
  
  return null;
}

/**
 * Find the closest word that occurs after a given timestamp
 * @param transcriptResult The transcript result object
 * @param timestamp The timestamp in seconds
 * @returns The word, its position, and timestamp, or null if not found
 */
export function findNextWordAfterTimestamp(
  transcriptResult: TranscriptResult,
  timestamp: number
): { word: string; position: number; timestamp: number } | null {
  if (!transcriptResult || !transcriptResult.segments) {
    return null;
  }
  
  let currentPosition = 0;
  let closestWord = null;
  let closestDiff = Infinity;
  
  // Find the word that's closest after the timestamp
  for (const segment of transcriptResult.segments) {
    if (!segment.words) continue;
    
    for (const word of segment.words) {
      const wordText = word.text || word.word;
      
      if (word.start > timestamp) {
        const diff = word.start - timestamp;
        if (diff < closestDiff) {
          closestDiff = diff;
          closestWord = {
            word: wordText,
            position: currentPosition,
            timestamp: word.start
          };
        }
      }
      
      currentPosition += wordText.length + 1; // +1 for space
    }
  }
  
  return closestWord;
} 