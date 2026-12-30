import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import {
  srrService,
  formatDisplayDate,
  formatApiDate,
  formatSlashDate,
  validateRequoteValidityDate,
} from '../src/services/srrService';
import { SrrDetailModal } from '../src/screens/dashboard/srr/SrrDetailModal';
import { SrrRecord } from '../src/types';

jest.mock('../src/hooks/useAppInsets', () => ({
  useAppInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/hooks/useIsLandscapeOrWide', () => ({
  useIsLandscapeOrWide: () => false,
}));

const baseRecord: SrrRecord = {
  id: '999',
  srrNo: 'SRR-TEST-999',
  validity: '30-Dec-2026',
  serviceType: 'FCL',
  customer: 'Test Customer',
  principal: 'Test Principal',
  salesPic: 'Test PIC',
  remarks: 'Previous remark',
  pol: 'INNSA',
  pod: 'AEJEA',
  por: '-',
  fpod: '-',
  status: 'Rejected',
  approvedBy: '-',
  approvedDate: '-',
  freeDays: {
    detentionExport: '7 days',
    demurrageExport: '7 days',
    detentionImport: '7 days',
    demurrageImport: '7 days',
  },
  containerDetails: [],
  tariffRates: [],
  tariffCosts: [],
};

describe('SRR Audit Regression Suite', () => {
  beforeEach(() => {
    globalThis.fetch = jest.fn();
  });

  it('includes approvalRemarks="" in PUT /api/srrApproval/update when remarks are empty', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: true, message: 'SRR status updated successfully' }),
    });

    await srrService.updateDecision({
      srrId: 1052,
      tenantId: 'GGT',
      geoLocationId: 1,
      modifiedBy: 42,
      token: 'tok-123',
      payload: { decision: 'Approve', remarks: '' },
    });

    const calledUrl = (globalThis.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('approvalRemarks=');
    expect(calledUrl).toContain('action=A');
  });

  it('validates requote validity date within 15 days and rejects past or >15d dates', () => {
    const ref = new Date(2026, 11, 30); // Dec 30, 2026
    expect(validateRequoteValidityDate('', ref).valid).toBe(false);
    expect(validateRequoteValidityDate('invalid-date', ref).valid).toBe(false);
    expect(validateRequoteValidityDate('29-Dec-2026', ref).valid).toBe(false);
    expect(validateRequoteValidityDate('20-Jan-2027', ref).valid).toBe(false);

    const ok = validateRequoteValidityDate('05-Jan-2027', ref);
    expect(ok.valid).toBe(true);
    expect(ok.normalized).toBe('2027-01-05');
  });

  it('formats dates deterministically without UTC day shift', () => {
    expect(formatDisplayDate('2026-12-30T00:00:00')).toBe('30-Dec-2026');
    expect(formatSlashDate('2026-12-30T00:00:00')).toBe('30/12/2026');
    expect(formatApiDate('30-Dec-2026')).toBe('2026-12-30');
  });

  it('surfaces explicit session expired message on 401', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ detail: 'Unauthorized' }),
    });

    await expect(
      srrService.getDashboard({ tenantId: 'GGT', geoLocationId: 1, token: 'expired' }),
    ).rejects.toThrow('Session expired or unauthorized');
  });

  it('disables Reject button when SRR is already Rejected', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <SrrDetailModal
          visible
          record={baseRecord}
          onClose={jest.fn()}
          onDecision={jest.fn()}
        />,
      );
    });

    const rejectBtn = tree!.root.findByProps({ testID: 'btn-reject' });
    expect(rejectBtn.props.disabled).toBe(true);
  });
});
