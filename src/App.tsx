import { useState, useEffect, useCallback, useRef, type MouseEvent } from 'react'
import './appShell.css'
import ExerciseContainer from './components/ExerciseContainer'
import AudioControls from './components/AudioControls'
import PracticeTools, { type PracticeTool } from './components/PracticeTools'
import ExerciseFinder from './components/ExerciseFinder'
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
import { useAudioStore } from './stores/audioStore'
import { stopDrone } from './lib/audioEngine'
import { Button, Card, SegmentedControl } from './components/ui'
import type { Exercise } from './types/exercise'
import { INSTRUMENT_STRING_COUNTS } from './types/guitar'
import { IMPROV_PRESETS } from './data/improvPresets'
import { MusicIcon, VolumeIcon, SettingsIcon, MenuIcon, XIcon, StopIcon } from './components/icons'

type HeaderPanel = 'settings' | 'audio' | ActiveToolTab

// The reference board is only needed when the exercise does not own a board.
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
  const [activePanel, setActivePanel] = useState<HeaderPanel>(null)
  const [showDrawer, setShowDrawer] = useState(false)
  const [practiceView, setPracticeView] = useState<PracticeTool | null>(null)
  const [finderOpen, setFinderOpen] = useState(false)
  const finderButtonRef = useRef<HTMLButtonElement>(null)
  const { instrument, stringCount, setStringCount, setInstrument } = useGuitarStore()
  const { currentExercise, exercises, selectedCategory, setCurrentExercise, setSelectedCategory } = useExerciseStore()
  const { setTheme, theme } = useThemeStore()
  const isDroneActive = useAudioStore(state => state.isDroneActive)
  const { isMobile } = useBreakpoint()
  const showReference = !currentExercise || !EMBEDDED_FRETBOARD_TYPES.has(currentExercise.type)
  const isImprovStudio = currentExercise?.type === 'improv-studio'
  // Last practice exercise plus the library filter it was shown under, so Back
  // to practice restores both. A direct Studio load has neither and uses 'all'.
  const lastPracticeRef = useRef<{ exercise: Exercise | null; category: string }>({ exercise: null, category: 'all' })
  const workspaceActionRef = useRef<HTMLButtonElement>(null)
  const previousWorkspaceRef = useRef(isImprovStudio)
  const practiceSectionRef = useRef<HTMLElement>(null)
  const practiceHeadingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (isImprovStudio || !currentExercise) return
    // Skip the transient render where a new filter has not picked its exercise yet.
    if (selectedCategory !== 'all' && selectedCategory !== currentExercise.type) return
    lastPracticeRef.current = { exercise: currentExercise, category: selectedCategory }
  }, [currentExercise, isImprovStudio, selectedCategory])

  useEffect(() => {
    if (previousWorkspaceRef.current === isImprovStudio) return
    previousWorkspaceRef.current = isImprovStudio
    workspaceActionRef.current?.focus({ preventScroll: true })
  }, [isImprovStudio])

  const hamburgerButtonRef = useRef<HTMLButtonElement>(null)
  const drawerWasOpen = useRef(false)
  const lastPracticeView = useRef<PracticeTool>('path')
  const practiceToolsTrigger = useRef<HTMLElement | null>(null)
  const droneToggleRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelTriggerRef = useRef<HTMLButtonElement | null>(null)
  const activeToolsTab = activePanel === 'tuner' || activePanel === 'metronome' ? activePanel : null

  // Initialize theme on mount
  useEffect(() => {
    setTheme(theme)
  }, [])

  const closePanel = useCallback(() => {
    setActivePanel(null)
    panelTriggerRef.current?.focus({ preventScroll: true })
  }, [])

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented && !practiceView && !finderOpen) {
      if (showDrawer) { setShowDrawer(false); return }
      if (activePanel) closePanel()
    }
  }, [showDrawer, activePanel, practiceView, finderOpen, closePanel])

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  useEffect(() => {
    if (!activePanel) return
    const dismissOutside = (event: MouseEvent['nativeEvent']) => {
      const panel = panelRef.current
      if (!panel) return
      const path = event.composedPath()
      const trigger = panelTriggerRef.current
      if (path.includes(panel) || (trigger && trigger !== hamburgerButtonRef.current && path.includes(trigger))) return
      // The click already has its target. Don't change the layout on pointerdown.
      setActivePanel(null)
    }
    document.addEventListener('click', dismissOutside, true)
    return () => document.removeEventListener('click', dismissOutside, true)
  }, [activePanel])

  // Return focus when drawer closes
  useEffect(() => {
    if (!showDrawer && drawerWasOpen.current && !practiceView) hamburgerButtonRef.current?.focus({ preventScroll: true })
    drawerWasOpen.current = showDrawer
  }, [showDrawer, practiceView])

  const togglePanel = (panel: NonNullable<HeaderPanel>, trigger: HTMLButtonElement) => {
    panelTriggerRef.current = trigger
    setActivePanel(prev => prev === panel ? null : panel)
  }

  const handleSelectTool = useCallback((tool: 'tuner' | 'metronome') => {
    panelTriggerRef.current = hamburgerButtonRef.current
    setActivePanel(tool)
    setShowDrawer(false)
  }, [])

  const selectPracticeView = (view: PracticeTool) => {
    const available = view === 'reference' && !showReference ? 'path' : view
    lastPracticeView.current = available
    setPracticeView(available)
  }

  const openPracticeTools = (view: PracticeTool, trigger: HTMLElement | null) => {
    practiceToolsTrigger.current = trigger
    setShowDrawer(false)
    setActivePanel(null)
    selectPracticeView(view)
  }

  const closePracticeTools = () => {
    setPracticeView(null)
    requestAnimationFrame(() => practiceToolsTrigger.current?.focus({ preventScroll: true }))
  }

  const handleOpenImprovStudio = () => {
    const studioExercise = exercises.find(exercise => exercise.type === 'improv-studio')
      ?? IMPROV_PRESETS[0].exercise
    setSelectedCategory('improv-studio')
    setCurrentExercise(studioExercise)
  }

  const handleExitImprovStudio = () => {
    const fitsInstrument = (exercise: Exercise) => exercise.type !== 'improv-studio'
      && (!exercise.instruments || exercise.instruments.includes(instrument))
    const { exercise: previous, category } = lastPracticeRef.current
    const returnExercise = previous && fitsInstrument(previous)
      ? previous : exercises.find(exercise => fitsInstrument(exercise) && exercise.type === category)
        ?? exercises.find(fitsInstrument) ?? null
    // Keep the filter only when it contains the returning exercise; otherwise the
    // library would swap the restored exercise for the filter's first match.
    setSelectedCategory(returnExercise?.type === category ? category : 'all')
    setCurrentExercise(returnExercise)
  }

  const focusPractice = () => {
    const target = practiceHeadingRef.current ?? workspaceActionRef.current
    target?.focus({ preventScroll: true })
    practiceSectionRef.current?.scrollIntoView({ block: 'start' })
  }

  const handleContinuePractice = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    focusPractice()
  }

  const handleLaunchPractice = () => {
    setPracticeView(null)
    requestAnimationFrame(focusPractice)
  }

  const closeFinder = () => {
    setFinderOpen(false)
    finderButtonRef.current?.focus({ preventScroll: true })
  }

  const openFoundExercise = (exercise: Exercise) => {
    setFinderOpen(false)
    if (exercise.id !== currentExercise?.id) {
      setSelectedCategory(exercise.type)
      setCurrentExercise(exercise)
    }
    requestAnimationFrame(focusPractice)
  }

  const practiceToolsButton = (
    <Button variant="secondary" aria-haspopup="dialog" aria-controls="practice-tools"
      onClick={event => openPracticeTools(lastPracticeView.current, event.currentTarget)}>Practice tools</Button>
  )

  // The stop control unmounts with the drone, so focus moves to whichever
  // header control stays visible: the drone panel toggle or the phone menu.
  const handleStopDrone = () => {
    stopDrone()
    useAudioStore.getState().setDroneActive(false)
    const fallback = [droneToggleRef.current, hamburgerButtonRef.current]
      .find(button => button && button.getClientRects().length > 0)
    fallback?.focus({ preventScroll: true })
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
            {isDroneActive && (
              <button
                type="button"
                onClick={handleStopDrone}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--rad-md)] text-sm font-semibold cursor-pointer transition-colors hover:opacity-80 min-h-[44px] bg-accent-subtle text-accent border border-accent"
              >
                <StopIcon size={14} /> Stop drone
              </button>
            )}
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
                onChange={setStringCount}
                options={INSTRUMENT_STRING_COUNTS[instrument].map(value => ({ value, label: String(value) }))}
              />
            </div>}
          </div>

          <div className="shell-header-actions">
            <ThemeToggle />
            <div className="hidden md:flex items-center gap-1.5">
              <Button
                ref={droneToggleRef}
                variant={activePanel === 'audio' ? 'primary' : 'secondary'}
                onClick={event => togglePanel('audio', event.currentTarget)}
                aria-label="Toggle drone and volume controls"
                aria-expanded={activePanel === 'audio'}
              >
                <VolumeIcon size={18} /> <span className="hidden xl:inline">Drone</span>
              </Button>
              <Button
                variant={activePanel === 'settings' ? 'primary' : 'secondary'}
                onClick={event => togglePanel('settings', event.currentTarget)}
                aria-label="Toggle settings"
                aria-expanded={activePanel === 'settings'}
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
        activeTab={activeToolsTab}
        onTabChange={togglePanel}
        onClose={closePanel}
        panelRef={panelRef}
        hideTabButtons={isMobile}
      />

      <main className="shell-main">
        <nav className={`shell-space-nav${isImprovStudio ? ' shell-space-nav--studio' : ''}`} aria-label="Practice spaces">
          {isImprovStudio ? (
            <button ref={workspaceActionRef} type="button" className="workspace-action workspace-action--quiet" onClick={handleExitImprovStudio}>
              <span aria-hidden="true">←</span> Back to practice
            </button>
          ) : (
            <a className="workspace-action workspace-action--quiet" href="#practice" onClick={handleContinuePractice} aria-label="Continue practice">
              <span>Continue<span className="workspace-action-extra"> practice</span></span>
            </a>
          )}
          <button ref={finderButtonRef} type="button" className="workspace-action workspace-action--quiet workspace-action--find"
            aria-haspopup="dialog" aria-expanded={finderOpen} disabled={!exercises.length}
            onClick={() => { setActivePanel(null); setFinderOpen(true) }}>Find exercises</button>
          {isImprovStudio ? practiceToolsButton : (
            <button ref={workspaceActionRef} type="button" className="workspace-action workspace-action--studio" onClick={handleOpenImprovStudio} aria-label="Open Improv Studio">
              <span><span className="workspace-action-extra">Open </span>Improv Studio</span> <span aria-hidden="true">↗</span>
            </button>
          )}
        </nav>

        <section ref={practiceSectionRef} id="practice" className="practice-workspace">
          {!isImprovStudio && (
            <div className="practice-heading">
              <h2 ref={practiceHeadingRef} tabIndex={-1}>Practice</h2>
              {practiceToolsButton}
            </div>
          )}
          <ExerciseContainer />
        </section>

        {activePanel === 'settings' && (
          <Card ref={panelRef} className="shell-side-panel animate-fade-in" role="region" aria-label="Settings">
            <div className="shell-panel-heading">
              <div>
                <span className="eyebrow">Configure</span>
                <h2>Settings</h2>
              </div>
              <Button variant="ghost" iconOnly size="sm" onClick={closePanel} aria-label="Close settings">
                <XIcon size={18} />
              </Button>
            </div>
            <SettingsPanel />
          </Card>
        )}

        {activePanel === 'audio' && (
          <Card ref={panelRef} className="shell-side-panel animate-fade-in" role="region" aria-label="Drone and Volume Controls">
            <div className="shell-panel-heading">
              <div>
                <span className="eyebrow">Audio</span>
                <h2>Drone & Volume</h2>
              </div>
              <Button variant="ghost" iconOnly size="sm" onClick={closePanel} aria-label="Close audio controls">
                <XIcon size={18} />
              </Button>
            </div>
            <AudioControls />
          </Card>
        )}
      </main>

      <PracticeTools openView={practiceView} showReference={showReference} onView={selectPracticeView}
        onClose={closePracticeTools} onPractice={handleLaunchPractice} />
      {finderOpen && <ExerciseFinder exercises={exercises} instrument={instrument} currentId={currentExercise?.id}
        onClose={closeFinder} onSelect={openFoundExercise} />}

      {isMobile && (
        <MobileDrawer
          isOpen={showDrawer}
          onClose={() => setShowDrawer(false)}
          onSelectTool={handleSelectTool}
          onOpenPlanner={() => openPracticeTools('plan', hamburgerButtonRef.current)}
          onOpenPracticeTools={() => openPracticeTools(lastPracticeView.current, hamburgerButtonRef.current)}
        />
      )}
    </div>
  )
}

export default App
