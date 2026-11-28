import { useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FileText,
  Shield,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { deleteAccount, signOut as signOutCloud } from '../sync/engine';
import {
  PRIVACY_SECTIONS,
  PRIVACY_UPDATED,
  PRIVACY_URL,
  privacyContactLine,
} from '../lib/privacy';
import { Button, Field, Modal, Toggle } from './ui';
import { Section } from './Section';

function ErrorBox({ children }: { children: string }) {
  return (
    <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs leading-relaxed text-red-400">
      {children}
    </p>
  );
}

export function PrivacySection() {
  const syncEmail = useAppStore((state) => state.syncEmail);
  const resetLocalData = useAppStore((state) => state.resetLocalData);
  const pushToast = useAppStore((state) => state.pushToast);

  const [policyOpen, setPolicyOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [alsoLocal, setAlsoLocal] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [error, setError] = useState('');

  const canConfirm = confirmWord.trim().toUpperCase() === 'DELETE';

  const closeAccount = () => {
    if (busy) return;
    setAccountOpen(false);
    setConfirmWord('');
    setError('');
    setAlsoLocal(true);
  };

  const closeDevice = () => {
    setDeviceOpen(false);
    setConfirmWord('');
    setError('');
  };

  const runDeleteAccount = async () => {
    if (!canConfirm) return;
    setBusy(true);
    setError('');
    try {
      await deleteAccount();
      if (alsoLocal) resetLocalData();
      pushToast({ message: 'Account and synced data deleted.' });
      closeAccount();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete the account.');
    } finally {
      setBusy(false);
    }
  };

  const runDeviceDelete = async () => {
    if (!canConfirm || deviceBusy) return;
    setDeviceBusy(true);
    setError('');
    try {
      // Signing out first stops the sync engine pulling the cloud copy back
      // onto this device a moment after it was wiped.
      if (syncEmail) await signOutCloud();
      resetLocalData();
      pushToast({ message: 'All data removed from this device.' });
      closeDevice();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not clear this device.');
    } finally {
      setDeviceBusy(false);
    }
  };

  return (
    <>
      <Section
        icon={<Shield size={17} />}
        title="Privacy & data"
        description="What is stored, what syncs, and how to erase it."
        action={
          <Button
            variant="ghost"
            className="h-8 px-2.5 py-0 text-xs"
            onClick={() => setPolicyOpen(true)}
          >
            <FileText size={13} /> Notice
          </Button>
        }
      >
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setPolicyOpen(true)}
            className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2/40 px-3 py-3 text-left transition hover:border-accent/40 active:scale-[0.995]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Shield size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-ink">Privacy notice</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                Plain-English summary. Updated {PRIVACY_UPDATED}.
              </span>
            </span>
            <ExternalLink size={14} className="shrink-0 text-muted" />
          </button>

          <button
            type="button"
            onClick={() => {
              setConfirmWord('');
              setError('');
              setDeviceOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2/40 px-3 py-3 text-left transition hover:border-red-500/40 active:scale-[0.995]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
              <Smartphone size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-ink">Delete data on this device</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                Removes jobs, shifts, holidays, templates and savings pots from this device. Export
                a backup first if you might want them back.
              </span>
            </span>
          </button>

          {syncEmail ? (
            <button
              type="button"
              onClick={() => {
                setConfirmWord('');
                setError('');
                setAlsoLocal(true);
                setAccountOpen(true);
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-red-500/25 bg-red-500/[0.06] px-3 py-3 text-left transition hover:border-red-500/50 active:scale-[0.995]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
                <Trash2 size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-red-400">Delete account</span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                  Permanently deletes {syncEmail} and every synced record, everywhere.
                </span>
              </span>
            </button>
          ) : null}
        </div>

        <p className="mt-3 text-[10px] leading-relaxed text-muted">
          No ads, no analytics, no location access. {privacyContactLine()}
        </p>
      </Section>

      <Modal
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
        title="Privacy notice"
        description={`Last updated ${PRIVACY_UPDATED}`}
        size="lg"
      >
        <div className="space-y-5">
          <p className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-3 text-xs leading-relaxed text-muted">
            The short version: your shifts live on your device. Signing in is optional and only
            copies the same data to your other devices. Nothing is sold, and there is no
            advertising or tracking.
          </p>

          {PRIVACY_SECTIONS.map((section) => (
            <section key={section.title}>
              <h3 className="text-sm font-semibold text-ink">{section.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{section.body}</p>
            </section>
          ))}

          <section className="rounded-xl border border-line bg-surface-2/50 p-3.5">
            <h3 className="text-sm font-semibold text-ink">Contact</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">{privacyContactLine()}</p>
            {PRIVACY_URL ? (
              <a
                href={PRIVACY_URL}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-accent"
              >
                Read the hosted policy <ExternalLink size={12} />
              </a>
            ) : null}
          </section>
        </div>
      </Modal>

      <Modal
        open={deviceOpen}
        onClose={closeDevice}
        title="Delete data on this device?"
        description="This cannot be undone unless you have a backup."
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={closeDevice} disabled={deviceBusy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!canConfirm || deviceBusy}
              onClick={() => void runDeviceDelete()}
            >
              <Trash2 size={15} /> {deviceBusy ? 'Clearing…' : 'Delete everything'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2.5">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-400" />
            <p className="text-xs leading-relaxed text-amber-300/90">
              Jobs, shifts, holidays, templates, recorded pay and savings pots on this device will
              be removed.
              {syncEmail
                ? ' You will be signed out first, so the cloud copy is not downloaded again. Your account and synced data stay until you delete the account.'
                : ' Your preferences are kept.'}
            </p>
          </div>
          <Field label="Type DELETE to confirm">
            <input
              className="input"
              value={confirmWord}
              onChange={(event) => setConfirmWord(event.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              autoCapitalize="characters"
            />
          </Field>
          {error ? <ErrorBox>{error}</ErrorBox> : null}
        </div>
      </Modal>

      <Modal
        open={accountOpen}
        onClose={closeAccount}
        title="Delete account"
        description="This removes the account and every synced record. It cannot be undone."
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={closeAccount} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={!canConfirm || busy}
              onClick={() => void runDeleteAccount()}
            >
              <Trash2 size={15} /> {busy ? 'Deleting…' : 'Delete account'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2.5">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-400" />
            <p className="text-xs leading-relaxed text-red-300/90">
              Deleting removes your sign-in ({syncEmail}) and all synced shifts from the sync
              service. Other devices will stop syncing and keep whatever is already on them.
            </p>
          </div>

          <Toggle
            checked={alsoLocal}
            onChange={setAlsoLocal}
            label="Also delete data on this device"
            description="Recommended. Otherwise the shifts stay here and can be signed in again later."
          />

          <Field label="Type DELETE to confirm">
            <input
              className="input"
              value={confirmWord}
              onChange={(event) => setConfirmWord(event.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              autoCapitalize="characters"
            />
          </Field>
          {error ? <ErrorBox>{error}</ErrorBox> : null}
        </div>
      </Modal>
    </>
  );
}
