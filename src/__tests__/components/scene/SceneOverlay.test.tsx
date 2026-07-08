import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import SceneOverlay from '../../../renderer/components/scene/SceneOverlay';
import SceneStrip from '../../../renderer/components/scene/SceneStrip';
import { Layer, Scene, SceneSpan } from '../../../shared/types/scenes';

const textLayer = (id: string, text: string, z = 1): Layer => ({
  id,
  kind: 'text',
  role: 'title',
  rect: { x: 0.1, y: 0.1, w: 0.8, h: 0.2 },
  z,
  props: { text, fontSize: 0.05, color: '#fff', align: 'center' },
});

const shapeLayer: Layer = {
  id: 'shape1',
  kind: 'shape',
  role: 'background',
  rect: { x: 0, y: 0, w: 1, h: 1 },
  z: 0,
  props: { shape: 'rectangle', color: '#101014', opacity: 0.8 },
};

const makeSpan = (scene: Scene): SceneSpan => ({
  scene,
  wordStart: 0,
  wordEnd: 5,
  sourceStart: 0,
  sourceEnd: 5,
  virtualStart: 0,
  virtualEnd: 5,
});

describe('SceneOverlay', () => {
  it('renders nothing without a span or layers', () => {
    const { container, rerender } = render(
      <SceneOverlay span={null} containerHeight={400} />
    );
    expect(container.firstChild).toBeNull();
    rerender(
      <SceneOverlay
        span={makeSpan({ id: 's1', startWordIndex: 0, layers: [] })}
        containerHeight={400}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders text and shape layers positioned by fractional rects', () => {
    const span = makeSpan({
      id: 's1',
      startWordIndex: 0,
      layers: [shapeLayer, textLayer('t1', 'Hello Title')],
    });
    render(<SceneOverlay span={span} containerHeight={400} />);
    const title = screen.getByText('Hello Title');
    expect(title).toBeInTheDocument();
    expect(title.style.left).toBe('10%');
    expect(title.style.width).toBe('80%');
    // fontSize 0.05 × 400px container
    expect(title.style.fontSize).toBe('20px');
    expect(screen.getByTestId('scene-overlay').querySelector('.shape')).not.toBeNull();
  });
});

describe('SceneStrip', () => {
  const words = 'one two three four five six'.split(' ').map((word) => ({ word }));
  const spans = [
    makeSpan({ id: 's1', startWordIndex: 0, layers: [] }),
    {
      ...makeSpan({
        id: 's2',
        startWordIndex: 3,
        layout: 'headline',
        layers: [textLayer('t1', 'Headline text')],
      }),
      wordStart: 3,
      wordEnd: 6,
      sourceStart: 5,
      virtualStart: 5,
    },
  ];

  it('renders one tile per scene and seeks on click', () => {
    const onSeek = jest.fn();
    render(
      <SceneStrip
        spans={spans}
        activeSceneId="s1"
        words={words}
        onSeek={onSeek}
        onApplyLayout={jest.fn()}
        onMerge={jest.fn()}
        onUpdateTextLayer={jest.fn()}
      />
    );
    expect(screen.getByText('one two three four five')).toBeInTheDocument();
    fireEvent.click(screen.getByText('four five six'));
    expect(onSeek).toHaveBeenCalledWith(5);
  });

  it('merge button only on non-first scenes, reports scene id', () => {
    const onMerge = jest.fn();
    render(
      <SceneStrip
        spans={spans}
        activeSceneId={null}
        words={words}
        onSeek={jest.fn()}
        onApplyLayout={jest.fn()}
        onMerge={onMerge}
        onUpdateTextLayer={jest.fn()}
      />
    );
    const mergeButtons = screen.getAllByTitle('Merge into previous scene');
    expect(mergeButtons).toHaveLength(1);
    fireEvent.click(mergeButtons[0]);
    expect(onMerge).toHaveBeenCalledWith('s2');
  });

  it('editing a text chip commits on Enter', () => {
    const onUpdate = jest.fn();
    render(
      <SceneStrip
        spans={spans}
        activeSceneId={null}
        words={words}
        onSeek={jest.fn()}
        onApplyLayout={jest.fn()}
        onMerge={jest.fn()}
        onUpdateTextLayer={onUpdate}
      />
    );
    fireEvent.click(screen.getByText('Headline text'));
    const input = screen.getByDisplayValue('Headline text');
    fireEvent.change(input, { target: { value: 'New headline' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onUpdate).toHaveBeenCalledWith('s2', 't1', 'New headline');
  });
});
