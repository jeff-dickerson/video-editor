import { toMediaUrl } from '../../renderer/services/mediaUrl';

describe('toMediaUrl', () => {
  it('converts a Windows path', () => {
    expect(toMediaUrl('C:\\Users\\me\\clip.mp4')).toBe('media:///C:/Users/me/clip.mp4');
  });

  it('converts a POSIX path', () => {
    expect(toMediaUrl('/home/me/clip.mp4')).toBe('media:///home/me/clip.mp4');
  });

  it('encodes spaces and special characters', () => {
    expect(toMediaUrl('C:\\My Videos\\clip 1.mp4')).toBe('media:///C:/My%20Videos/clip%201.mp4');
  });

  it('rewrites file:// urls onto the media scheme', () => {
    expect(toMediaUrl('file:///C:/x/y.mp4')).toBe('media:///C:/x/y.mp4');
  });

  it('passes through non-file schemes untouched', () => {
    expect(toMediaUrl('https://example.com/v.mp4')).toBe('https://example.com/v.mp4');
    expect(toMediaUrl('blob:abc')).toBe('blob:abc');
    expect(toMediaUrl('data:video/mp4;base64,AAA')).toBe('data:video/mp4;base64,AAA');
    expect(toMediaUrl('media:///C:/x.mp4')).toBe('media:///C:/x.mp4');
  });
});
