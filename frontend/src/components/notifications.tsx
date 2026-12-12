'use client';

import type { FlashbarProps } from '@cloudscape-design/components/flashbar';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

type Notice = Pick<FlashbarProps.MessageDefinition, 'type' | 'header' | 'content'>;

const Ctx = createContext<{ items: FlashbarProps.MessageDefinition[]; notify: (n: Notice) => void }>({
  items: [],
  notify: () => {},
});

const MAX_VISIBLE = 3;

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<FlashbarProps.MessageDefinition[]>([]);

  const notify = useCallback((n: Notice) => {
    const id = crypto.randomUUID();
    const dismiss = () => setItems((prev) => prev.filter((i) => i.id !== id));
    setItems((prev) => [{ ...n, id, dismissible: true, dismissLabel: 'Dismiss', onDismiss: dismiss }, ...prev].slice(0, MAX_VISIBLE));
  }, []);

  const value = useMemo(() => ({ items, notify }), [items, notify]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useNotify = () => useContext(Ctx).notify;
export const useNotificationItems = () => useContext(Ctx).items;
