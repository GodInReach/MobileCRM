import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  Modal,
  TouchableWithoutFeedback,
  StatusBar,
} from 'react-native';
import { Sidebar } from './components/Sidebar';
import { ChangeLocationModal } from './components/ChangeLocationModal';
import { HomeScreen } from './HomeScreen';
import { SsrApprovalScreen } from './SsrApprovalScreen';
import { DashboardRoute } from '../../types';
import { useIsLandscapeOrWide } from '../../hooks/useIsLandscapeOrWide';

export const DashboardLayout: React.FC = () => {
  const [currentRoute, setCurrentRoute] = useState<DashboardRoute>('SSR Approval');
  // Sidebar starts hidden automatically on both mobile and desktop; expands via header button
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // Open directly with the user's last used location & agent — do not auto-popup on launch
  const [workspaceModalVisible, setWorkspaceModalVisible] = useState(false);

  const isLandscapeOrWide = useIsLandscapeOrWide(640);

  const handleOpenMenu = () => {
    setIsSidebarOpen(true);
  };

  const handleCloseMenu = () => {
    setIsSidebarOpen(false);
  };

  const handleNavigate = (route: DashboardRoute) => {
    setCurrentRoute(route);
    setIsSidebarOpen(false);
  };

  const handleOpenWorkspaceModal = () => {
    setIsSidebarOpen(false);
    setWorkspaceModalVisible(true);
  };

  const renderContent = (onOpenMenu?: () => void) => {
    switch (currentRoute) {
      case 'Home':
        return <HomeScreen onOpenMenu={onOpenMenu} />;
      case 'SSR Approval':
        return <SsrApprovalScreen onOpenMenu={onOpenMenu} />;
      default:
        return <SsrApprovalScreen onOpenMenu={onOpenMenu} />;
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {isLandscapeOrWide ? (
        // Landscape / Desktop / Tablet View — collapsible side-by-side sidebar
        <View style={styles.sideBySideContainer}>
          {isSidebarOpen && (
            <Sidebar
              currentRoute={currentRoute}
              onNavigate={handleNavigate}
              onCloseMobileDrawer={handleCloseMenu}
              onOpenLocationModal={handleOpenWorkspaceModal}
            />
          )}
          <View style={styles.mainContentContainer}>
            {renderContent(isSidebarOpen ? undefined : handleOpenMenu)}
          </View>
        </View>
      ) : (
        // Portrait Mobile View — slide-in drawer modal
        <View style={styles.mobileContainer}>
          <View style={styles.mobileMainContent}>
            {renderContent(handleOpenMenu)}
          </View>

          <Modal
            visible={isSidebarOpen}
            transparent
            animationType="fade"
            onRequestClose={handleCloseMenu}
          >
            <TouchableWithoutFeedback onPress={handleCloseMenu}>
              <View style={styles.modalOverlay}>
                <TouchableWithoutFeedback>
                  <View style={styles.modalSidebarWrapper}>
                    <Sidebar
                      currentRoute={currentRoute}
                      onNavigate={handleNavigate}
                      onCloseMobileDrawer={handleCloseMenu}
                      onOpenLocationModal={handleOpenWorkspaceModal}
                      isMobileDrawer
                    />
                  </View>
                </TouchableWithoutFeedback>
              </View>
            </TouchableWithoutFeedback>
          </Modal>
        </View>
      )}

      {/* Workspace Selection Modal (opens when clicking LocationChip) */}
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
  sideBySideContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  mainContentContainer: {
    flex: 1,
    height: '100%',
  },
  mobileContainer: {
    flex: 1,
  },
  mobileMainContent: {
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    flexDirection: 'row',
  },
  modalSidebarWrapper: {
    width: 270,
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
});
