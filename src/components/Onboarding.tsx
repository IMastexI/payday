import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  Check,
  Cloud,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { pushBackHandler } from '../lib/backstack';
import { Button } from './ui';
import { cn } from '../lib/cn';

interface Step {
  icon: typeof Sparkles;
  eyebrow: string;
  title: string;
  body: string;
  points: string[];
}

const STEPS: Step[] = [
  {
    icon: Sparkles,
    eyebrow: 'Welcome',
    title: 'Pay without the spreadsheet',
    body: 'Log a shift once and the app works out paid hours, breaks and earnings for you.',
    points: [
      'Overnight shifts and penalty rates are handled automatically',
      'Every job keeps its own rate, rules and pay cycle',
    ],
  },
  {
    icon: Briefcase,
    eyebrow: 'Step 1',
    title: 'Set up a job in under a minute',
    body: 'Give the job a name, an hourly rate and how often you get paid. Everything else has sensible defaults.',
    points: [
      'Weekly, fortnightly or monthly pay cycles',
      'Add the days between the end of a period and payday',
    ],
  },
  {
    icon: CalendarDays,
    eyebrow: 'Step 2',
    title: 'Log shifts in a couple of taps',
    body: 'Tap a day in the calendar or use the add button. Templates make repeat shifts instant.',
    points: [
      'Tap any day to see its hours and pay',
      'Save common shifts as one-tap templates',
    ],
  },
  {
    icon: Cloud,
    eyebrow: 'Step 3',
    title: 'Your data, wherever you are',
    body: 'Everything is saved on this device first, so the app works with no connection at all.',
    points: [
      'Optional Google or email sign-in keeps devices in step',
      'Back up or export everything from Settings at any time',
    ],
  },
];

export function Onboarding() {
  const onboarded = useAppStore((state) => state.onboarded);
  const completeOnboarding = useAppStore((state) => state.completeOnboarding);
  const openEditor = useAppStore((state) => state.openShiftEditor);
  const [step, setStep] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const last = step === STEPS.length - 1;
  const current = STEPS[step];
  const Icon = current.icon;

  useEffect(() => {
    if (onboarded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') completeOnboarding();
      if (event.key === 'ArrowRight' && !last) setStep((value) => value + 1);
      if (event.key === 'ArrowLeft' && step > 0) setStep((value) => value - 1);
      if (event.key === 'Tab') {
        const panel = panelRef.current;
        if (!panel) return;
        const focusable = panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const lastItem = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          lastItem.focus();
        } else if (!event.shiftKey && document.activeElement === lastItem) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [completeOnboarding, last, onboarded, step]);

  useEffect(() => {
    if (onboarded) return;
    return pushBackHandler(() => {
      completeOnboarding();
      return true;
    });
  }, [completeOnboarding, onboarded]);

  useEffect(() => {
    if (onboarded) return;
    nextRef.current?.focus();
  }, [onboarded, step]);

  useEffect(() => {
    if (!onboarded) setStep(0);
  }, [onboarded]);

  if (onboarded) return null;

  const finish = () => completeOnboarding();

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 backdrop-blur-md sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div
        ref={panelRef}
        className="modal-enter flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-line bg-surface shadow-soft sm:rounded-[28px]"
      >
        <div className="flex items-center justify-between gap-4 px-5 pt-4 sm:px-7 sm:pt-6">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {STEPS.map((item, index) => (
              <span
                key={item.title}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-300',
                  index === step ? 'w-6 bg-accent' : 'w-1.5 bg-line',
                  index < step && 'bg-accent/40',
                )}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={finish}
            className="rounded-lg px-2 py-1 text-xs font-medium text-muted transition hover:text-ink"
          >
            Skip
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-7 sm:py-7">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <Icon size={23} strokeWidth={2} />
          </div>
          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {current.eyebrow}
          </p>
          <h2
            id="onboarding-title"
            className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-[28px]"
          >
            {current.title}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted">{current.body}</p>

          <ul className="mt-5 space-y-2.5">
            {current.points.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm text-muted">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                  <Check size={12} strokeWidth={3} />
                </span>
                <span className="leading-relaxed">{point}</span>
              </li>
            ))}
          </ul>

          {last ? (
            <div className="mt-6 rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="flex items-start gap-2.5">
                <Zap size={16} className="mt-0.5 shrink-0 text-accent" />
                <p className="text-xs leading-relaxed text-muted">
                  A starter job and two templates are already here so you can try things
                  straight away. Change them in <span className="text-ink">Jobs</span>, or
                  replay this guide from <span className="text-ink">Settings</span>.
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="safe-bottom flex items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-7">
          <Button
            variant="ghost"
            className={cn('px-2', step === 0 && 'invisible')}
            onClick={() => setStep((value) => Math.max(0, value - 1))}
          >
            Back
          </Button>
          <div className="flex items-center gap-2">
            {last ? (
              <Button
                variant="secondary"
                className="h-10 px-3 py-0 text-xs"
                onClick={() => {
                  finish();
                  openEditor();
                }}
              >
                Log a shift
              </Button>
            ) : null}
            <Button
              ref={nextRef}
              variant="primary"
              className="h-10 px-4"
              onClick={() => (last ? finish() : setStep((value) => value + 1))}
            >
              {last ? 'Get started' : 'Next'}
              {last ? <Check size={15} /> : <ArrowRight size={15} />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
