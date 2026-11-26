import { useId, type ReactNode, type Ref } from 'react';
import { XIcon } from './icons';
import './courseHeader.css';

interface CourseHeaderProps {
  workspace: string;
  topic: string;
  difficulty: number;
  title: string;
  description: string;
  headingId?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  audio?: boolean;
  pickerId: string;
  children: ReactNode;
  guide?: ReactNode;
}

export default function CourseHeader({ workspace, topic, difficulty, title, description, headingId, headingRef,
  audio, pickerId, children, guide }: CourseHeaderProps) {
  const guideId = useId();
  const guideTitleId = useId();
  return <header className="course-header">
    <div className="course-title">
      <div className="course-meta">
        <span className="course-space">{workspace}</span>
        {workspace !== topic && <span>{topic}</span>}
        <span>Difficulty {difficulty}/5</span>
        {audio && <span>Audio</span>}
      </div>
      <h2 id={headingId} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h2>
      <p>{description}</p>
    </div>
    <div className="course-picker">
      <div className="course-picker-heading">
        <label htmlFor={pickerId}>Exercise</label>
        {guide && <button type="button" className="course-help" aria-haspopup="dialog" popoverTarget={guideId}>
          <span aria-hidden="true">?</span> How to play
        </button>}
      </div>
      {children}
    </div>
    {guide && <section key={title} id={guideId} className="course-guide" popover="auto" role="dialog" aria-labelledby={guideTitleId}>
      <div className="course-guide-heading">
        <h3 id={guideTitleId}>How to play: {title}</h3>
        <button type="button" className="course-guide-close" aria-label="Close how to play" popoverTarget={guideId} popoverTargetAction="hide"><XIcon size={18} /></button>
      </div>
      {guide}
    </section>}
  </header>;
}
