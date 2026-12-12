'use client';

import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { displayName, errorMessage, type DnsRecord } from '@/lib/api';

export const RECORD_TYPES: { type: string; description: string; placeholder: string }[] = [
  { type: 'A', description: 'Routes traffic to an IPv4 address and some AWS resources', placeholder: '192.0.2.235' },
  { type: 'AAAA', description: 'Routes traffic to an IPv6 address and some AWS resources', placeholder: '2001:0db8:85a3:0:0:8a2e:0370:7334' },
  { type: 'CAA', description: 'Restricts CAs that can create SSL/TLS certifications for the domain', placeholder: '0 issue "amazon.com"' },
  { type: 'CNAME', description: 'Routes traffic to another domain name and to some AWS resources', placeholder: 'www.example.com' },
  { type: 'MX', description: 'Routes traffic to mail servers', placeholder: '10 mailserver.example.com' },
  { type: 'NS', description: 'Name servers for a hosted zone', placeholder: 'ns-1.example.com' },
  { type: 'PTR', description: 'Maps an IP address to a domain name', placeholder: 'www.example.com' },
  { type: 'SRV', description: 'Application-specific values that identify servers', placeholder: '1 10 5269 xmpp-server.example.com' },
  { type: 'TXT', description: 'Used to verify email senders and for application-specific values', placeholder: '"Sample text entries"' },
];

const typeOption = (type: string) => {
  const t = RECORD_TYPES.find((r) => r.type === type);
  return { value: type, label: t ? `${type} – ${t.description}` : type };
};

// Only simple routing is implemented; the rest are listed to match the console.
const ROUTING_OPTIONS = [
  { value: 'simple', label: 'Simple routing' },
  ...['Weighted', 'Geolocation', 'Latency', 'Failover', 'Multivalue answer', 'IP-based', 'Geoproximity'].map((label) => ({
    value: label.toLowerCase(),
    label,
    disabled: true,
  })),
];

const TTL_PRESETS = [
  { label: '1m', seconds: 60 },
  { label: '1h', seconds: 3600 },
  { label: '1d', seconds: 86400 },
];

export interface RecordFormValues {
  name: string;
  type: string;
  ttl: number;
  values: string[];
}

/** The record name relative to the zone, as typed in the form ('' for the apex). */
function relativeName(fqdn: string, zoneName: string) {
  return fqdn === zoneName ? '' : displayName(fqdn).slice(0, -(displayName(zoneName).length + 1));
}

interface Props {
  zoneName: string;
  record?: DnsRecord;
  onSubmit: (values: RecordFormValues) => Promise<void>;
  onCancel: () => void;
}

/** Create (no `record`) or edit form. On edit, name and type are fixed, as in the console. */
export function RecordForm({ zoneName, record, onSubmit, onCancel }: Props) {
  const editing = Boolean(record);
  const [name, setName] = useState(record ? relativeName(record.name, zoneName) : '');
  const [type, setType] = useState(record?.type ?? 'A');
  const [value, setValue] = useState(record?.values.join('\n') ?? '');
  const [ttl, setTtl] = useState(String(record?.ttl ?? 300));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!/^\d+$/.test(ttl)) return setError('TTL must be a whole number of seconds.');
    setBusy(true);
    setError('');
    try {
      await onSubmit({ name, type, ttl: Number(ttl), values: value.split('\n') });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Form
        errorText={error}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button formAction="none" variant="link" onClick={onCancel}>
              Cancel
            </Button>
            <Button variant="primary" loading={busy}>
              {editing ? 'Save' : 'Create records'}
            </Button>
          </SpaceBetween>
        }
      >
        <Container header={<Header variant="h2">{editing ? 'Record' : 'Quick create record'}</Header>}>
          <SpaceBetween size="l">
            <ColumnLayout columns={2}>
              <FormField
                label="Record name"
                description="Keep blank to create a record for the root domain."
                constraintText="Valid characters: a-z, 0-9, - _ * and ."
              >
                <div className="name-with-suffix">
                  <Input value={name} placeholder="subdomain" disabled={editing} onChange={(e) => setName(e.detail.value)} />
                  <span>.{displayName(zoneName)}</span>
                </div>
              </FormField>
              <FormField label="Record type">
                <Select
                  selectedOption={typeOption(type)}
                  options={RECORD_TYPES.map((t) => typeOption(t.type))}
                  disabled={editing}
                  onChange={(e) => setType(e.detail.selectedOption.value ?? 'A')}
                />
              </FormField>
            </ColumnLayout>
            <FormField label="Value" description="Enter multiple values on separate lines." stretch>
              <Textarea
                value={value}
                rows={3}
                placeholder={RECORD_TYPES.find((t) => t.type === type)?.placeholder}
                onChange={(e) => setValue(e.detail.value)}
              />
            </FormField>
            <ColumnLayout columns={2}>
              <FormField label="TTL (seconds)" description="Recommended values: 60 to 172800 (two days)">
                <div className="ttl-row">
                  <Input type="number" inputMode="numeric" value={ttl} onChange={(e) => setTtl(e.detail.value)} />
                  {TTL_PRESETS.map((p) => (
                    <Button key={p.label} formAction="none" onClick={() => setTtl(String(p.seconds))}>
                      {p.label}
                    </Button>
                  ))}
                </div>
              </FormField>
              <FormField label="Routing policy">
                <Select selectedOption={ROUTING_OPTIONS[0]} options={ROUTING_OPTIONS} onChange={() => {}} />
              </FormField>
            </ColumnLayout>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
