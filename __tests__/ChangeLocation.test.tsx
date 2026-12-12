import 'react-native';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { UserProfileCard } from '../src/screens/dashboard/components/UserProfileCard';
import { Sidebar } from '../src/screens/dashboard/components/Sidebar';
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

describe('Change Location Feature', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = jest.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  async function loginHarness(authRef: { current: AuthContextType | null }) {
    (globalThis.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => MOCK_LOGIN_RESPONSE,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => MOCK_LOGIN_RESPONSE.user,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => MOCK_ALL_TENANT_LOCATIONS,
      });

    await act(async () => {
      await authRef.current!.login('giridharan@greenglobal.com', 'secret123');
    });
  }

  it('displays Change Location option in profile dropdown and preserves Sign Out', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    act(() => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <UserProfileCard />
          </AuthHarness>
        </AuthProvider>,
      );
    });

    await loginHarness(authRef);

    const toggleBtn = tree!.root.findByProps({ testID: 'profile-menu-toggle-btn' });
    act(() => {
      toggleBtn.props.onPress();
    });

    const text = getAllText(tree!.root);
    expect(text).toContain('Giridharan');
    expect(text).toContain('giridharan@greenglobal.com');
    expect(text).toContain('Change Location');
    expect(text).toContain('Sign Out');

    // Verify Sign Out still works
    const signOutBtn = tree!.root.findByProps({ testID: 'sign-out-menu-item' });
    act(() => {
      signOutBtn.props.onPress();
    });

    expect(authRef.current!.isLoggedIn).toBe(false);
    expect(authRef.current!.user).toBeNull();
  });

  it('shows only authorized locations, preselects current location, and switches location on Confirm', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    const onNavigate = jest.fn();
    let tree: ReactTestRenderer.ReactTestRenderer;

    act(() => {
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
    expect(authRef.current!.user?.authorizedAgentIds).toEqual([4, 7]);

    // Open profile dropdown and click Change Location
    const toggleBtn = tree!.root.findByProps({ testID: 'profile-menu-toggle-btn' });
    act(() => {
      toggleBtn.props.onPress();
    });

    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => MOCK_ALL_TENANT_LOCATIONS,
    });

    const changeLocBtn = tree!.root.findByProps({ testID: 'change-location-menu-item' });
    await act(async () => {
      changeLocBtn.props.onPress();
    });

    const modalText = getAllText(tree!.root);
    expect(modalText).toContain('Select your working location');
    expect(modalText).toContain('CHENNAI');
    expect(modalText).toContain('THAILAND');
    // Unauthorized locations (id 2 and id 99) must NOT be displayed
    expect(modalText).not.toContain('SINGAPORE');
    expect(modalText).not.toContain('UNAUTHORIZED_DUBAI');

    // Current location (id 1) is preselected
    const preselectedIndicator = tree!.root.findByProps({
      testID: 'location-selected-indicator-1',
    });
    expect(preselectedIndicator).toBeDefined();

    // Select THAILAND (id 3) and click Confirm
    const thailandOption = tree!.root.findByProps({ testID: 'location-option-3' });
    act(() => {
      thailandOption.props.onPress();
    });

    const confirmBtn = tree!.root.findByProps({ testID: 'change-location-confirm-btn' });
    act(() => {
      confirmBtn.props.onPress();
    });

    expect(authRef.current!.user?.geoLocationId).toBe(3);
    expect(authRef.current!.user?.location).toBe('THAILAND');
    expect(authRef.current!.user?.branch).toBe('THAILAND');
    expect(authRef.current!.user?.agentId).toBe(9);
    expect(authRef.current!.user?.authorizedAgentIds).toEqual([9]);
    // Identity, tenant, role and JWT session remain preserved
    expect(authRef.current!.user?.tenantId).toBe('tenant-123');
    expect(authRef.current!.token).toBe('jwt-token-123');
    expect(authRef.current!.isLoggedIn).toBe(true);
  });

  it('preserves existing location when Cancel is clicked', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    act(() => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <UserProfileCard />
          </AuthHarness>
        </AuthProvider>,
      );
    });

    await loginHarness(authRef);

    act(() => {
      tree!.root.findByProps({ testID: 'profile-menu-toggle-btn' }).props.onPress();
    });

    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => MOCK_ALL_TENANT_LOCATIONS,
    });

    await act(async () => {
      tree!.root.findByProps({ testID: 'change-location-menu-item' }).props.onPress();
    });

    // Select THAILAND, then press Cancel
    act(() => {
      tree!.root.findByProps({ testID: 'location-option-3' }).props.onPress();
    });
    act(() => {
      tree!.root.findByProps({ testID: 'change-location-cancel-btn' }).props.onPress();
    });

    expect(authRef.current!.user?.geoLocationId).toBe(1);
    expect(authRef.current!.user?.location).toBe('CHENNAI');
    expect(authRef.current!.user?.agentId).toBe(4);
  });

  it('prevents selecting unauthorized locations and never picks an unrelated agent', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };

    act(() => {
      ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }} />
        </AuthProvider>,
      );
    });

    await loginHarness(authRef);

    // Attempt to switch to unauthorized geoLocationId 99
    let switched = true;
    act(() => {
      switched = authRef.current!.setActiveGeoLocation!(99, 'UNAUTHORIZED_DUBAI');
    });

    expect(switched).toBe(false);
    expect(authRef.current!.user?.geoLocationId).toBe(1);
    expect(authRef.current!.user?.location).toBe('CHENNAI');
    expect(authRef.current!.user?.agentId).toBe(4);
  });

  it('handles location API failure with error state and Retry', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    act(() => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <UserProfileCard />
          </AuthHarness>
        </AuthProvider>,
      );
    });

    await loginHarness(authRef);

    act(() => {
      tree!.root.findByProps({ testID: 'profile-menu-toggle-btn' }).props.onPress();
    });

    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 500,
    });

    await act(async () => {
      tree!.root.findByProps({ testID: 'change-location-menu-item' }).props.onPress();
    });

    const errorState = tree!.root.findByProps({ testID: 'location-error-state' });
    expect(errorState).toBeDefined();
    expect(getAllText(tree!.root)).toContain('Failed to load locations (HTTP 500).');
    // Previous location remains intact
    expect(authRef.current!.user?.geoLocationId).toBe(1);

    // Retry succeeds
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => MOCK_ALL_TENANT_LOCATIONS,
    });

    await act(async () => {
      tree!.root.findByProps({ testID: 'location-retry-btn' }).props.onPress();
    });

    expect(getAllText(tree!.root)).toContain('THAILAND');
  });

  it('refreshes SRR dashboard records when active location changes', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    let tree: ReactTestRenderer.ReactTestRenderer;

    act(() => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }}>
            <SsrApprovalScreen />
          </AuthHarness>
        </AuthProvider>,
      );
    });

    // Login sets geoLocationId = 1, agentId = 4 -> triggers SRR dashboard fetch for location 1
    (globalThis.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => MOCK_LOGIN_RESPONSE,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => MOCK_LOGIN_RESPONSE.user,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => MOCK_ALL_TENANT_LOCATIONS,
      })
      .mockResolvedValueOnce({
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
        }),
      });

    await act(async () => {
      await authRef.current!.login('giridharan@greenglobal.com', 'secret123');
    });

    expect(getAllText(tree!.root)).toContain('SRR-CHENNAI-001');

    // Switch location to 3 (THAILAND, agentId 9)
    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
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
      }),
    });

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
    expect(globalThis.fetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/api/srrApproval/dashboard/tenant-123/3?page=1&pageSize=10'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
