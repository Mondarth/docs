import { describe, expect, it } from 'vitest';

import { embedOf } from '../src/embeds.ts';

describe('embedOf', () => {
  it.each([
    ['https://www.youtube.com/watch?v=HwfXqIcS4vY', 'https://www.youtube-nocookie.com/embed/HwfXqIcS4vY'],
    ['https://youtube.com/embed/HwfXqIcS4vY', 'https://www.youtube-nocookie.com/embed/HwfXqIcS4vY'],
    ['https://youtu.be/HwfXqIcS4vY', 'https://www.youtube-nocookie.com/embed/HwfXqIcS4vY'],
    ['https://m.youtube.com/shorts/HwfXqIcS4vY', 'https://www.youtube-nocookie.com/embed/HwfXqIcS4vY'],
    ['https://www.youtube-nocookie.com/embed/HwfXqIcS4vY', 'https://www.youtube-nocookie.com/embed/HwfXqIcS4vY'],
    ['https://youtu.be/HwfXqIcS4vY?t=42s', 'https://www.youtube-nocookie.com/embed/HwfXqIcS4vY?start=42'],
  ])('plays a YouTube video from youtube-nocookie.com: %s', (address, src) => {
    expect(embedOf(address)).toEqual({ src, host: 'YouTube' });
  });

  it.each([['https://vimeo.com/76979871'], ['https://player.vimeo.com/video/76979871']])(
    'plays a Vimeo video without tracking: %s',
    address => {
      expect(embedOf(address)).toEqual({ src: 'https://player.vimeo.com/video/76979871?dnt=1', host: 'Vimeo' });
    },
  );

  it.each([
    ['https://example.com/embed/HwfXqIcS4vY'],
    ['http://www.youtube.com/watch?v=HwfXqIcS4vY'],
    ['https://www.youtube.com/watch'],
    ['https://www.youtube.com/@channel'],
    ['https://vimeo.com/channels/staffpicks'],
    ['https://evil.example/?u=https://youtu.be/HwfXqIcS4vY'],
    ['not an address'],
    [undefined],
  ])('frames nothing else: %s', address => {
    expect(embedOf(address)).toBeUndefined();
  });
});
