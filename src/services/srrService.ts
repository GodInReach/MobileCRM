import {
  SrrRecord,
  SrrMetrics,
  SrrStatus,
  ApprovalDecisionPayload,
  ContainerDetail,
  TariffRate,
  TariffCost,
} from '../types';
import { API_BASE_URL } from './api';

export interface SrrQueryParams {
  tenantId: string;
  geoLocationId: number;
  token?: string | null;
  userPrincipalId?: number;
  agentId?: number;
  statusFilter?: number;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface SrrViewParams extends SrrQueryParams {
  srrId: string | number;
}

export interface SrrUpdateParams {
  srrId: string | number;
  tenantId: string;
  geoLocationId: number;
  modifiedBy: number;
  token?: string | null;
  payload: ApprovalDecisionPayload;
}

export interface SrrDashboardResult {
  metrics: SrrMetrics;
  records: SrrRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SrrUpdateResponse {
  status: boolean;
  message: string;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MONTH_INDEX: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function parseDateParts(raw?: string | null): { year: number; month: number; day: number } | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === '-') return null;

  // YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const check = new Date(year, month, day);
    if (check.getFullYear() === year && check.getMonth() === month && check.getDate() === day) {
      return { year, month, day };
    }
    return null;
  }

  // DD-MMM-YYYY (e.g., 30-Dec-2026)
  const dmyTextMatch = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(trimmed);
  if (dmyTextMatch) {
    const day = Number(dmyTextMatch[1]);
    const month = MONTH_INDEX[dmyTextMatch[2].toLowerCase()];
    const year = Number(dmyTextMatch[3]);
    if (month !== undefined) {
      const check = new Date(year, month, day);
      if (check.getFullYear() === year && check.getMonth() === month && check.getDate() === day) {
        return { year, month, day };
      }
    }
    return null;
  }

  // DD/MM/YYYY
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]) - 1;
    const year = Number(slashMatch[3]);
    const check = new Date(year, month, day);
    if (check.getFullYear() === year && check.getMonth() === month && check.getDate() === day) {
      return { year, month, day };
    }
    return null;
  }

  const fallback = new Date(trimmed);
  if (Number.isNaN(fallback.getTime())) return null;
  return {
    year: fallback.getFullYear(),
    month: fallback.getMonth(),
    day: fallback.getDate(),
  };
}

function mapStatusId(statusId?: number | null): SrrStatus {
  switch (statusId) {
    case 1:
      return 'Approved';
    case 2:
      return 'Rejected';
    case 3:
      return 'Requoted';
    default:
      return 'Pending';
  }
}

export function formatDisplayDate(raw?: string | null): string {
  const parts = parseDateParts(raw);
  if (!parts) {
    const trimmed = raw ? String(raw).trim() : '';
    return trimmed && trimmed !== '-' ? trimmed : '-';
  }
  const day = String(parts.day).padStart(2, '0');
  const month = MONTHS[parts.month];
  return `${day}-${month}-${parts.year}`;
}

export function formatSlashDate(raw?: string | null): string {
  const parts = parseDateParts(raw);
  if (!parts) {
    const trimmed = raw ? String(raw).trim() : '';
    return trimmed && trimmed !== '-' ? trimmed : '-';
  }
  const day = String(parts.day).padStart(2, '0');
  const month = String(parts.month + 1).padStart(2, '0');
  return `${day}/${month}/${parts.year}`;
}

export function formatApiDate(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === '-') return undefined;
  const parts = parseDateParts(trimmed);
  if (!parts) return trimmed;
  const yyyy = parts.year;
  const mm = String(parts.month + 1).padStart(2, '0');
  const dd = String(parts.day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function validateRequoteValidityDate(
  raw?: string | null,
  referenceDate: Date = new Date(),
): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = raw ? String(raw).trim() : '';
  if (!trimmed || trimmed === '-') {
    return { valid: false, error: 'Please enter a validity date for requoting the SRR.' };
  }
  const parts = parseDateParts(trimmed);
  if (!parts) {
    return {
      valid: false,
      error: 'Invalid validity date format. Use DD-MMM-YYYY or YYYY-MM-DD.',
    };
  }
  const target = new Date(parts.year, parts.month, parts.day);
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { valid: false, error: 'Validity date cannot be in the past.' };
  }
  if (diffDays > 15) {
    return { valid: false, error: 'Validity date must be within 15 days from today.' };
  }
  const normalized = `${parts.year}-${String(parts.month + 1).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
  return { valid: true, normalized };
}

function buildHeaders(token?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function buildQueryString(
  params: Record<string, string | number | undefined | null>,
  allowEmptyKeys: string[] = [],
): string {
  const entries = Object.entries(params).filter(
    ([k, val]) =>
      val !== undefined &&
      val !== null &&
      (val !== '' || allowEmptyKeys.includes(k)),
  );
  if (entries.length === 0) {
    return '';
  }
  return (
    '?' +
    entries
      .map(
        ([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`,
      )
      .join('&')
  );
}

const REQUEST_TIMEOUT_MS = 15000;

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, options);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw new Error(
      'Unable to reach the server. Please check your internet connection.',
    );
  } finally {
    clearTimeout(timer);
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  if (response.status === 401) {
    return 'Session expired or unauthorized. Please sign in again.';
  }
  if (response.status === 403) {
    return 'You do not have permission to perform this action.';
  }
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string') {
      return data.detail;
    }
    if (typeof data?.error === 'string') {
      return data.error;
    }
    if (typeof data?.message === 'string') {
      return data.message;
    }
    if (typeof data?.Message === 'string') {
      return data.Message;
    }
  } catch {
    // ignore JSON parse failure
  }
  return `Request failed (HTTP ${response.status}).`;
}

function formatPort(code?: string | null, name?: string | null): string {
  const c = code ? String(code).trim() : '';
  const n = name ? String(name).trim() : '';
  if (c && n) {
    return `${c} - ${n}`;
  }
  return c || n || '-';
}

function formatDays(val?: number | string | null): string {
  if (val === undefined || val === null || val === '') {
    return '-';
  }
  return `${val} days`;
}

function mapListItemToRecord(item: Record<string, any>): SrrRecord {
  return {
    id: String(item.Id ?? item.id ?? ''),
    srrNo: String(item.SRRNumber ?? item.srrNumber ?? ''),
    validity: formatDisplayDate(item.ValidityTill ?? item.validityTill),
    serviceType: String(item.ServiceType ?? item.serviceType ?? '-'),
    customer: String(item.BookingPartyName ?? item.bookingPartyName ?? '-'),
    principal: String(item.PrincipalName ?? item.principalName ?? '-'),
    salesPic:
      item.SalesPicName || item.salesPicName
        ? String(item.SalesPicName ?? item.salesPicName)
        : '-',
    remarks: String(item.ApprovalRemarks ?? item.Remarks ?? item.remarks ?? ''),
    pol: formatPort(item.PortOfLoading, item.PortOfLoadingName),
    pod: formatPort(item.PortOfDischarge, item.PortOfDischargeName),
    por: formatPort(item.PlaceOfReceipt, item.PlaceOfReceiptName),
    fpod: formatPort(item.FinalDestination, item.FinalDestinationName),
    status: mapStatusId(item.StatusId),
    approvedBy: item.ApprovedBy ? String(item.ApprovedBy) : '-',
    approvedDate: formatSlashDate(
      item.ApprovedDateTime ?? item.ApprovedDate ?? item.ModifiedDate,
    ),
    freeDays: {
      detentionExport: formatDays(item.DetentionExport ?? item.CombinedExport),
      demurrageExport: formatDays(item.DemmurageExport ?? item.CombinedExport),
      detentionImport: formatDays(item.DetentionImport ?? item.CombinedImport),
      demurrageImport: formatDays(item.DemmurageImport ?? item.CombinedImport),
    },
    containerDetails: [],
    tariffRates: [],
    tariffCosts: [],
  };
}

export const srrService = {
  /**
   * Fetch SRR Approval dashboard metrics and list from GET /api/srrApproval/dashboard/{tenantId}/{geoLocationId}
   */
  async getDashboard({
    tenantId,
    geoLocationId,
    token,
    userPrincipalId,
    agentId,
    statusFilter,
    search,
    page = 1,
    pageSize = 200,
  }: SrrQueryParams): Promise<SrrDashboardResult> {
    const qs = buildQueryString({
      userPrincipalId,
      agentId,
      statusFilter,
      search,
      page,
      pageSize,
    });
    const url = `${API_BASE_URL}/api/srrApproval/dashboard/${encodeURIComponent(
      tenantId,
    )}/${geoLocationId}${qs}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: buildHeaders(token),
      });
    } catch {
      throw new Error(
        'Unable to reach the server. Please check your internet connection.',
      );
    }

    if (!response.ok) {
      throw new Error(await parseErrorMessage(response));
    }

    const data = await response.json();
    const dash = data?.dashboard || {};
    const rawList = Array.isArray(data?.list) ? data.list : [];

    const pending = Number(dash.Pending ?? 0);
    const approved = Number(dash.Approved ?? 0);
    const rejected = Number(dash.Rejected ?? 0);
    const requoted = Number(dash.Requoted ?? 0);

    const metrics: SrrMetrics = {
      pending,
      approved,
      rejected,
      requoted,
      total: pending + approved + rejected + requoted,
    };

    const records: SrrRecord[] = rawList.map(mapListItemToRecord);
    const total = Number(data?.total ?? records.length);
    const resolvedPage = Number(data?.page ?? page);
    const resolvedPageSize = Number(data?.pageSize ?? pageSize);

    return {
      metrics,
      records,
      total,
      page: resolvedPage,
      pageSize: resolvedPageSize,
    };
  },

  /**
   * Fetch full SRR Approval detail view from GET /api/srrApproval/view/{tenantId}/{srrId}/{geoLocationId}
   */
  async getApprovalView({
    srrId,
    tenantId,
    geoLocationId,
    token,
    userPrincipalId,
    agentId,
  }: SrrViewParams): Promise<SrrRecord> {
    const qs = buildQueryString({ userPrincipalId, agentId });
    const url = `${API_BASE_URL}/api/srrApproval/view/${encodeURIComponent(
      tenantId,
    )}/${srrId}/${geoLocationId}${qs}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: buildHeaders(token),
      });
    } catch {
      throw new Error(
        'Unable to reach the server. Please check your internet connection.',
      );
    }

    if (!response.ok) {
      throw new Error(await parseErrorMessage(response));
    }

    const data = await response.json();
    const header = data?.srrHeader || {};

    const containerDetails: ContainerDetail[] = Array.isArray(data?.containerDetails)
      ? data.containerDetails.map((c: any, idx: number) => ({
          id: String(c.Id ?? `cnt-${idx}`),
          containerType: String(c.ContainerType ?? '-'),
          quantity: Number(c.Quantity ?? 0),
          commodity: String(c.Commodity ?? c.CommodityName ?? '-'),
        }))
      : [];

    const tariffRates: TariffRate[] = Array.isArray(data?.tariffRates)
      ? data.tariffRates.map((r: any, idx: number) => ({
          id: String(r.Id ?? `tr-${idx}`),
          charge: String(r.ChargeCode ?? r.Charge ?? '-'),
          container: String(r.ContainerType ?? r.Container ?? '-'),
          qty: Number(r.Quantity ?? r.Qty ?? 0),
          paymentTerm: String(r.PaymentTermName ?? r.PaymentTerm ?? '-'),
          unitRate: r.ChargePerUnit !== undefined ? Number(r.ChargePerUnit) : undefined,
          manifestRate: Number(r.ManifestRate ?? 0),
          customerRate: Number(r.CustomerRate ?? 0),
          currency: String(r.Currency ?? '-'),
        }))
      : [];

    const tariffCosts: TariffCost[] = Array.isArray(data?.tariffCosts)
      ? data.tariffCosts.map((c: any, idx: number) => ({
          id: String(c.Id ?? `tc-${idx}`),
          charge: String(c.ChargeCode ?? c.Charge ?? '-'),
          container: String(c.ContainerType ?? c.Container ?? '-'),
          qty: Number(c.Quantity ?? c.Qty ?? 0),
          paymentTerm: String(c.PaymentTermName ?? c.PaymentTerm ?? '-'),
          unitRate: c.ChargePerUnit !== undefined ? Number(c.ChargePerUnit) : undefined,
          manifestRate: Number(c.ManifestRate ?? 0),
          principalRate: Number(c.Amount ?? c.PrincipalRate ?? 0),
          amountSelling:
            c.AmountSelling !== undefined ? Number(c.AmountSelling) : undefined,
          currency: String(c.Currency ?? '-'),
        }))
      : [];

    const base = mapListItemToRecord(header);
    return {
      ...base,
      id: String(header.Id ?? srrId),
      containerDetails,
      tariffRates,
      tariffCosts,
    };
  },

  /**
   * Commit SRR decision (Approve / Reject / Requote) to PUT /api/srrApproval/update
   */
  async updateDecision({
    srrId,
    tenantId,
    geoLocationId,
    modifiedBy,
    token,
    payload,
  }: SrrUpdateParams): Promise<SrrUpdateResponse> {
    const actionMap: Record<ApprovalDecisionPayload['decision'], 'A' | 'R' | 'Q'> = {
      Approve: 'A',
      Reject: 'R',
      Requote: 'Q',
    };

    const action = actionMap[payload.decision];
    const validityTill = formatApiDate(payload.validityDate);

    const qs = buildQueryString(
      {
        srrId: Number(srrId),
        action,
        approvalRemarks: payload.remarks?.trim() || '',
        modifiedBy,
        tenantId,
        geoLocationId,
        validityTill,
      },
      ['approvalRemarks'],
    );

    const url = `${API_BASE_URL}/api/srrApproval/update${qs}`;

    const response = await fetchWithTimeout(url, {
      method: 'PUT',
      headers: buildHeaders(token),
    });

    if (!response.ok) {
      throw new Error(await parseErrorMessage(response));
    }

    const res = await response.json();
    const ok = Boolean(res?.status ?? res?.Status ?? true);
    const message = String(
      res?.message ?? res?.Message ?? 'SRR status updated successfully.',
    );

    if (!ok) {
      throw new Error(message);
    }

    return { status: ok, message };
  },
};
