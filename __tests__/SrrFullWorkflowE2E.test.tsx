import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert } from 'react-native';
import { SsrApprovalScreen } from '../src/screens/dashboard/SsrApprovalScreen';

jest.mock('../src/hooks/useAppInsets', () => ({
  useAppInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/hooks/useIsLandscapeOrWide', () => ({
  useIsLandscapeOrWide: () => false,
}));

jest.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: '42',
      name: 'Test Approver',
      email: 'approver@greenglobal.com',
      location: 'Chennai',
      tenantId: 'GGT',
      geoLocationId: 1,
      agentId: 4,
      agentName: 'EXPORT',
    },
    token: 'mock-jwt-token',
    logout: jest.fn(),
  }),
}));

describe('SRR Approval, Rejection & Requote Full E2E Flow (Mocked Backend)', () => {
  let dbRecords: Array<{
    Id: number;
    SRRNumber: string;
    BookingPartyName: string;
    PrincipalName: string;
    ServiceType: string;
    StatusId: number;
    ApprovalRemarks: string;
    ValidityTill: string;
  }>;

  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const today = new Date();
    const in5Days = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 5);
    const yyyy = in5Days.getFullYear();
    const mm = String(in5Days.getMonth() + 1).padStart(2, '0');
    const dd = String(in5Days.getDate()).padStart(2, '0');
    const validIso = `${yyyy}-${mm}-${dd}T00:00:00`;

    dbRecords = [
      {
        Id: 101,
        SRRNumber: 'SRR-101',
        BookingPartyName: 'Alpha Exports',
        PrincipalName: 'Maersk',
        ServiceType: 'FCL',
        StatusId: 0,
        ApprovalRemarks: '',
        ValidityTill: validIso,
      },
      {
        Id: 102,
        SRRNumber: 'SRR-102',
        BookingPartyName: 'Beta Imports',
        PrincipalName: 'MSC',
        ServiceType: 'FCL',
        StatusId: 0,
        ApprovalRemarks: '',
        ValidityTill: validIso,
      },
      {
        Id: 103,
        SRRNumber: 'SRR-103',
        BookingPartyName: 'Gamma Logistics',
        PrincipalName: 'CMA CGM',
        ServiceType: 'LCL',
        StatusId: 0,
        ApprovalRemarks: '',
        ValidityTill: validIso,
      },
    ];

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/srrApproval/dashboard/')) {
        const dashboard = {
          Pending: dbRecords.filter(r => r.StatusId === 0).length,
          Approved: dbRecords.filter(r => r.StatusId === 1).length,
          Rejected: dbRecords.filter(r => r.StatusId === 2).length,
          Requoted: dbRecords.filter(r => r.StatusId === 3).length,
        };
        return {
          ok: true,
          status: 200,
          json: async () => ({
            dashboard,
            list: dbRecords,
            total: dbRecords.length,
            page: 1,
            pageSize: 10,
          }),
        } as Response;
      }

      if (url.includes('/api/srrApproval/view/')) {
        const match = /\/view\/[^/]+\/(\d+)\//.exec(url);
        const id = match ? Number(match[1]) : 101;
        const found = dbRecords.find(r => r.Id === id) || dbRecords[0];
        return {
          ok: true,
          status: 200,
          json: async () => ({
            srrHeader: found,
            containerDetails: [{ Id: 1, ContainerType: '20GP', Quantity: 2, Commodity: 'GENERAL' }],
            tariffRates: [],
            tariffCosts: [],
          }),
        } as Response;
      }

      if (url.includes('/api/srrApproval/update')) {
        const parsed = new URL(url);
        const srrId = Number(parsed.searchParams.get('srrId'));
        const action = parsed.searchParams.get('action');
        const remarks = parsed.searchParams.get('approvalRemarks') ?? '';
        const validityTill = parsed.searchParams.get('validityTill');
        const rec = dbRecords.find(r => r.Id === srrId);
        if (rec) {
          rec.StatusId = action === 'A' ? 1 : action === 'R' ? 2 : 3;
          rec.ApprovalRemarks = remarks;
          if (validityTill) rec.ValidityTill = `${validityTill}T00:00:00`;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: true, message: 'SRR status updated successfully' }),
        } as Response;
      }

      return { ok: false, status: 404, json: async () => ({ detail: 'Not found' }) } as Response;
    }) as any;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('executes Approve, Reject, and Requote end-to-end and updates dashboard counts', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(<SsrApprovalScreen />);
    });

    // Initial: 3 Pending, 0 Approved, 0 Rejected, 0 Requoted
    expect(dbRecords.filter(r => r.StatusId === 0)).toHaveLength(3);

    // 1. APPROVE SRR-101 without remarks
    await act(async () => {
      tree!.root.findByProps({ testID: 'srr-record-101' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'btn-approve' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'confirm-action-submit' }).props.onPress();
    });
    expect(dbRecords.find(r => r.Id === 101)?.StatusId).toBe(1);

    // 2. REJECT SRR-102: blocked without remarks, succeeds with remarks
    await act(async () => {
      tree!.root.findByProps({ testID: 'srr-record-102' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'btn-reject' }).props.onPress();
    });
    expect(Alert.alert).toHaveBeenCalledWith(
      'Remarks Required',
      expect.any(String),
    );
    await act(async () => {
      tree!.root.findByProps({ testID: 'decision-remarks-input' }).props.onChangeText('Margin too low');
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'btn-reject' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'confirm-action-submit' }).props.onPress();
    });
    expect(dbRecords.find(r => r.Id === 102)?.StatusId).toBe(2);
    expect(dbRecords.find(r => r.Id === 102)?.ApprovalRemarks).toBe('Margin too low');

    // 3. REQUOTE SRR-103: blocked if >15 days, succeeds with valid date within 15 days
    await act(async () => {
      tree!.root.findByProps({ testID: 'srr-record-103' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'decision-validity-input' }).props.onChangeText('2099-01-01');
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'btn-requote' }).props.onPress();
    });
    expect(Alert.alert).toHaveBeenCalledWith(
      'Invalid Validity Date',
      'Validity date must be within 15 days from today.',
    );

    const today = new Date();
    const in3Days = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3);
    const validStr = `${in3Days.getFullYear()}-${String(in3Days.getMonth() + 1).padStart(2, '0')}-${String(in3Days.getDate()).padStart(2, '0')}`;
    await act(async () => {
      tree!.root.findByProps({ testID: 'decision-validity-input' }).props.onChangeText(validStr);
      tree!.root.findByProps({ testID: 'decision-remarks-input' }).props.onChangeText('Revised validity');
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'btn-requote' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'confirm-action-submit' }).props.onPress();
    });
    expect(dbRecords.find(r => r.Id === 103)?.StatusId).toBe(3);

    // Final counts in stateful backend: 0 Pending, 1 Approved, 1 Rejected, 1 Requoted
    expect(dbRecords.filter(r => r.StatusId === 0)).toHaveLength(0);
    expect(dbRecords.filter(r => r.StatusId === 1)).toHaveLength(1);
    expect(dbRecords.filter(r => r.StatusId === 2)).toHaveLength(1);
    expect(dbRecords.filter(r => r.StatusId === 3)).toHaveLength(1);
  });
});
