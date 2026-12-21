export interface GeoLocationOption {
  id: number;
  name: string;
  code?: string;
  countryName?: string;
}

export interface AgentOption {
  id: number;
  name: string;
  code?: string;
  isActive?: boolean;
}

export interface FeatureRoleAccessItem {
  FeatureId: number;
  FeatureKey: string;
  FeatureName: string;
  Description?: string | null;
  ModuleCode?: string | null;
  FeatureIsActive: boolean;
  RoleId: number;
  RoleName?: string | null;
  IsEnabled: boolean;
  AccessId?: number | null;
  [key: string]: unknown;
}

export interface ActiveAgentItem {
  Id: number;
  Code?: string | null;
  Description?: string | null;
  CountryId?: number | null;
  StateId?: number | null;
  CityId?: number | null;
  PinCode?: number | string | null;
  TelePhone?: number | string | null;
  Email?: string | null;
  IsActive: boolean;
  [key: string]: unknown;
}

export interface User {
  id?: string;
  name: string;
  email: string;
  location: string;
  branch: string;
  avatar?: any;
  token?: string;
  refreshToken?: string;
  tenantId?: string;
  geoLocationId?: number;
  geoLocationIds?: number[];
  geoLocationCountryMap?: string;
  agentId?: number;
  agentName?: string;
  agentCode?: string;
  agentIds?: number[];
  authorizedAgentIds?: number[];
  locationAgentMap?: string;
  role?: string;
  roleId?: number;
  username?: string;
}

export interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoggedIn: boolean;
  isInitializing?: boolean;
  isLoading: boolean;
  error: string | null;
  featureRoleAccess?: FeatureRoleAccessItem[];
  activeAgents?: ActiveAgentItem[];
  login: (
    email: string,
    password: string,
    rememberMe?: boolean,
  ) => Promise<boolean>;
  logout: () => void;
  clearError: () => void;
  setActiveGeoLocation?: (
    geoLocationId: number,
    locationOption?: GeoLocationOption | string,
    agentOption?: AgentOption,
  ) => boolean;
}

export type DashboardRoute = 'Home' | 'SSR Approval';

export type SrrStatus = 'Pending' | 'Approved' | 'Rejected' | 'Requoted';

export interface FreeDays {
  detentionExport: string;
  demurrageExport: string;
  detentionImport: string;
  demurrageImport: string;
}

export interface ContainerDetail {
  id: string;
  containerType: string;
  quantity: number;
  commodity: string;
}

export interface TariffRate {
  id: string;
  charge: string;
  container: string;
  qty: number;
  paymentTerm: string;
  unitRate?: number;
  manifestRate: number;
  customerRate: number;
  currency: string;
}

export interface TariffCost {
  id: string;
  charge: string;
  container: string;
  qty: number;
  paymentTerm: string;
  unitRate?: number;
  manifestRate: number;
  principalRate: number;
  amountSelling?: number;
  currency: string;
}

export interface SrrRecord {
  id: string;
  srrNo: string;
  validity: string;
  serviceType: string;
  customer: string;
  principal: string;
  salesPic?: string;
  remarks: string;
  pol: string; // Port of Loading
  pod: string; // Port of Discharge
  por: string; // Place of Receipt
  fpod: string; // Final Place of Delivery
  status: SrrStatus;
  approvedBy?: string;
  approvedDate?: string;
  freeDays: FreeDays;
  containerDetails: ContainerDetail[];
  tariffRates: TariffRate[];
  tariffCosts: TariffCost[];
}

export interface ApprovalDecisionPayload {
  decision: 'Approve' | 'Reject' | 'Requote';
  remarks?: string;
  validityDate?: string;
}

export interface SrrMetrics {
  pending: number;
  approved: number;
  rejected: number;
  requoted: number;
  total: number;
}
