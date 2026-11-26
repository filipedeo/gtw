import { describe, it, expect, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import Fretboard from '../components/Fretboard';
import { useGuitarStore } from '../stores/guitarStore';
import { STANDARD_TUNINGS } from '../types/guitar';

// A masked answer must stay hidden in both the neck drawing and its accessible name.
describe('Fretboard aria-label masking (Note ID answer leak)', () => {
  // String index 2, fret 2 on standard 6-string tuning is D3 + 2 = E,
  // rendered as "string 4" (stringCount - string). Mirrors the reported leak.
  const target = { string: 2, fret: 2 };

  beforeEach(() => {
    useGuitarStore.setState({
      instrument: 'guitar',
      stringCount: 6,
      tuning: STANDARD_TUNINGS['standard-6'],
      highlightedPositions: [],
      secondaryHighlightedPositions: [],
      maskedPositions: [],
      rootNote: null,
      showAllNotes: false,
    });
  });

  it('masks the note name in the aria-label for a masked, unrevealed position', () => {
    useGuitarStore.setState({
      highlightedPositions: [target],
      maskedPositions: [target],
    });

    render(<Fretboard interactive={false} hideNoteNames />);
    const label = screen.getByRole('img').getAttribute('aria-label') ?? '';

    expect(label).toContain('? on string 4, fret 2');
    // The actual answer must not leak.
    expect(label).not.toContain('E on string 4, fret 2');
  });

  it('hides the tuning label when the target is an open string until the answer is revealed', () => {
    const openG = { string: 3, fret: 0 };
    useGuitarStore.setState({ highlightedPositions: [openG], maskedPositions: [openG] });
    render(<Fretboard interactive={false} />);
    const drawnLabels = () => [...screen.getByRole('img').querySelectorAll('text')].map(label => label.textContent);
    expect(drawnLabels()).toContain('?');
    expect(drawnLabels()).not.toContain('G');

    act(() => useGuitarStore.setState({ maskedPositions: [] }));
    expect(drawnLabels()).toContain('G');
    expect(drawnLabels()).not.toContain('?');
  });

  it('keeps recall labels hidden even without a global mask', () => {
    useGuitarStore.setState({ highlightedPositions: [target] });
    render(<Fretboard interactive={false} hideNoteNames />);
    const neck = screen.getByRole('img');
    expect(neck).toHaveAccessibleName(/\? on string 4, fret 2/);
    expect(neck).not.toHaveAccessibleName(/E on string 4, fret 2/);
  });

  it('keeps the adjacent pattern and full-neck dots without showing their pitches', () => {
    useGuitarStore.setState({
      highlightedPositions: [target],
      secondaryHighlightedPositions: [{ string: 3, fret: 2 }],
      showAllNotes: true,
      rootNote: 'C',
    });
    render(<Fretboard interactive={false} hideNoteNames />);
    const neck = screen.getByRole('img');
    expect(neck.querySelectorAll('.neck-note--secondary')).toHaveLength(1);
    expect(neck.querySelector('.neck-note--ghost')).toBeInTheDocument();
    expect([...neck.querySelectorAll('.neck-note-label')].map(label => label.textContent)).toEqual(['?']);
    expect(neck.querySelector('.neck-root-ring')).not.toBeInTheDocument();
    expect(neck).not.toHaveAccessibleName(/A on string 3, fret 2/);
  });

  it('reveals the note name once the position is locally revealed', () => {
    useGuitarStore.setState({
      highlightedPositions: [target],
      maskedPositions: [target],
    });

    render(
      <Fretboard interactive={false} hideNoteNames revealedPositions={[target]} />
    );
    const label = screen.getByRole('img').getAttribute('aria-label') ?? '';

    expect(label).toContain('E on string 4, fret 2');
    expect(label).not.toContain('? on string 4, fret 2');
  });

  it('does not mask non-masked highlighted positions (other exercises)', () => {
    // No maskedPositions set: a normal scale/arpeggio highlight must still be
    // announced by name.
    useGuitarStore.setState({
      highlightedPositions: [target],
      maskedPositions: [],
    });

    render(<Fretboard interactive={false} />);
    const label = screen.getByRole('img').getAttribute('aria-label') ?? '';

    expect(label).toContain('E on string 4, fret 2');
    expect(label).not.toContain('? on string 4, fret 2');
  });
});
