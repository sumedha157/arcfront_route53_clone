'use client';

import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';

/** Only follow `next` back into the console, never to another origin. */
function nextPath() {
  const next = new URLSearchParams(window.location.search).get('next');
  return next?.startsWith('/route53/') ? next : '/route53/v2/hostedzones';
}

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await api('/auth/login', { method: 'POST', body: { username, password } });
      router.replace(nextPath());
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-card">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Container header={<Header variant="h1" description="Sign in to the Route 53 console.">Sign in as IAM user</Header>}>
            <Form
              actions={
                <Button variant="primary" formAction="submit" loading={busy} fullWidth>
                  Sign in
                </Button>
              }
            >
              <SpaceBetween size="m">
                {error && <Alert type="error">{error}</Alert>}
                <FormField label="Account ID (12 digits) or account alias">
                  <Input value="123456789012" readOnly />
                </FormField>
                <FormField label="IAM username">
                  <Input value={username} onChange={(e) => setUsername(e.detail.value)} autoComplete="username" autoFocus />
                </FormField>
                <FormField label="Password">
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.detail.value)}
                    autoComplete="current-password"
                  />
                </FormField>
              </SpaceBetween>
            </Form>
          </Container>
        </form>
        <Box variant="small" color="text-body-secondary" textAlign="center">
          Demo credentials: demo / demo1234
        </Box>
      </div>
    </main>
  );
}
