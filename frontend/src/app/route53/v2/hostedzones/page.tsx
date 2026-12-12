'use client';

import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CollectionPreferences, { type CollectionPreferencesProps } from '@cloudscape-design/components/collection-preferences';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter, { type TextFilterProps } from '@cloudscape-design/components/text-filter';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { DeleteZoneModal } from '@/components/delete-zone-modal';
import { ROOT, Shell, useFollow } from '@/components/shell';
import { displayName, useApi, useDebounced, type Page, type Zone } from '@/lib/api';
import { useShortcuts } from '@/lib/use-shortcuts';

const COLUMNS: TableProps.ColumnDefinition<Zone>[] = [
  { id: 'name', header: 'Hosted zone name', cell: () => null, isRowHeader: true },
  { id: 'type', header: 'Type', cell: (z) => (z.type === 'public' ? 'Public' : 'Private') },
  { id: 'createdBy', header: 'Created by', cell: () => 'Route 53' },
  { id: 'recordCount', header: 'Record count', cell: (z) => z.record_count },
  { id: 'description', header: 'Description', cell: (z) => z.comment || '-' },
  { id: 'id', header: 'Hosted zone ID', cell: (z) => z.id },
];

const DEFAULT_PREFS: CollectionPreferencesProps.Preferences = {
  pageSize: 10,
  contentDisplay: COLUMNS.map((c) => ({ id: c.id!, visible: true })),
};

export default function HostedZonesPage() {
  const router = useRouter();
  const follow = useFollow();
  const [filterText, setFilterText] = useState('');
  const search = useDebounced(filterText);
  const [page, setPage] = useState(1);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [selected, setSelected] = useState<Zone[]>([]);
  const [deleting, setDeleting] = useState(false);
  const filterRef = useRef<TextFilterProps.Ref>(null);
  useShortcuts({ '/': () => filterRef.current?.focus(), c: () => router.push(`${ROOT}/hostedzones/create`) });

  const pageSize = prefs.pageSize ?? 10;
  const qs = new URLSearchParams({ search, page: String(page), page_size: String(pageSize) });
  const zones = useApi<Page<Zone>>(`/hosted-zones?${qs}`);
  const total = zones.data?.total ?? 0;
  const zone = selected[0];

  const columns = COLUMNS.map((c) =>
    c.id === 'name'
      ? {
          ...c,
          cell: (z: Zone) => (
            <Link href={`${ROOT}/hostedzones/${z.id}`} onFollow={follow}>
              {displayName(z.name)}
            </Link>
          ),
        }
      : c,
  );

  return (
    <Shell breadcrumbs={[{ text: 'Hosted zones', href: `${ROOT}/hostedzones` }]} contentType="table">
      <Table
        variant="full-page"
        stickyHeader
        trackBy="id"
        items={zones.data?.items ?? []}
        loading={zones.loading && !zones.data}
        loadingText="Loading hosted zones"
        columnDefinitions={columns}
        columnDisplay={prefs.contentDisplay}
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={(e) => setSelected(e.detail.selectedItems)}
        ariaLabels={{
          selectionGroupLabel: 'Hosted zone selection',
          itemSelectionLabel: (_, z) => displayName(z.name),
          allItemsSelectionLabel: () => 'Select all hosted zones',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={zones.data ? `(${total})` : undefined}
            description="A hosted zone is a container for records that define how to route traffic for a domain and its subdomains."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!zone} onClick={() => router.push(`${ROOT}/hostedzones/${zone.id}`)}>
                  View details
                </Button>
                <Button disabled={!zone} onClick={() => router.push(`${ROOT}/hostedzones/${zone.id}/edit`)}>
                  Edit
                </Button>
                <Button disabled={!zone} onClick={() => setDeleting(true)}>
                  Delete
                </Button>
                <Button variant="primary" onClick={() => router.push(`${ROOT}/hostedzones/create`)}>
                  Create hosted zone
                </Button>
              </SpaceBetween>
            }
          >
            Hosted zones
          </Header>
        }
        filter={
          <TextFilter
            ref={filterRef}
            filteringText={filterText}
            filteringPlaceholder="Filter hosted zones by property or value"
            filteringAriaLabel="Filter hosted zones"
            countText={search ? `${total} ${total === 1 ? 'match' : 'matches'}` : undefined}
            onChange={(e) => {
              setFilterText(e.detail.filteringText);
              setPage(1);
            }}
          />
        }
        pagination={
          <Pagination
            currentPageIndex={page}
            pagesCount={Math.max(1, Math.ceil(total / pageSize))}
            onChange={(e) => setPage(e.detail.currentPageIndex)}
          />
        }
        preferences={
          <CollectionPreferences
            title="Preferences"
            confirmLabel="Confirm"
            cancelLabel="Cancel"
            preferences={prefs}
            onConfirm={(e) => {
              setPrefs(e.detail);
              setPage(1);
            }}
            pageSizePreference={{
              title: 'Page size',
              options: [10, 25, 50, 100].map((n) => ({ value: n, label: `${n} hosted zones` })),
            }}
            contentDisplayPreference={{
              title: 'Select visible columns',
              options: COLUMNS.map((c) => ({ id: c.id!, label: String(c.header), alwaysVisible: c.id === 'name' })),
            }}
          />
        }
        empty={
          <Box textAlign="center" color="inherit" padding="l">
            <SpaceBetween size="xs">
              <b>{search ? 'No matches' : 'No hosted zones'}</b>
              <Box variant="p" color="inherit">
                {search ? 'No hosted zones match the filter.' : "You don't have any hosted zones."}
              </Box>
              {search ? (
                <Button onClick={() => setFilterText('')}>Clear filter</Button>
              ) : (
                <Button onClick={() => router.push(`${ROOT}/hostedzones/create`)}>Create hosted zone</Button>
              )}
            </SpaceBetween>
          </Box>
        }
      />
      {deleting && zone && (
        <DeleteZoneModal
          zone={zone}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            setSelected([]);
            zones.reload();
          }}
        />
      )}
    </Shell>
  );
}
