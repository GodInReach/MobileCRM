import 'react-native';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { SsrApprovalScreen } from '../src/screens/dashboard/SsrApprovalScreen';
import { SrrRecordCard } from '../src/screens/dashboard/srr/SrrRecordCard';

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

    const cards = tree!.root.findAllByType(SrrRecordCard);
    expect(cards.length).toBe(10);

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
});
