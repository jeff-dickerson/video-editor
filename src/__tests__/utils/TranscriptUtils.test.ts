import {
  formatTimestamp,
  transcriptToSlateWithTimestamps,
  findTimestampForPosition,
  findWordAtTimestamp,
  findNextWordAfterTimestamp,
  TranscriptResult,
  TranscriptSegment,
  TranscriptWord
} from '../../renderer/components/transcript/TranscriptUtils';

describe('TranscriptUtils', () => {
  describe('formatTimestamp', () => {
    it('formats seconds to MM:SS format', () => {
      expect(formatTimestamp(0)).toBe('0:00');
      expect(formatTimestamp(60)).toBe('1:00');
      expect(formatTimestamp(65)).toBe('1:05');
      expect(formatTimestamp(3661)).toBe('61:01'); // 1 hour, 1 minute, 1 second
    });
  });

  describe('transcriptToSlateWithTimestamps', () => {
    it('returns plain text for transcript without segments', () => {
      const transcript: TranscriptResult = {
        text: 'This is a simple transcript'
      };
      
      const result = transcriptToSlateWithTimestamps(transcript);
      
      expect(result).toEqual([
        {
          type: 'paragraph',
          children: [{ text: 'This is a simple transcript' }]
        }
      ]);
    });

    it('converts transcript with word timestamps to Slate structure', () => {
      const transcript: TranscriptResult = {
        text: 'Hello world',
        segments: [
          {
            id: 1,
            start: 0,
            end: 2,
            text: 'Hello world',
            words: [
              { word: 'Hello', start: 0, end: 1 },
              { word: 'world', start: 1, end: 2 }
            ]
          }
        ]
      };
      
      const result = transcriptToSlateWithTimestamps(transcript);
      
      expect(result).toEqual([
        {
          type: 'paragraph',
          children: [
            { text: 'Hello', timestamp: 0 },
            { text: 'world', timestamp: 1 }
          ]
        }
      ]);
    });
  });

  describe('findTimestampForPosition', () => {
    it('returns null for invalid transcript', () => {
      expect(findTimestampForPosition(null as any, 0)).toBeNull();
      expect(findTimestampForPosition({} as TranscriptResult, 0)).toBeNull();
      expect(findTimestampForPosition({ text: 'test' }, 0)).toBeNull();
    });

    it('finds timestamp for a position in text', () => {
      const transcript: TranscriptResult = {
        text: 'Hello world',
        segments: [
          {
            id: 1,
            start: 0,
            end: 2,
            text: 'Hello world',
            words: [
              { word: 'Hello', start: 0.5, end: 1.0 },
              { word: 'world', start: 1.2, end: 1.8 }
            ]
          }
        ]
      };
      
      // Within first word "Hello"
      expect(findTimestampForPosition(transcript, 2)).toBe(0.5);
      
      // Within second word "world"
      expect(findTimestampForPosition(transcript, 7)).toBe(1.2);
    });
  });

  describe('findWordAtTimestamp', () => {
    it('returns null for invalid transcript', () => {
      expect(findWordAtTimestamp(null as any, 0)).toBeNull();
      expect(findWordAtTimestamp({} as TranscriptResult, 0)).toBeNull();
      expect(findWordAtTimestamp({ text: 'test' }, 0)).toBeNull();
    });

    it('finds word at a given timestamp', () => {
      const transcript: TranscriptResult = {
        text: 'Hello world',
        segments: [
          {
            id: 1,
            start: 0,
            end: 2,
            text: 'Hello world',
            words: [
              { word: 'Hello', start: 0.5, end: 1.0 },
              { word: 'world', start: 1.2, end: 1.8 }
            ]
          }
        ]
      };
      
      // Timestamp in first word
      expect(findWordAtTimestamp(transcript, 0.7)).toEqual({
        word: 'Hello',
        position: 0
      });
      
      // Timestamp in second word
      expect(findWordAtTimestamp(transcript, 1.5)).toEqual({
        word: 'world',
        position: 6
      });
    });
  });

  describe('findNextWordAfterTimestamp', () => {
    it('returns null for invalid transcript', () => {
      expect(findNextWordAfterTimestamp(null as any, 0)).toBeNull();
      expect(findNextWordAfterTimestamp({} as TranscriptResult, 0)).toBeNull();
      expect(findNextWordAfterTimestamp({ text: 'test' }, 0)).toBeNull();
    });

    it('finds the next word after a timestamp', () => {
      const transcript: TranscriptResult = {
        text: 'Hello world after',
        segments: [
          {
            id: 1,
            start: 0,
            end: 3,
            text: 'Hello world after',
            words: [
              { word: 'Hello', start: 0.5, end: 1.0 },
              { word: 'world', start: 1.2, end: 1.8 },
              { word: 'after', start: 2.0, end: 2.5 }
            ]
          }
        ]
      };
      
      // Between words 1 and 2
      expect(findNextWordAfterTimestamp(transcript, 1.1)).toEqual({
        word: 'world',
        position: 6,
        timestamp: 1.2
      });
      
      // Before first word
      expect(findNextWordAfterTimestamp(transcript, 0.3)).toEqual({
        word: 'Hello',
        position: 0,
        timestamp: 0.5
      });
    });
  });
}); 