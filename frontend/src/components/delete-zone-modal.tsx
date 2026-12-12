'use client';

import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { api, displayName, errorMessage, type Zone } from '@/lib/api';
import { useNotify } from './notifications';

const CONFIRM_WORD = 'delete';

/** Render only while open: mounting fresh resets the confirmation text. */
export function DeleteZoneModal({ zone, onClose, onDeleted }: { zone: Zone; onClose: () => void; onDeleted: () => void }) {
  const notify = useNotify();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const name = displayName(zone.name);

  async function remove() {
    setBusy(true);
    try {
      await api(`/hosted-zones/${zone.id}`, { method: 'DELETE' });
      notify({ type: 'success', content: `${name} was successfully deleted.` });
      onDeleted();
    } catch (e) {
      notify({ type: 'error', header: `Failed to delete ${name}`, content: errorMessage(e) });
    }
    onClose();
  }

  return (
    <Modal
      visible
      onDismiss={onClose}
      header="Delete hosted zone"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={confirm !== CONFIRM_WORD} loading={busy} onClick={remove}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box>
          Permanently delete hosted zone <b>{name}</b>? You can&apos;t undo this action.
        </Box>
        <Alert type="warning">
          You can delete a hosted zone only when it contains just the default NS and SOA records. If the domain is
          still registered, update its name servers before you delete the zone.
        </Alert>
        <FormField
          label={
            <>
              To confirm deletion, type <i>{CONFIRM_WORD}</i> in the field.
            </>
          }
        >
          <Input value={confirm} placeholder={CONFIRM_WORD} onChange={(e) => setConfirm(e.detail.value)} />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
