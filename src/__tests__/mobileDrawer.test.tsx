import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MobileDrawer from '../components/MobileDrawer';

// Mock child components to avoid deep rendering
vi.mock('../components/AudioControls', () => ({ default: () => <div data-testid="audio-controls">AudioControls</div> }));
vi.mock('../components/SettingsPanel', () => ({ default: () => <div data-testid="settings-panel">SettingsPanel</div> }));

// Mock stores
vi.mock('../stores/guitarStore', () => ({
  useGuitarStore: () => ({ instrument: 'guitar', stringCount: 6, setStringCount: vi.fn(), setInstrument: vi.fn() }),
}));

describe('MobileDrawer', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    onSelectTool: vi.fn(),
    onOpenPlanner: vi.fn(),
    onOpenPracticeTools: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders when isOpen is true', () => {
    render(<MobileDrawer {...defaultProps} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Menu')).toBeInTheDocument();
  });

  it('does not render when isOpen is false', () => {
    render(<MobileDrawer {...defaultProps} isOpen={false} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', () => {
    const onClose = vi.fn();
    render(<MobileDrawer {...defaultProps} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('Close menu'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when backdrop is clicked', () => {
    const onClose = vi.fn();
    render(<MobileDrawer {...defaultProps} onClose={onClose} />);
    // The backdrop has aria-hidden="true"
    const backdrop = document.querySelector('[aria-hidden="true"]');
    expect(backdrop).toBeTruthy();
    fireEvent.click(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onSelectTool with "tuner" when Tuner button is clicked', () => {
    const onSelectTool = vi.fn();
    render(<MobileDrawer {...defaultProps} onSelectTool={onSelectTool} />);
    fireEvent.click(screen.getByText('Tuner'));
    expect(onSelectTool).toHaveBeenCalledWith('tuner');
  });

  it('calls onSelectTool with "metronome" when Metronome button is clicked', () => {
    const onSelectTool = vi.fn();
    render(<MobileDrawer {...defaultProps} onSelectTool={onSelectTool} />);
    fireEvent.click(screen.getByText('Metronome'));
    expect(onSelectTool).toHaveBeenCalledWith('metronome');
  });

  it('has correct ARIA attributes', () => {
    render(<MobileDrawer {...defaultProps} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-label', 'Menu');
  });
});
