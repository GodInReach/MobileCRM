import 'react-native';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { UserProfileCard } from '../src/screens/dashboard/components/UserProfileCard';
import { Sidebar } from '../src/screens/dashboard/components/Sidebar';
import { DashboardLayout } from '../src/screens/dashboard/DashboardLayout';
import { SsrApprovalScreen } from '../src/screens/dashboard/SsrApprovalScreen';
import { AuthContextType } from '../src/types';

function getAllText(root: ReactTestRenderer.ReactTestInstance): string {
  const texts = root.findAllByType('Text' as any);
  return texts
    .map(t =>
      Array.isArray(t.props.children)
        ? t.props.children.join('')
        : String(t.props.children ?? ''),
    )
    .join(' ');
}

const AuthHarness: React.FC<{
  onAuth: (auth: AuthContextType) => void;
  children?: React.ReactNode;
}> = ({ onAuth, children }) => {
  const auth = useAuth();
  onAuth(auth);
  return <>{children}</>;
};

const MOCK_ALL_TENANT_LOCATIONS = [
  { Id: 1, LocationName: 'CHENNAI', Code: 'MAA', CountryName: 'INDIA' },
  { Id: 2, LocationName: 'SINGAPORE', Code: 'SIN', CountryName: 'SINGAPORE' },
  { Id: 3, LocationName: 'THAILAND', Code: 'BKK', CountryName: 'THAILAND' },
  { Id: 99, LocationName: 'UNAUTHORIZED_DUBAI', Code: 'DXB', CountryName: 'UAE' },
];

const MOCK_FEATURE_ACCESS = {
  status: 1,
  message: 'Data fetched successfully',
  data: [
    {
      FeatureId: 1,
      FeatureKey: 'OPEN_SILOCK',
      FeatureName: 'Open SI Lock',
      FeatureIsActive: true,
      RoleId: 2,
      IsEnabled: true,
    },
  ],
};

const MOCK_ACTIVE_AGENTS = [
  {
    Id: 4,
    Code: 'GGT-MAA',
    Description: 'GREEN GLOBAL TRANSPORT SOLUTIONS',
    IsActive: true,
  },
  {
    Id: 7,
    Code: 'GGT-CHN2',
    Description: 'CHENNAI SECONDARY AGENT',
    IsActive: true,
  },
  {
    Id: 9,
    Code: 'GGT-BKK',
    Description: 'THAILAND LOGISTICS AGENT',
    IsActive: true,
  },
];

const MOCK_LOGIN_RESPONSE = {
  access_token: 'jwt-token-123',
  refresh_token: 'refresh-token-456',
  user: {
    id: 14,
    name: 'Giridharan',
    email: 'giridharan@greenglobal.com',
    tenant_id: 'tenant-123',
    role: 'user',
    role_id: 2,
    geo_location_ids: '1,3',
    geo_location_country_map: '1:10:INDIA,3:20:THAILAND',
    agent_ids: '4,7,9',
    location_agent_map: '1:4,1:7,2:99,3:9',
  },
};

function createFetchRouter(overrides?: {
  locations?: () => Promise<any>;
  srrDashboard?: (url: string) => Promise<any>;
}) {
  return jest.fn(async (url: string) => {
    if (url.includes('/api/auth/login')) {
      return { ok: true, json: async () => MOCK_LOGIN_RESPONSE };
    }
    if (url.includes('/api/auth/me')) {
      return { ok: true, json: async () => MOCK_LOGIN_RESPONSE.user };
    }
    if (url.includes('/api/shared/getActiveGeoLocations')) {
      return overrides?.locations
        ? overrides.locations()
        : { ok: true, json: async () => MOCK_ALL_TENANT_LOCATIONS };
    }
    if (url.includes('/api/auth/presence/location')) {
      return {
        ok: true,
        json: async () => ({ Status: true, Message: 'Location updated.', Data: null }),
      };
    }
    if (url.includes('/api/auth/presence/activity')) {
      return {
        ok: true,
        json: async () => ({ Status: true, Message: 'Activity recorded.', Data: null }),
      };
    }
    if (url.includes('/api/settings/feature-role-access')) {
      return { ok: true, json: async () => MOCK_FEATURE_ACCESS };
    }
    if (url.includes('/api/shared/getActiveAgents')) {
      return { ok: true, json: async () => MOCK_ACTIVE_AGENTS };
    }
    if (url.includes('/api/srrApproval/dashboard/')) {
      if (overrides?.srrDashboard) {
        return overrides.srrDashboard(url);
      }
      return {
        ok: true,
        json: async () => ({
          dashboard: { Pending: 0, Approved: 0, Rejected: 0, Requoted: 0 },
          list: [],
          total: 0,
        }),
      };
    }
    return { ok: true, json: async () => ({}) };
  });
}

describe('Workspace Selection & LocationChip Feature', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = createFetchRouter();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  async function loginHarness(authRef: { current: AuthContextType | null }) {
    await act(async () => {
      await authRef.current!.login('giridharan@greenglobal.com', 'secret123');
    });
  }

  it('removes Change Location from profile dropdown and keeps Sign Out', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <UserProfileCard />
          </AuthHarness>
        </AuthProvider>,
      );
    });

    await loginHarness(authRef);

    await act(async () => {
      tree!.root.findByProps({ testID: 'profile-menu-toggle-btn' }).props.onPress();
    });

    const text = getAllText(tree!.root);
    expect(text).toContain('Giridharan');
    expect(text).toContain('giridharan@greenglobal.com');
    expect(text).not.toContain('Change Location');
    expect(text).toContain('Sign Out');

    await act(async () => {
      tree!.root.findByProps({ testID: 'sign-out-menu-item' }).props.onPress();
    });

    // Confirmation dialog appears; user is still signed in
    expect(
      tree!.root.findByProps({ testID: 'confirm-logout-modal' }),
    ).toBeDefined();
    expect(authRef.current!.isLoggedIn).toBe(true);

    // Cancel keeps user signed in
    await act(async () => {
      tree!.root.findByProps({ testID: 'confirm-logout-cancel' }).props.onPress();
    });
    expect(authRef.current!.isLoggedIn).toBe(true);

    // Confirm actually signs out
    await act(async () => {
      tree!.root.findByProps({ testID: 'profile-menu-toggle-btn' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'sign-out-menu-item' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'confirm-logout-submit' }).props.onPress();
    });

    expect(authRef.current!.isLoggedIn).toBe(false);
    expect(authRef.current!.user).toBeNull();
    expect(authRef.current!.featureRoleAccess).toEqual([]);
    expect(authRef.current!.activeAgents).toEqual([]);
  });

  it('opens Workspace Selection automatically on DashboardLayout launch', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }} />
        </AuthProvider>,
      );
    });
    await loginHarness(authRef);

    await act(async () => {
      tree!.update(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <DashboardLayout />
          </AuthHarness>
        </AuthProvider>,
      );
    });
    await loginHarness(authRef);

    const modal = tree!.root.findByProps({ testID: 'change-location-modal' });
    expect(modal).toBeDefined();
    const modalText = getAllText(modal);
    expect(modalText).toContain('Workspace Selection');
    expect(modalText).toContain('Choose your location and agent');
    expect(modalText).toContain('CHENNAI');
    expect(modalText).toContain('GREEN GLOBAL TRANSPORT SOLUTIONS');
  });

  it('opens Workspace Selection when LocationChip is clicked, shows agent name, and syncs on Confirm', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    const onNavigate = jest.fn();
    let tree: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <Sidebar currentRoute="Home" onNavigate={onNavigate} />
          </AuthHarness>
        </AuthProvider>,
      );
    });

    await loginHarness(authRef);
    expect(authRef.current!.user?.geoLocationId).toBe(1);
    expect(authRef.current!.user?.location).toBe('CHENNAI');
    expect(authRef.current!.user?.agentId).toBe(4);
    expect(authRef.current!.user?.agentName).toBe('GREEN GLOBAL TRANSPORT SOLUTIONS');

    // LocationChip shows location name + agent name (NOT country "INDIA")
    const chip = tree!.root.findByProps({ testID: 'location-chip-btn' });
    const chipText = getAllText(chip);
    expect(chipText).toContain('CHENNAI');
    expect(chipText).toContain('GREEN GLOBAL TRANSPORT SOLUTIONS');
    expect(chipText).not.toContain('INDIA');

    (globalThis.fetch as jest.Mock).mockClear();

    // Clicking the LocationChip opens Workspace Selection
    await act(async () => {
      chip.props.onPress();
    });

    const modalTextBeforeDropdown = getAllText(tree!.root);
    expect(modalTextBeforeDropdown).toContain('Workspace Selection');
    expect(modalTextBeforeDropdown).toContain('Choose your location and agent');
    expect(modalTextBeforeDropdown).toContain('Select Location');
    expect(modalTextBeforeDropdown).toContain('2 agents');
    expect(modalTextBeforeDropdown).toContain('Selected');
    expect(modalTextBeforeDropdown).toContain('Active');

    // Open location dropdown
    await act(async () => {
      tree!.root.findByProps({ testID: 'location-dropdown-trigger' }).props.onPress();
    });

    const modalText = getAllText(tree!.root.findByProps({ testID: 'location-list' }));
    expect(modalText).toContain('CHENNAI');
    expect(modalText).toContain('THAILAND');
    expect(modalText).not.toContain('SINGAPORE');
    expect(modalText).not.toContain('UNAUTHORIZED_DUBAI');

    // Current location (id 1) is preselected
    expect(
      tree!.root.findByProps({ testID: 'location-selected-indicator-1' }),
    ).toBeDefined();

    // Select THAILAND (id 3)
    await act(async () => {
      tree!.root.findByProps({ testID: 'location-option-3' }).props.onPress();
    });

    // Agent section now shows Thailand agent (id 9)
    expect(getAllText(tree!.root)).toContain('THAILAND LOGISTICS AGENT');
    expect(getAllText(tree!.root)).toContain('GGT-BKK');

    // Click Confirm
    await act(async () => {
      tree!.root.findByProps({ testID: 'change-location-confirm-btn' }).props.onPress();
    });

    expect(authRef.current!.user?.geoLocationId).toBe(3);
    expect(authRef.current!.user?.location).toBe('THAILAND');
    expect(authRef.current!.user?.agentId).toBe(9);
    expect(authRef.current!.user?.agentName).toBe('THAILAND LOGISTICS AGENT');
    expect(authRef.current!.user?.agentCode).toBe('GGT-BKK');

    // Updated LocationChip displays new location + new agent name
    const updatedChipText = getAllText(
      tree!.root.findByProps({ testID: 'location-chip-btn' }),
    );
    expect(updatedChipText).toContain('THAILAND');
    expect(updatedChipText).toContain('THAILAND LOGISTICS AGENT');

    // Verify backend sync calls
    const calls = (globalThis.fetch as jest.Mock).mock.calls;
    const presenceLocCall = calls.find(([url]) =>
      String(url).includes('/api/auth/presence/location'),
    );
    expect(presenceLocCall).toBeDefined();
    expect(JSON.parse(presenceLocCall[1].body)).toEqual({
      UserId: 14,
      TenantId: 'tenant-123',
      GeoLocationId: 3,
    });

    const featureCall = calls.find(([url]) =>
      String(url).includes('/api/settings/feature-role-access?mode=MATRIX'),
    );
    expect(featureCall).toBeDefined();

    const agentsCall = calls.find(([url]) =>
      String(url).includes('/api/shared/getActiveAgents'),
    );
    expect(agentsCall).toBeDefined();

    const activityCall = calls.find(([url]) =>
      String(url).includes('/api/auth/presence/activity'),
    );
    expect(activityCall).toBeDefined();
  });

  it('allows selecting a specific authorized agent within a location', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <Sidebar currentRoute="Home" onNavigate={jest.fn()} />
          </AuthHarness>
        </AuthProvider>,
      );
    });
    await loginHarness(authRef);

    // Open popup via LocationChip
    await act(async () => {
      tree!.root.findByProps({ testID: 'location-chip-btn' }).props.onPress();
    });

    // Pick second agent (id 7) for location 1
    await act(async () => {
      tree!.root.findByProps({ testID: 'agent-option-7' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'change-location-confirm-btn' }).props.onPress();
    });

    expect(authRef.current!.user?.geoLocationId).toBe(1);
    expect(authRef.current!.user?.agentId).toBe(7);
    expect(authRef.current!.user?.agentName).toBe('CHENNAI SECONDARY AGENT');
  });

  it('preserves existing location and agent when Cancel is clicked', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <Sidebar currentRoute="Home" onNavigate={jest.fn()} />
          </AuthHarness>
        </AuthProvider>,
      );
    });
    await loginHarness(authRef);

    await act(async () => {
      tree!.root.findByProps({ testID: 'location-chip-btn' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'location-dropdown-trigger' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'location-option-3' }).props.onPress();
    });
    await act(async () => {
      tree!.root.findByProps({ testID: 'change-location-cancel-btn' }).props.onPress();
    });

    expect(authRef.current!.user?.geoLocationId).toBe(1);
    expect(authRef.current!.user?.location).toBe('CHENNAI');
    expect(authRef.current!.user?.agentId).toBe(4);
  });

  it('prevents selecting unauthorized locations or unauthorized agents', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };

    await act(async () => {
      ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }} />
        </AuthProvider>,
      );
    });
    await loginHarness(authRef);

    let switched = true;
    act(() => {
      switched = authRef.current!.setActiveGeoLocation!(99, 'UNAUTHORIZED_DUBAI');
    });
    expect(switched).toBe(false);

    // Reject unauthorized agent for valid location 1
    let agentSwitched = true;
    act(() => {
      agentSwitched = authRef.current!.setActiveGeoLocation!(1, 'CHENNAI', {
        id: 99,
        name: 'FAKE AGENT',
      });
    });
    expect(agentSwitched).toBe(false);
    expect(authRef.current!.user?.agentId).toBe(4);
  });

  it('handles location API failure with error state and Retry', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <Sidebar currentRoute="Home" onNavigate={jest.fn()} />
          </AuthHarness>
        </AuthProvider>,
      );
    });
    await loginHarness(authRef);

    globalThis.fetch = createFetchRouter({
      locations: async () => ({ ok: false, status: 500 }),
    });

    await act(async () => {
      tree!.root.findByProps({ testID: 'location-chip-btn' }).props.onPress();
    });

    expect(
      tree!.root.findByProps({ testID: 'location-error-state' }),
    ).toBeDefined();
    expect(getAllText(tree!.root)).toContain('Failed to load locations (HTTP 500).');

    globalThis.fetch = createFetchRouter();
    await act(async () => {
      tree!.root.findByProps({ testID: 'location-retry-btn' }).props.onPress();
    });

    expect(getAllText(tree!.root)).toContain('GREEN GLOBAL TRANSPORT SOLUTIONS');
  });

  it('refreshes SRR dashboard records with agentId when active location changes', async () => {
    globalThis.fetch = createFetchRouter({
      srrDashboard: async url => {
        if (url.includes('/dashboard/tenant-123/1?')) {
          return {
            ok: true,
            json: async () => ({
              dashboard: { Pending: 1, Approved: 0, Rejected: 0, Requoted: 0 },
              list: [
                {
                  Id: 101,
                  SRRNumber: 'SRR-CHENNAI-001',
                  BookingPartyName: 'CHENNAI EXPORTS',
                  ServiceType: 'FCL',
                  StatusId: 0,
                },
              ],
              total: 1,
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            dashboard: { Pending: 0, Approved: 1, Rejected: 0, Requoted: 0 },
            list: [
              {
                Id: 202,
                SRRNumber: 'SRR-THAILAND-002',
                BookingPartyName: 'BANGKOK LOGISTICS',
                ServiceType: 'FCL',
                StatusId: 1,
              },
            ],
            total: 1,
          }),
        };
      },
    });

    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <SsrApprovalScreen />
          </AuthHarness>
        </AuthProvider>,
      );
    });

    await act(async () => {
      await authRef.current!.login('giridharan@greenglobal.com', 'secret123');
    });

    expect(getAllText(tree!.root)).toContain('SRR-CHENNAI-001');

    await act(async () => {
      authRef.current!.setActiveGeoLocation!(3, {
        id: 3,
        name: 'THAILAND',
        countryName: 'THAILAND',
      });
    });

    const screenText = getAllText(tree!.root);
    expect(screenText).toContain('SRR-THAILAND-002');
    expect(screenText).not.toContain('SRR-CHENNAI-001');
    const thailandSrrCall = (globalThis.fetch as jest.Mock).mock.calls.find(([url]) =>
      String(url).includes('/api/srrApproval/dashboard/tenant-123/3?'),
    );
    expect(thailandSrrCall[0]).toContain(
      '/api/srrApproval/dashboard/tenant-123/3?agentId=9&page=1&pageSize=10',
    );
  });
});
