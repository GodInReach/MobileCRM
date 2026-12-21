import React, { useState } from 'react';
import { View, StyleSheet, StatusBar } from 'react-native';
import { ChangeLocationModal } from './components/ChangeLocationModal';
import { SsrApprovalScreen } from './SsrApprovalScreen';

export const DashboardLayout: React.FC = () => {
  // Prompt Workspace Selection on every app launch / login with last selected pre-highlighted
  const [workspaceModalVisible, setWorkspaceModalVisible] = useState(true);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Sidebar & Home dashboard intentionally hidden for now — SRR Approval is the only page */}
      <SsrApprovalScreen
        onOpenLocationModal={() => setWorkspaceModalVisible(true)}
      />

      {/* Workspace Selection Modal (opens on launch and when clicking header location button) */}
      <ChangeLocationModal
        visible={workspaceModalVisible}
        onClose={() => setWorkspaceModalVisible(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
});
