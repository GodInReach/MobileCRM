import 'react-native';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { LoginScreen } from '../src/screens/auth/LoginScreen';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { DashboardLayout } from '../src/screens/dashboard/DashboardLayout';
import * as api from '../src/services/api';

// Mock the API module
jest.mock('../src/services/api', () => {
  const original = jest.requireActual('../src/services/api');
  return {
    ...original,
    loginApi: jest.fn(),
    getCurrentUserApi: jest.fn(),
  };
});

const mockLoginApi = api.loginApi as jest.MockedFunction<typeof api.loginApi>;
const mockGetCurrentUserApi = api.getCurrentUserApi as jest.MockedFunction<
  typeof api.getCurrentUserApi
>;

function getAllText(root: ReactTestRenderer.ReactTestInstance): string {
  const nodes = root.findAllByType('Text' as any);
  return nodes
    .map(n =>
      Array.isArray(n.props.children)
        ? n.props.children.join(' ')
        : String(n.props.children ?? ''),
    )
    .join(' ');
}

describe('Login Feature & API Integration', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockLoginApi.mockReset();
    mockGetCurrentUserApi.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('rejects submission when email is empty', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <LoginScreen />
        </AuthProvider>,
      );
    });

    const emailInput = tree!.root.findByProps({ testID: 'login-email-input' });
    const signInBtn = tree!.root.findByProps({ testID: 'login-sign-in-button' });

    await act(async () => {
      emailInput.props.onChangeText('');
    });

    await act(async () => {
      signInBtn.props.onPress();
    });

    expect(mockLoginApi).not.toHaveBeenCalled();
    const text = getAllText(tree!.root);
    expect(text).toContain('Email address is required.');
  });

  it('rejects submission when password is empty', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <LoginScreen />
        </AuthProvider>,
      );
    });

    const emailInput = tree!.root.findByProps({ testID: 'login-email-input' });
    const passwordInput = tree!.root.findByProps({ testID: 'login-password-input' });
    const signInBtn = tree!.root.findByProps({ testID: 'login-sign-in-button' });

    await act(async () => {
      emailInput.props.onChangeText('user@example.com');
      passwordInput.props.onChangeText('');
    });

    await act(async () => {
      signInBtn.props.onPress();
    });

    expect(mockLoginApi).not.toHaveBeenCalled();
    const text = getAllText(tree!.root);
    expect(text).toContain('Password is required.');
  });

  it('displays error banner when login API throws an error (e.g. invalid credentials)', async () => {
    mockLoginApi.mockRejectedValueOnce(new Error('Invalid email address or password'));

    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <LoginScreen />
        </AuthProvider>,
      );
    });

    const emailInput = tree!.root.findByProps({ testID: 'login-email-input' });
    const passwordInput = tree!.root.findByProps({ testID: 'login-password-input' });
    const signInBtn = tree!.root.findByProps({ testID: 'login-sign-in-button' });

    await act(async () => {
      emailInput.props.onChangeText('wrong@example.com');
      passwordInput.props.onChangeText('wrongpass');
    });

    await act(async () => {
      signInBtn.props.onPress();
    });

    expect(mockLoginApi).toHaveBeenCalledWith('wrong@example.com', 'wrongpass');
    const text = getAllText(tree!.root);
    expect(text).toContain('Invalid email address or password');
  });

  it('displays error banner on network failure', async () => {
    mockLoginApi.mockRejectedValueOnce(
      new Error(
        'Unable to reach the server. Please check your internet connection and try again.',
      ),
    );

    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <LoginScreen />
        </AuthProvider>,
      );
    });

    const emailInput = tree!.root.findByProps({ testID: 'login-email-input' });
    const passwordInput = tree!.root.findByProps({ testID: 'login-password-input' });
    const signInBtn = tree!.root.findByProps({ testID: 'login-sign-in-button' });

    await act(async () => {
      emailInput.props.onChangeText('user@example.com');
      passwordInput.props.onChangeText('Secret123!');
    });

    await act(async () => {
      signInBtn.props.onPress();
    });

    const text = getAllText(tree!.root);
    expect(text).toContain('Unable to reach the server');
  });

  it('clears error banner when user updates input fields', async () => {
    mockLoginApi.mockRejectedValueOnce(new Error('Authentication failed'));

    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <LoginScreen />
        </AuthProvider>,
      );
    });

    const emailInput = tree!.root.findByProps({ testID: 'login-email-input' });
    const passwordInput = tree!.root.findByProps({ testID: 'login-password-input' });
    const signInBtn = tree!.root.findByProps({ testID: 'login-sign-in-button' });

    await act(async () => {
      emailInput.props.onChangeText('user@example.com');
      passwordInput.props.onChangeText('Secret123!');
    });

    await act(async () => {
      signInBtn.props.onPress();
    });

    let text = getAllText(tree!.root);
    expect(text).toContain('Authentication failed');

    // Type in email input to clear error
    await act(async () => {
      emailInput.props.onChangeText('newuser@example.com');
    });

    text = getAllText(tree!.root);
    expect(text).not.toContain('Authentication failed');
  });

  it('successfully logs in and navigates to the dashboard', async () => {
    mockLoginApi.mockResolvedValueOnce({
      access_token: 'mock-jwt-token-12345',
      refresh_token: 'mock-refresh-token-67890',
      user: {
        id: 42,
        name: 'Enterprise Captain',
        email: 'captain@greenglobal.com',
        location: 'SINGAPORE',
        branch: 'VERDE ASIA',
      },
    });

    const TestHarness = () => {
      const { isLoggedIn } = useAuth();
      return isLoggedIn ? <DashboardLayout /> : <LoginScreen />;
    };

    let tree: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <TestHarness />
        </AuthProvider>,
      );
    });

    const emailInput = tree!.root.findByProps({ testID: 'login-email-input' });
    const passwordInput = tree!.root.findByProps({ testID: 'login-password-input' });
    const signInBtn = tree!.root.findByProps({ testID: 'login-sign-in-button' });

    await act(async () => {
      emailInput.props.onChangeText('captain@greenglobal.com');
      passwordInput.props.onChangeText('SecurePass123!');
    });

    await act(async () => {
      signInBtn.props.onPress();
    });

    expect(mockLoginApi).toHaveBeenCalledWith(
      'captain@greenglobal.com',
      'SecurePass123!',
    );

    // SRR Approval screen renders with sidebar initially hidden and expand button shown
    let text = getAllText(tree!.root);
    expect(text).toContain('SRR Approval');
    const expandBtn = tree!.root.findByProps({ testID: 'mobile-drawer-toggle' });
    expect(expandBtn).toBeDefined();

    // Tapping expand button opens the sidebar showing user & location
    await act(async () => {
      expandBtn.props.onPress();
    });
    text = getAllText(tree!.root);
    expect(text).toContain('Enterprise Captain');
    expect(text).toContain('SINGAPORE');
  });
});
