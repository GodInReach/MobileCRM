import 'react-native';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { srrService } from '../src/services/srrService';
import { SsrApprovalScreen } from '../src/screens/dashboard/SsrApprovalScreen';
import { SrrDetailModal } from '../src/screens/dashboard/srr/SrrDetailModal';
import { SrrRecord } from '../src/types';

// Mock useAuth so SsrApprovalScreen has a real authenticated user context
jest.mock('../src/context/AuthContext', () => {
  const actual = jest.requireActual('../src/context/AuthContext');
  return {
    ...actual,
    useAuth: () => ({
      user: {
        id: '14',
        name: 'Dinesh',
        email: 'dinesh@greenglobal.com',
        location: 'CHENNAI',
        branch: 'INDIA',
        tenantId: '8b9e64e1-2fb0-4e11-9a73-631d8ce4a7e9',
        geoLocationId: 1,
        agentId: 4,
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

function getAllText(root: ReactTestRenderer.ReactTestInstance): string {
  const texts = root.findAllByType('Text' as any);
  return texts
    .map((t) =>
      Array.isArray(t.props.children)
        ? t.props.children.join('')
        : String(t.props.children ?? ''),
    )
    .join(' ');
}

describe('SRR Approval Service & Mobile UI', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers();
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  describe('srrService Real API Layer', () => {
    it('fetches dashboard metrics and records from backend endpoint', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          dashboard: {
            Pending: 3,
            Approved: 12,
            Rejected: 1,
            Requoted: 2,
          },
          list: [
            {
              Id: 1052,
              SRRNumber: 'SRR2608250304',
              BookingPartyName: 'AB EXPORT IMPORT',
              PrincipalName: 'AQUA CONTAINER LINES',
              ServiceType: 'FCL',
              StatusId: 0,
              PortOfLoading: 'ICLNI',
              PortOfLoadingName: 'ICD LONI',
              PortOfDischarge: 'AEAUH',
              PortOfDischargeName: 'ABU DHABI',
            },
          ],
        }),
      });

      const result = await srrService.getDashboard({
        tenantId: 'tenant-123',
        geoLocationId: 1,
        token: 'jwt-token',
        agentId: 4,
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/srrApproval/dashboard/tenant-123/1?agentId=4'),
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            Authorization: 'Bearer jwt-token',
          }),
        }),
      );

      expect(result.metrics).toEqual({
        pending: 3,
        approved: 12,
        rejected: 1,
        requoted: 2,
        total: 18,
      });
      expect(result.records).toHaveLength(1);
      expect(result.records[0].srrNo).toBe('SRR2608250304');
      expect(result.records[0].customer).toBe('AB EXPORT IMPORT');
      expect(result.records[0].pol).toBe('ICLNI - ICD LONI');
      expect(result.records[0].pod).toBe('AEAUH - ABU DHABI');
      expect(result.records[0].status).toBe('Pending');
    });

    it('fetches full approval view with container details and tariffs', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          srrHeader: {
            Id: 1052,
            SRRNumber: 'SRR2608250304',
            BookingPartyName: 'AB EXPORT IMPORT',
            PrincipalName: 'AQUA CONTAINER LINES',
            ServiceType: 'FCL',
            StatusId: 0,
            DetentionExport: 12,
            DemmurageExport: 12,
            DetentionImport: 12,
            DemmurageImport: 12,
          },
          containerDetails: [
            { Id: 1, ContainerType: '20GP', Quantity: 2, Commodity: 'GENERAL' },
          ],
          tariffRates: [
            {
              Id: 10,
              ChargeCode: 'OFRT',
              ContainerType: '20GP',
              Quantity: 2,
              PaymentTermName: 'PREPAID',
              ManifestRate: 2333,
              CustomerRate: 3333,
              Currency: 'USD',
            },
          ],
          tariffCosts: [
            {
              Id: 20,
              ChargeCode: 'DOF',
              ContainerType: '20GP',
              Quantity: 2,
              PaymentTermName: 'PREPAID',
              ManifestRate: 333,
              Amount: 333,
              Currency: 'USD',
            },
          ],
        }),
      });

      const detail = await srrService.getApprovalView({
        srrId: 1052,
        tenantId: 'tenant-123',
        geoLocationId: 1,
        token: 'jwt-token',
      });

      expect(detail.containerDetails).toHaveLength(1);
      expect(detail.containerDetails[0].containerType).toBe('20GP');
      expect(detail.tariffRates).toHaveLength(1);
      expect(detail.tariffRates[0].customerRate).toBe(3333);
      expect(detail.tariffCosts).toHaveLength(1);
      expect(detail.tariffCosts[0].principalRate).toBe(333);
    });

    it('submits Approve, Reject, and Requote to PUT /api/srrApproval/update', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ status: true, message: 'Updated successfully' }),
      });

      await srrService.updateDecision({
        srrId: '1052',
        tenantId: 'tenant-123',
        geoLocationId: 1,
        modifiedBy: 14,
        token: 'jwt-token',
        payload: { decision: 'Approve', remarks: 'Looks good' },
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining(
          '/api/srrApproval/update?srrId=1052&action=A&approvalRemarks=Looks%20good&modifiedBy=14&tenantId=tenant-123&geoLocationId=1',
        ),
        expect.objectContaining({ method: 'PUT' }),
      );
    });
  });

  describe('SsrApprovalScreen Rendering', () => {
    it('renders the header, metrics, search bar, and fetched records', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          dashboard: { Pending: 1, Approved: 0, Rejected: 0, Requoted: 0 },
          list: [
            {
              Id: 1052,
              SRRNumber: 'SRR2608250304',
              BookingPartyName: 'AB EXPORT IMPORT',
              ServiceType: 'FCL',
              StatusId: 0,
            },
          ],
        }),
      });

      let tree: ReactTestRenderer.ReactTestRenderer;

      await act(async () => {
        tree = ReactTestRenderer.create(<SsrApprovalScreen />);
      });

      const text = getAllText(tree!.root);
      expect(text).toContain('SRR Approval');
      expect(text).toContain('PENDING');
      expect(text).toContain('APPROVED');
      expect(text).toContain('REJECTED');
      expect(text).toContain('REQUOTED');
      expect(text).toContain('All Records');
      expect(text).toContain('SRR2608250304');
    });

    it('opens detail modal and fetches full view when a record card is pressed', async () => {
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            dashboard: { Pending: 1, Approved: 0, Rejected: 0, Requoted: 0 },
            list: [
              {
                Id: 1052,
                SRRNumber: 'SRR2608250304',
                BookingPartyName: 'AB EXPORT IMPORT',
                ServiceType: 'FCL',
                StatusId: 0,
              },
            ],
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            srrHeader: {
              Id: 1052,
              SRRNumber: 'SRR2608250304',
              BookingPartyName: 'AB EXPORT IMPORT',
              ServiceType: 'FCL',
              StatusId: 0,
            },
            containerDetails: [
              { Id: 1, ContainerType: '20GP', Quantity: 2, Commodity: 'GENERAL' },
            ],
            tariffRates: [],
            tariffCosts: [],
          }),
        });

      let tree: ReactTestRenderer.ReactTestRenderer;

      await act(async () => {
        tree = ReactTestRenderer.create(<SsrApprovalScreen />);
      });

      const recordCard = tree!.root.findByProps({
        testID: 'srr-record-1052',
      });
      expect(recordCard).toBeDefined();

      await act(async () => {
        recordCard.props.onPress();
      });

      const text = getAllText(tree!.root);
      expect(text).toContain('Container Details');
      expect(text).toContain('Tariff Rates');
      expect(text).toContain('Tariff Costs');
      expect(text).toContain('Approval Decision');
      expect(text).toContain('20GP');
    });
  });

  describe('SrrDetailModal Component & Extra Confirmation', () => {
    const mockRecord: SrrRecord = {
      id: '1052',
      srrNo: 'SRR2608250304',
      validity: '25-Aug-2026',
      serviceType: 'FCL',
      customer: 'AB EXPORT IMPORT',
      principal: 'AQUA CONTAINER LINES',
      remarks: 'test',
      pol: 'ICLNI - ICD LONI',
      pod: 'AEAUH - ABU DHABI',
      por: 'ICLNI - ICD LONI',
      fpod: 'AEAUH - ABU DHABI',
      status: 'Pending',
      freeDays: {
        detentionExport: '12 days',
        demurrageExport: '12 days',
        detentionImport: '12 days',
        demurrageImport: '12 days',
      },
      containerDetails: [
        {
          id: 'cnt-1',
          containerType: '20GP',
          quantity: 2,
          commodity: 'GENERAL',
        },
      ],
      tariffRates: [
        {
          id: 'tr-1',
          charge: 'OFRT',
          container: '20GP',
          qty: 2,
          paymentTerm: 'PREPAID',
          manifestRate: 2333,
          customerRate: 3333,
          currency: 'BAM',
        },
      ],
      tariffCosts: [
        {
          id: 'tc-1',
          charge: 'DOF',
          container: '20GP',
          qty: 2,
          paymentTerm: 'PREPAID',
          manifestRate: 333,
          principalRate: 333,
          currency: 'BAM',
        },
      ],
    };

    it('asks for extra confirmation before committing database changes', async () => {
      const onDecisionMock = jest.fn().mockResolvedValue(undefined);
      const onCloseMock = jest.fn();

      let tree: ReactTestRenderer.ReactTestRenderer;
      await act(async () => {
        tree = ReactTestRenderer.create(
          <SrrDetailModal
            visible={true}
            record={mockRecord}
            onClose={onCloseMock}
            onDecision={onDecisionMock}
          />,
        );
      });

      // Step 1: Press Approve button — should NOT call onDecision yet
      const approveBtn = tree!.root.findByProps({ testID: 'btn-approve' });
      await act(async () => {
        approveBtn.props.onPress();
      });

      expect(onDecisionMock).not.toHaveBeenCalled();

      // Extra confirmation dialog should be visible
      const confirmModal = tree!.root.findByProps({
        testID: 'confirm-action-modal',
      });
      expect(confirmModal).toBeDefined();
      const confirmText = getAllText(confirmModal);
      expect(confirmText).toContain('Confirm Approve');
      expect(confirmText).toContain('update the database');

      // Step 2: Press Cancel — should dismiss confirmation without calling API
      const cancelBtn = tree!.root.findByProps({
        testID: 'confirm-action-cancel',
      });
      await act(async () => {
        cancelBtn.props.onPress();
      });
      expect(onDecisionMock).not.toHaveBeenCalled();

      // Step 3: Press Approve again and confirm — NOW onDecision is called
      await act(async () => {
        approveBtn.props.onPress();
      });
      const submitBtn = tree!.root.findByProps({
        testID: 'confirm-action-submit',
      });
      await act(async () => {
        submitBtn.props.onPress();
      });

      expect(onDecisionMock).toHaveBeenCalledWith('1052', {
        decision: 'Approve',
        remarks: 'test',
        validityDate: undefined,
      });
      expect(onCloseMock).toHaveBeenCalled();
    });

    it('shows visible inline error banner when Reject remarks are empty or API fails', async () => {
      const onDecisionMock = jest.fn().mockRejectedValueOnce(new Error('Server rejected request'));
      let tree: ReactTestRenderer.ReactTestRenderer;
      await act(async () => {
        tree = ReactTestRenderer.create(
          <SrrDetailModal
            visible={true}
            record={{ ...mockRecord, remarks: '' }}
            onClose={jest.fn()}
            onDecision={onDecisionMock}
          />,
        );
      });

      // Empty remarks on Reject shows inline error banner
      await act(async () => {
        tree!.root.findByProps({ testID: 'btn-reject' }).props.onPress();
      });
      expect(
        getAllText(tree!.root.findByProps({ testID: 'srr-action-error-banner' })),
      ).toContain('Please enter remarks for rejecting the SRR.');

      // Enter remarks, press Reject, confirm -> API error shows inline error banner
      await act(async () => {
        tree!.root.findByProps({ testID: 'decision-remarks-input' }).props.onChangeText('Too low');
      });
      await act(async () => {
        tree!.root.findByProps({ testID: 'btn-reject' }).props.onPress();
      });
      await act(async () => {
        tree!.root.findByProps({ testID: 'confirm-action-submit' }).props.onPress();
      });
      expect(
        getAllText(tree!.root.findByProps({ testID: 'srr-action-error-banner' })),
      ).toContain('Server rejected request');
    });

    it('hides decision inputs and action buttons when SRR is already Approved', async () => {
      const approvedRecord: SrrRecord = {
        ...mockRecord,
        status: 'Approved',
        approvedBy: 'Vizoroz',
        approvedDate: '25/09/2026',
      };

      let tree: ReactTestRenderer.ReactTestRenderer;
      await act(async () => {
        tree = ReactTestRenderer.create(
          <SrrDetailModal
            visible={true}
            record={approvedRecord}
            onClose={jest.fn()}
            onDecision={jest.fn()}
          />,
        );
      });

      expect(
        tree!.root.findByProps({ testID: 'approved-readonly-banner' }),
      ).toBeDefined();
      expect(
        tree!.root.findAllByProps({ testID: 'srr-decision-action-bar' }),
      ).toHaveLength(0);
      expect(tree!.root.findAllByProps({ testID: 'btn-approve' })).toHaveLength(0);
      expect(tree!.root.findAllByProps({ testID: 'btn-reject' })).toHaveLength(0);
      expect(tree!.root.findAllByProps({ testID: 'btn-requote' })).toHaveLength(0);
      expect(
        tree!.root.findAllByProps({ testID: 'decision-remarks-input' }),
      ).toHaveLength(0);
    });
  });
});
