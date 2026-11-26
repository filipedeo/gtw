import { useState, useEffect, useCallback, useRef } from 'react'
import './appShell.css'
import Fretboard from './components/Fretboard'
import ExerciseContainer from './components/ExerciseContainer'
import ErrorBoundary from './components/ErrorBoundary'
import AudioControls from './components/AudioControls'
import ProgressDashboard from './components/ProgressDashboard'
import SessionPlanner from './components/SessionPlanner'
import GoalPicker from './components/GoalPicker'
import LearningPathCard from './components/LearningPathCard'
import SettingsPanel from './components/SettingsPanel'
import ThemeToggle from './components/ThemeToggle'
import PracticeTimer from './components/PracticeTimer'
import ToolsToolbar from './components/ToolsToolbar'
import type { ActiveToolTab } from './components/ToolsToolbar'
import MetronomeIndicator from './components/MetronomeIndicator'
import MobileDrawer from './components/MobileDrawer'
import { useBreakpoint } from './hooks/useBreakpoint'
import { useGuitarStore } from './stores/guitarStore'
import { useExerciseStore } from './stores/exerciseStore'
import { useThemeStore } from './stores/themeStore'
import { Button, Card, SegmentedControl } from './components/ui'
import type { Exercise } from './types/exercise'
import { IMPROV_PRESETS } from './data/improvPresets'
import { MusicIcon, VolumeIcon, SettingsIcon, MenuIcon, XIcon } from './components/icons'

type SidePanel = 'settings' | 'audio' | null

// Exercise types that render their own embedded <Fretboard/>. For these we
// suppress the top-level board on desktop so there is a single board instead of
// a redundant duplicate mirroring the same store state (which, for note
// identification, would also echo the exercise's own board). Types NOT listed
// here (audio-only ear-training / chord-progression, or any future/unknown
// type) keep the shared top board as a general click-to-hear reference.
const EMBEDDED_FRETBOARD_TYPES = new Set<string>([
  'note-identification',
  'modal-practice',
  'interval-recognition',
  'chord-voicing',
  'caged-system',
  'three-nps',
  'pentatonic',
  'jam-mode',
  'bass-technique',
  'arpeggio',
  'improv-studio',
  'chord-scale',
])

function App() {
  const [sidePanel, setSidePanel] = useState<SidePanel>(null)
  const [showDrawer, setShowDrawer] = useState(false)
  const [activeToolsTab, setActiveToolsTab] = useState<ActiveToolTab>(null)
  const { instrument, stringCount, setStringCount, setInstrument } = useGuitarStore()
  const { currentExercise, exercises, setCurrentExercise, setSelectedCategory } = useExerciseStore()
  const { setTheme, theme } = useThemeStore()
  const { isDesktop, isMobile } = useBreakpoint()

  // Show the top-level board only when the active exercise does not embed its
  // own (de-dup). No current exercise or an unknown type falls back to showing
  // it so no exercise is ever left without a board.
  const showTopFretboard = !currentExercise || !EMBEDDED_FRETBOARD_TYPES.has(currentExercise.type)
  const isImprovStudio = currentExercise?.type === 'improv-studio'
  const lastPracticeExerciseRef = useRef<Exercise | null>(null)
  const workspaceActionRef = useRef<HTMLButtonElement>(null)
  const previousWorkspaceRef = useRef(isImprovStudio)

  useEffect(() => {
    if (!isImprovStudio && currentExercise) {
      lastPracticeExerciseRef.current = currentExercise
    }
  }, [currentExercise, isImprovStudio])

  useEffect(() => {
    if (previousWorkspaceRef.current === isImprovStudio) return
    previousWorkspaceRef.current = isImprovStudio
    workspaceActionRef.current?.focus({ preventScroll: true })
  }, [isImprovStudio])

  const hamburgerButtonRef = useRef<HTMLButtonElement>(null)
  const drawerWasOpen = useRef(false)
  const plannerRef = useRef<HTMLDetailsElement>(null)
  const plannerSummaryRef = useRef<HTMLElement>(null)
  const sidePanelRef = useRef<HTMLDivElement>(null)

  // Initialize theme on mount
  useEffect(() => {
    setTheme(theme)
  }, [])

  // Handle Escape key to close panels
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      if (showDrawer) { setShowDrawer(false); return }
      if (sidePanel) setSidePanel(null)
    }
  }, [showDrawer, sidePanel])

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  // Return focus when drawer closes
  useEffect(() => {
    if (!showDrawer && drawerWasOpen.current) hamburgerButtonRef.current?.focus({ preventScroll: true })
    drawerWasOpen.current = showDrawer
  }, [showDrawer])

  const togglePanel = (panel: 'settings' | 'audio') => {
    setSidePanel(prev => prev === panel ? null : panel)
  }

  // Handle tool selection from mobile drawer
  const handleSelectTool = useCallback((tool: 'tuner' | 'metronome') => {
    setActiveToolsTab(tool)
    setShowDrawer(false)
  }, [])

  const handleOpenPlanner = () => {
    setShowDrawer(false)
    if (plannerRef.current) plannerRef.current.open = true
    requestAnimationFrame(() => {
      plannerSummaryRef.current?.focus({ preventScroll: true })
      plannerRef.current?.scrollIntoView({ block: 'start' })
    })
  }

  const handleOpenImprovStudio = () => {
    const studioExercise = exercises.find(exercise => exercise.type === 'improv-studio')
      ?? IMPROV_PRESETS[0].exercise
    setSelectedCategory('improv-studio')
    setCurrentExercise(studioExercise)
  }

  const handleExitImprovStudio = () => {
    const previous = lastPracticeExerciseRef.current
    const returnExercise = previous && (!previous.instruments || previous.instruments.includes(instrument))
      ? previous : exercises.find(exercise => exercise.type !== 'improv-studio'
        && (!exercise.instruments || exercise.instruments.includes(instrument))) ?? null
    setSelectedCategory('all')
    setCurrentExercise(returnExercise)
  }

  return (
    <div className={`min-h-screen app-shell ${isImprovStudio ? 'app-shell--studio' : ''}`}>
      <header
        className="shell-header sticky top-0 z-40 border-b border-line backdrop-blur-md"
        style={{ backgroundColor: 'color-mix(in srgb, var(--surface) 88%, transparent)' }}
      >
        <div className="shell-header-inner">
          <div className="shell-brand">
            <span className="shell-brand-mark" aria-hidden="true"><MusicIcon size={19} /></span>
            <div className="shell-brand-copy">
              <span className="eyebrow">Practice room</span>
              <h1>Guitar Theory</h1>
            </div>
            <PracticeTimer />
            <MetronomeIndicator />
            {!isImprovStudio && <div className="hidden md:flex items-center gap-2">
              <SegmentedControl
                ariaLabel="Instrument"
                compact
                value={instrument}
                onChange={(value) => setInstrument(value)}
                options={[
                  { value: 'guitar', label: 'Guitar' },
                  { value: 'bass', label: 'Bass' },
                ]}
              />
              <SegmentedControl
                ariaLabel="String count"
                compact
                value={stringCount}
                onChange={(value) => setStringCount(value as 4 | 5 | 6 | 7 | 8)}
                options={instrument === 'guitar'
                  ? [{ value: 6, label: '6' }, { value: 7, label: '7' }]
                  : [{ value: 4, label: '4' }, { value: 5, label: '5' }, { value: 6, label: '6' }]}
              />
            </div>}
          </div>

          <div className="shell-header-actions">
            <ThemeToggle />
            <div className="hidden md:flex items-center gap-1.5">
              <Button
                variant={sidePanel === 'audio' ? 'primary' : 'secondary'}
                onClick={() => togglePanel('audio')}
                aria-label="Toggle drone and volume controls"
                aria-expanded={sidePanel === 'audio'}
              >
                <VolumeIcon size={18} /> <span className="hidden xl:inline">Drone</span>
              </Button>
              <Button
                variant={sidePanel === 'settings' ? 'primary' : 'secondary'}
                onClick={() => togglePanel('settings')}
                aria-label="Toggle settings"
                aria-expanded={sidePanel === 'settings'}
              >
                <SettingsIcon size={18} /> <span className="hidden xl:inline">Settings</span>
              </Button>
            </div>
            <Button
              ref={hamburgerButtonRef}
              variant="secondary"
              iconOnly
              onClick={() => setShowDrawer(true)}
              className="md:hidden"
              aria-label="Open menu"
              aria-haspopup="dialog"
            >
              <MenuIcon size={20} />
            </Button>
          </div>
        </div>
      </header>

      <ToolsToolbar
        activeTab={isMobile ? activeToolsTab : undefined}
        onTabChange={isMobile ? setActiveToolsTab : undefined}
        hideTabButtons={isMobile}
      />

      <main className="shell-main">
        {isImprovStudio ? (
          <nav className="shell-studio-nav" aria-label="Practice spaces">
            <button ref={workspaceActionRef} className="workspace-action workspace-action--quiet" onClick={handleExitImprovStudio}>
              <span aria-hidden="true">←</span> Back to practice
            </button>
            <span className="workspace-state" aria-current="page">Improv Studio</span>
          </nav>
        ) : (
          <section className="workspace-switcher" aria-label="Practice spaces">
            <article className="workspace-card workspace-card--active">
              <div className="workspace-card-top">
                <span className="workspace-kicker">01 / Practice</span>
                <span className="workspace-state">Current space</span>
              </div>
              <h2>Practice</h2>
              <p>{currentExercise?.title ?? 'Choose an exercise from the practice library.'}</p>
              <a className="workspace-action workspace-action--quiet" href="#practice">Continue practice</a>
            </article>

            <article className="workspace-card workspace-card--improv">
              <div className="workspace-card-top">
                <span className="workspace-kicker">02 / Create</span>
                <span className="workspace-state">{IMPROV_PRESETS.length} drills</span>
              </div>
              <h2>Improv Studio</h2>
              <p>{instrument === 'bass'
                ? 'Play the studio on a standard six-string guitar. Your bass practice stays as it is.'
                : 'Explore chord tones, shapes and timed improvisation prompts.'}</p>
              <button
                ref={workspaceActionRef}
                className="workspace-action workspace-action--primary"
                onClick={handleOpenImprovStudio}
              >
                Open Improv Studio
              </button>
            </article>
          </section>
        )}

        {isDesktop && showTopFretboard && (
          <details className="shell-disclosure shell-reference">
            <summary>Fretboard reference <span>Click any note to hear it</span></summary>
            <ErrorBoundary><Fretboard /></ErrorBoundary>
          </details>
        )}

        <div className={`shell-content-grid ${isImprovStudio ? 'shell-content-grid--studio' : ''}`}>
          <div className="shell-primary-column">
            <section id="practice" className={`practice-workspace ${isImprovStudio ? 'practice-workspace--studio' : ''}`}>
              {!isImprovStudio && (
                <div className="practice-heading">
                  <span className="eyebrow">Your workspace</span>
                  <h2>Practice</h2>
                </div>
              )}
              <div className={isImprovStudio ? 'studio-container' : ''}>
                <ExerciseContainer />
              </div>
            </section>
            <details className="shell-disclosure">
              <summary>Goals and learning path</summary>
              <div className="shell-disclosure-content">
                <GoalPicker />
                <LearningPathCard />
              </div>
            </details>
            <details ref={plannerRef} className="shell-disclosure shell-planner">
              <summary ref={plannerSummaryRef}>Session planner</summary>
              <SessionPlanner />
            </details>
          </div>

          <aside className="shell-secondary-column">
            {sidePanel === 'settings' && (
              <Card
                ref={sidePanelRef}
                className="animate-fade-in"
                role="region"
                aria-label="Settings"
              >
                <div className="shell-panel-heading">
                  <div>
                    <span className="eyebrow">Configure</span>
                    <h2>Settings</h2>
                  </div>
                  <Button variant="ghost" iconOnly size="sm" onClick={() => setSidePanel(null)} aria-label="Close settings">
                    <XIcon size={18} />
                  </Button>
                </div>
                <SettingsPanel />
              </Card>
            )}

            {sidePanel === 'audio' && (
              <Card
                ref={sidePanelRef}
                className="animate-fade-in"
                role="region"
                aria-label="Drone and Volume Controls"
              >
                <div className="shell-panel-heading">
                  <div>
                    <span className="eyebrow">Audio</span>
                    <h2>Drone & Volume</h2>
                  </div>
                  <Button variant="ghost" iconOnly size="sm" onClick={() => setSidePanel(null)} aria-label="Close audio controls">
                    <XIcon size={18} />
                  </Button>
                </div>
                <AudioControls />
              </Card>
            )}

            {!sidePanel && (
              <>
                <details className="shell-disclosure">
                  <summary>Progress</summary>
                  <ProgressDashboard showSessionPlanner={false} />
                </details>
                {currentExercise && (
                  <details className="shell-disclosure">
                    <summary>Exercise info</summary>
                    <div className="shell-exercise-info">
                      <p>{currentExercise.description}</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <span className="inline-flex items-center text-xs px-2 py-1 rounded-[var(--rad-sm)] bg-accent text-on-accent">
                          Difficulty: {currentExercise.difficulty}/5
                        </span>
                        <span className="inline-flex items-center text-xs px-2 py-1 rounded-[var(--rad-sm)] bg-success text-white">
                          {currentExercise.type}
                        </span>
                        {currentExercise.audioRequired && (
                          <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-[var(--rad-sm)] bg-warning text-white">
                            <VolumeIcon size={12} /> Audio
                          </span>
                        )}
                      </div>
                    </div>
                  </details>
                )}
              </>
            )}
          </aside>
        </div>
      </main>

      {isMobile && (
        <MobileDrawer
          isOpen={showDrawer}
          onClose={() => setShowDrawer(false)}
          onSelectTool={handleSelectTool}
          onOpenPlanner={handleOpenPlanner}
        />
      )}
    </div>
  )
}

export default App
