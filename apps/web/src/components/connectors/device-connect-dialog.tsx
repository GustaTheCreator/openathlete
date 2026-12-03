import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { m } from '@/paraglide/messages';
import { privacyPolicyUrl } from '@/utils/consent';
import { useState } from 'react';

const GUIDE_URL =
  'https://github.com/GustaTheCreator/openathlete/blob/tourmalet/docs/guias/guia-dispositivos.md';

const DEVICES = {
  magene: {
    label: 'Magene',
    steps: () => [
      m.device_step_account(),
      m.device_step_magene(),
      m.device_step_authorize(),
    ],
    note: () => m.device_note_magene(),
    connectable: true,
  },
  igpsport: {
    label: 'iGPSPORT',
    steps: () => [
      m.device_step_account(),
      m.device_step_igpsport(),
      m.device_step_authorize(),
    ],
    note: () => m.device_note_igpsport(),
    connectable: true,
  },
  bryton: {
    label: 'Bryton',
    steps: () => [],
    note: () => m.device_note_bryton(),
    connectable: false,
  },
};

type Device = keyof typeof DEVICES;

interface DeviceConnectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onContinue: () => void;
}

/** Explains the Intervals.icu route, and what is shared, before consent */
export function DeviceConnectDialog({
  open,
  onOpenChange,
  onContinue,
}: DeviceConnectDialogProps) {
  const [device, setDevice] = useState<Device | null>(null);
  const selected = device ? DEVICES[device] : null;
  const privacyUrl = privacyPolicyUrl();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{m.device_dialog_title()}</DialogTitle>
          <DialogDescription>{m.device_dialog_choose()}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(DEVICES) as Device[]).map((key) => (
            <Button
              key={key}
              variant={device === key ? 'default' : 'outline'}
              aria-pressed={device === key}
              onClick={() => setDevice(key)}
            >
              {DEVICES[key].label}
            </Button>
          ))}
        </div>
        {selected && (
          <div className="grid gap-3 text-sm">
            <ol className="list-decimal space-y-2 pl-5">
              {selected.steps().map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="font-medium">{selected.note()}</p>
            {selected.connectable && (
              <p className="text-muted-foreground">
                {m.device_data_notice()}
                {privacyUrl && (
                  <>
                    {' '}
                    <a
                      className="underline"
                      href={privacyUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {m.app_store_privacy_policy()}
                    </a>
                  </>
                )}
              </p>
            )}
            <a
              className="underline"
              href={GUIDE_URL}
              target="_blank"
              rel="noreferrer"
            >
              {m.device_guide_link()}
            </a>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {m.cancel()}
          </Button>
          <Button disabled={!selected?.connectable} onClick={onContinue}>
            {m.device_continue()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
