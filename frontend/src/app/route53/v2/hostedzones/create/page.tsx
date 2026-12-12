'use client';

import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useNotify } from '@/components/notifications';
import { ROOT, Shell } from '@/components/shell';
import { api, displayName, errorMessage, type Zone, type ZoneType } from '@/lib/api';

const ZONE_TYPE_TILES = [
  { value: 'public', label: 'Public hosted zone', description: 'A public hosted zone determines how traffic is routed on the internet.' },
  { value: 'private', label: 'Private hosted zone', description: 'A private hosted zone determines how traffic is routed within an Amazon VPC.' },
];

const REGIONS = ['us-east-1', 'us-east-2', 'us-west-1', 'us-west-2', 'eu-west-1', 'eu-central-1', 'ap-south-1', 'ap-southeast-1', 'ap-northeast-1'].map(
  (r) => ({ value: r, label: r }),
);

export default function CreateHostedZonePage() {
  const router = useRouter();
  const notify = useNotify();
  const [name, setName] = useState('');
  const [comment, setComment] = useState('');
  const [type, setType] = useState<ZoneType>('public');
  const [region, setRegion] = useState(REGIONS[0]);
  const [vpcId, setVpcId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const nameError = submitted && !name.trim() ? 'Enter a domain name.' : '';
  const vpcError = submitted && type === 'private' && !vpcId.trim() ? 'Enter a VPC ID.' : '';

  async function submit() {
    setSubmitted(true);
    if (!name.trim() || (type === 'private' && !vpcId.trim())) return;
    setBusy(true);
    setError('');
    try {
      const vpc = type === 'private' ? { vpc_id: vpcId.trim(), vpc_region: region.value } : {};
      const zone = await api<Zone>('/hosted-zones', { method: 'POST', body: { name, comment, type, ...vpc } });
      notify({
        type: 'success',
        content: `${displayName(zone.name)} was successfully created. Now you can create records in the hosted zone to specify how you want Route 53 to route traffic for your domain.`,
      });
      router.push(`${ROOT}/hostedzones/${zone.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Shell
      breadcrumbs={[
        { text: 'Hosted zones', href: `${ROOT}/hostedzones` },
        { text: 'Create hosted zone', href: `${ROOT}/hostedzones/create` },
      ]}
      contentType="form"
    >
      <ContentLayout
        header={
          <Header
            variant="h1"
            description="A hosted zone is a container that holds information about how you want to route traffic for a domain, such as example.com, and its subdomains."
          >
            Create hosted zone
          </Header>
        }
      >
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
                <Button formAction="none" variant="link" onClick={() => router.push(`${ROOT}/hostedzones`)}>
                  Cancel
                </Button>
                <Button variant="primary" loading={busy}>
                  Create hosted zone
                </Button>
              </SpaceBetween>
            }
          >
            <SpaceBetween size="l">
              <Container header={<Header variant="h2">Hosted zone configuration</Header>}>
                <SpaceBetween size="l">
                  <FormField
                    label="Domain name"
                    description="This is the name of the domain that you want to route traffic for."
                    constraintText="Valid characters: a-z, 0-9, - _ and ."
                    errorText={nameError}
                  >
                    <Input value={name} placeholder="example.com" onChange={(e) => setName(e.detail.value)} />
                  </FormField>
                  <FormField
                    label={
                      <>
                        Description - <i>optional</i>
                      </>
                    }
                    description="This value lets you distinguish hosted zones that have the same name."
                    constraintText={`The description can have up to 256 characters. ${comment.length}/256`}
                  >
                    <Input
                      value={comment}
                      placeholder="The hosted zone is used for..."
                      onChange={(e) => setComment(e.detail.value.slice(0, 256))}
                    />
                  </FormField>
                  <FormField label="Type" description="The type indicates whether you want to route traffic on the internet or in an Amazon VPC.">
                    <Tiles value={type} items={ZONE_TYPE_TILES} onChange={(e) => setType(e.detail.value as ZoneType)} />
                  </FormField>
                </SpaceBetween>
              </Container>
              {type === 'private' && (
                <Container
                  header={
                    <Header variant="h2" description="To use this hosted zone to resolve DNS queries for one or more VPCs, choose the VPCs.">
                      VPCs to associate with the hosted zone
                    </Header>
                  }
                >
                  <SpaceBetween size="l">
                    <FormField label="Region">
                      <Select selectedOption={region} options={REGIONS} onChange={(e) => setRegion(e.detail.selectedOption as typeof region)} />
                    </FormField>
                    <FormField label="VPC ID" errorText={vpcError}>
                      <Input value={vpcId} placeholder="vpc-0123456789abcdef0" onChange={(e) => setVpcId(e.detail.value)} />
                    </FormField>
                  </SpaceBetween>
                </Container>
              )}
            </SpaceBetween>
          </Form>
        </form>
      </ContentLayout>
    </Shell>
  );
}
