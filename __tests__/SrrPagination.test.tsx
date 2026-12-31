import 'react-native';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { SsrApprovalScreen } from '../src/screens/dashboard/SsrApprovalScreen';
import { SrrRecordsTable } from '../src/screens/dashboard/srr/SrrRecordsTable';

jest.mock('../src/context/AuthContext', () => {
  const actual = jest.requireActual('../src/context/AuthContext');
  return {
    ...actual,
    useAuth: () => ({
      user: {
        id: '14',
        name: 'Giridharan',
        email: 'giridharan@greenglobal.com',
        location: 'THAILAND',
        branch: 'THAILAND',
        tenantId: 'tenant-123',
        geoLocationId: 1,
        role: 'user',
      },
      token: 'mock-jwt-token',
      isLoggedIn: true,
      isLoading: false,
      error: null,
      login: jest.fn(),
      logout: jest.fn(),
      clearError: jest.fn(),
    }),
  };
});

function makeBackendList(start: number, count: number, statusId = 1) {
  return Array.from({ length: count }, (_, idx) => ({
    Id: start + idx,
    SRRNumber: `SRR-REC-${start + idx}`,
    PrincipalName: 'MAP ORIENT LINE',
    ServiceType: 'FCL',
    StatusId: statusId,
    ApprovedBy: 'Vizoroz',
    ApprovedDateTime: '2026-09-16T00:00:00Z',
  }));
}

function getAllText(root: ReactTestRenderer.ReactTestInstance): string {
  return root
    .findAllByType('Text' as any)
    .map(t =>
      Array.isArray(t.props.children)
        ? t.props.children.join('')
        : String(t.props.children ?? ''),
    )
    .join(' ');
}

describe('SrrApprovalScreen Pagination', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = jest.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('displays 10 records per page, dynamic page/total info, and disables Previous on first page', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        dashboard: { Pending: 2, Approved: 23, Rejected: 0, Requoted: 0 },
        list: makeBackendList(1, 10),
        total: 25,
        page: 1,
        pageSize: 10,
      }),
    });

    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(<SsrApprovalScreen />);
    });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/srrApproval/dashboard/tenant-123/1?page=1&pageSize=10'),
      expect.objectContaining({ method: 'GET' }),
    );

    const table = tree!.root.findByType(SrrRecordsTable);
    expect(table).toBeDefined();
    const rowIds = new Set(
      table
        .findAll(
          node =>
            typeof node.props?.testID === 'string' &&
            node.props.testID.startsWith('srr-record-'),
        )
        .map(node => node.props.testID),
    );
    expect(rowIds.size).toBe(10);

    // Table shows expected headers without a separate Actions column
    const tableText = getAllText(table);
    expect(tableText).toContain('SRR No');
    expect(tableText).toContain('Principal');
    expect(tableText).toContain('Sales PIC');
    expect(tableText).toContain('Service Type');
    expect(tableText).toContain('Status');
    expect(tableText).toContain('Approved By');
    expect(tableText).toContain('Approved Date');
    expect(tableText).not.toContain('Actions');

    // Horizontal scrolling enabled
    const hScroll = tree!.root.findByProps({
      testID: 'srr-table-horizontal-scroll',
    });
    expect(hScroll.props.horizontal).toBe(true);

    const pageInfo = tree!.root.findByProps({ testID: 'srr-pagination-info' });
    const pageCount = tree!.root.findByProps({ testID: 'srr-pagination-count' });
    expect(getAllText(pageInfo)).toBe('Page 1 of 3');
    expect(getAllText(pageCount)).toBe('25 records');

    const prevBtn = tree!.root.findByProps({ testID: 'srr-pagination-prev' });
    const nextBtn = tree!.root.findByProps({ testID: 'srr-pagination-next' });
    expect(prevBtn.props.disabled).toBe(true);
    expect(nextBtn.props.disabled).toBe(false);
  });

  it('navigates Next and Previous, disables Next on last page, and resets to page 1 on filter change', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        dashboard: { Pending: 2, Approved: 13, Rejected: 0, Requoted: 0 },
        list: makeBackendList(1, 10),
        total: 15,
        page: 1,
        pageSize: 10,
      }),
    });

    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(<SsrApprovalScreen />);
    });

    // Click Next -> Page 2 of 2 (last page)
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        dashboard: { Pending: 2, Approved: 13, Rejected: 0, Requoted: 0 },
        list: makeBackendList(11, 5),
        total: 15,
        page: 2,
        pageSize: 10,
      }),
    });

    const nextBtn = tree!.root.findByProps({ testID: 'srr-pagination-next' });
    await act(async () => {
      nextBtn.props.onPress();
    });

    expect(globalThis.fetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/api/srrApproval/dashboard/tenant-123/1?page=2&pageSize=10'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(
      getAllText(tree!.root.findByProps({ testID: 'srr-pagination-info' })),
    ).toBe('Page 2 of 2');
    expect(
      tree!.root.findByProps({ testID: 'srr-pagination-prev' }).props.disabled,
    ).toBe(false);
    expect(
      tree!.root.findByProps({ testID: 'srr-pagination-next' }).props.disabled,
    ).toBe(true);

    // Selecting Pending filter resets to page 1 with statusFilter=0
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        dashboard: { Pending: 2, Approved: 13, Rejected: 0, Requoted: 0 },
        list: makeBackendList(100, 2, 0),
        total: 2,
        page: 1,
        pageSize: 10,
      }),
    });

    const pendingCard = tree!.root.findByProps({ testID: 'metric-card-pending' });
    await act(async () => {
      pendingCard.props.onPress();
    });

    expect(globalThis.fetch).toHaveBeenLastCalledWith(
      expect.stringContaining(
        '/api/srrApproval/dashboard/tenant-123/1?statusFilter=0&page=1&pageSize=10',
      ),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(
      getAllText(tree!.root.findByProps({ testID: 'srr-pagination-info' })),
    ).toBe('Page 1 of 1');
    expect(
      getAllText(tree!.root.findByProps({ testID: 'srr-pagination-count' })),
    ).toBe('2 records');
  });

  it('changes rows per page via selector and resets to page 1', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        dashboard: { Pending: 0, Approved: 25, Rejected: 0, Requoted: 0 },
        list: makeBackendList(1, 10),
        total: 25,
        page: 1,
        pageSize: 10,
      }),
    });

    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(<SsrApprovalScreen />);
    });

    // Open rows-per-page picker
    await act(async () => {
      tree!.root.findByProps({ testID: 'srr-page-size-trigger' }).props.onPress();
    });

    // Choose 20 rows per page
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        dashboard: { Pending: 0, Approved: 25, Rejected: 0, Requoted: 0 },
        list: makeBackendList(1, 20),
        total: 25,
        page: 1,
        pageSize: 20,
      }),
    });

    await act(async () => {
      tree!.root
        .findByProps({ testID: 'srr-page-size-option-20' })
        .props.onPress();
    });

    expect(globalThis.fetch).toHaveBeenLastCalledWith(
      expect.stringContaining(
        '/api/srrApproval/dashboard/tenant-123/1?page=1&pageSize=20',
      ),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(
      getAllText(tree!.root.findByProps({ testID: 'srr-pagination-info' })),
    ).toBe('Page 1 of 2');
    expect(
      getAllText(tree!.root.findByProps({ testID: 'srr-page-size-trigger' })),
    ).toBe('20');
  });

  it('toggles sticky SRR No column when button near filter icon is pressed', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        dashboard: { Pending: 0, Approved: 2, Rejected: 0, Requoted: 0 },
        list: makeBackendList(1, 2),
        total: 2,
        page: 1,
        pageSize: 10,
      }),
    });

    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(<SsrApprovalScreen />);
    });

    expect(
      tree!.root.findAllByProps({ testID: 'srr-sticky-column' }),
    ).toHaveLength(0);

    await act(async () => {
      tree!.root.findByProps({ testID: 'srr-sticky-srr-toggle' }).props.onPress();
    });

    expect(
      tree!.root.findByProps({ testID: 'srr-sticky-column' }),
    ).toBeDefined();

    await act(async () => {
      tree!.root.findByProps({ testID: 'srr-sticky-srr-toggle' }).props.onPress();
    });

    expect(
      tree!.root.findAllByProps({ testID: 'srr-sticky-column' }),
    ).toHaveLength(0);
  });

  it('sorts ascending on column header press and reverses on second press', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        dashboard: { Pending: 0, Approved: 2, Rejected: 0, Requoted: 0 },
        list: [
          {
            Id: 1,
            SRRNumber: 'SRR-B',
            PrincipalName: 'ZEBRA LINE',
            ServiceType: 'FCL',
            StatusId: 1,
            ApprovedBy: 'Vizoroz',
            ApprovedDateTime: '2026-09-25T00:00:00Z',
          },
          {
            Id: 2,
            SRRNumber: 'SRR-A',
            PrincipalName: 'ALPHA LINE',
            ServiceType: 'FCL',
            StatusId: 1,
            ApprovedBy: 'Archana',
            ApprovedDateTime: '2026-08-13T00:00:00Z',
          },
        ],
        total: 2,
        page: 1,
        pageSize: 10,
      }),
    });

    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(<SsrApprovalScreen />);
    });

    // Sort by Principal ascending -> ALPHA before ZEBRA
    await act(async () => {
      tree!.root.findByProps({ testID: 'srr-sort-principal' }).props.onPress();
    });
    let tableText = getAllText(tree!.root.findByType(SrrRecordsTable));
    expect(tableText).toContain('Principal ▲');
    expect(tableText.indexOf('ALPHA LINE')).toBeLessThan(
      tableText.indexOf('ZEBRA LINE'),
    );

    // Press again -> descending -> ZEBRA before ALPHA
    await act(async () => {
      tree!.root.findByProps({ testID: 'srr-sort-principal' }).props.onPress();
    });
    tableText = getAllText(tree!.root.findByType(SrrRecordsTable));
    expect(tableText).toContain('Principal ▼');
    expect(tableText.indexOf('ZEBRA LINE')).toBeLessThan(
      tableText.indexOf('ALPHA LINE'),
    );
  });
});
