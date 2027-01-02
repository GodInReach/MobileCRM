import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { images } from '../../../assets/images';
import {
  HomeIcon,
  ExportIcon,
  SearchIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  SsrIcon,
  CloseIcon,
} from '../../../components/icons/VectorIcons';
import { LocationChip } from './LocationChip';
import { UserProfileCard } from './UserProfileCard';
import { ChangeLocationModal } from './ChangeLocationModal';
import { colors, typography, spacing, borderRadius } from '../../../theme';
import { DashboardRoute } from '../../../types';
import { useAppInsets } from '../../../hooks/useAppInsets';
import { useAuth } from '../../../context/AuthContext';
import { ENV } from '../../../config/env';

interface SidebarProps {
  currentRoute: DashboardRoute;
  onNavigate: (route: DashboardRoute) => void;
  onCloseMobileDrawer?: () => void;
  onOpenLocationModal?: () => void;
  isMobileDrawer?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onNavigate,
  onCloseMobileDrawer,
  onOpenLocationModal,
  isMobileDrawer = false,
}) => {
  const insets = useAppInsets();
  const { user } = useAuth();
  const [localLocationModalVisible, setLocalLocationModalVisible] =
    useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [isExportExpanded, setIsExportExpanded] = useState(false);

  const handleSelectHome = () => {
    onNavigate('Home');
    if (onCloseMobileDrawer) onCloseMobileDrawer();
  };

  const handleToggleExport = () => {
    setIsExportExpanded(!isExportExpanded);
  };

  const handleSelectSsrApproval = () => {
    onNavigate('SSR Approval');
    if (onCloseMobileDrawer) onCloseMobileDrawer();
  };

  const filteredMatchesHome =
    searchQuery.trim().length === 0 ||
    'home'.includes(searchQuery.toLowerCase().trim());

  const filteredMatchesExport =
    searchQuery.trim().length === 0 ||
    'export'.includes(searchQuery.toLowerCase().trim()) ||
    'ssr approval'.includes(searchQuery.toLowerCase().trim());

  return (
    <View
      style={[
        styles.container,
        isMobileDrawer && styles.containerMobileDrawer,
        {
          paddingTop: Math.max(insets.top, spacing.base),
          paddingBottom: insets.bottom + spacing.sm,
        },
      ]}
    >

      {/* Top Branding */}
      <View style={styles.header}>
        <View style={styles.headerBrandGroup}>
          <Image
            source={images.logo}
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Text style={styles.brandTitle}>{ENV.APP_NAME}</Text>
        </View>
        {onCloseMobileDrawer ? (
          <TouchableOpacity
            testID="sidebar-collapse-btn"
            style={styles.collapseBtn}
            onPress={onCloseMobileDrawer}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Hide sidebar"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <CloseIcon size={14} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Menu Search Box */}
      <View style={styles.searchContainer}>
        <View style={styles.searchWrapper}>
          <SearchIcon size={16} color={colors.textPlaceholder} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search menu items..."
            placeholderTextColor={colors.textPlaceholder}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
          />
        </View>
      </View>

      {/* Navigation Items */}
      <ScrollView
        style={styles.navScrollView}
        contentContainerStyle={styles.navScrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Home Item */}
        {filteredMatchesHome && (
          <TouchableOpacity
            testID="home-nav-item"
            style={[
              styles.navItem,
              currentRoute === 'Home' && styles.navItemActive,
            ]}
            onPress={handleSelectHome}
            activeOpacity={0.7}
          >
            <View style={styles.navItemLeft}>
              <HomeIcon
                size={18}
                color={currentRoute === 'Home' ? colors.textPrimary : colors.textSecondary}
              />
              <Text
                style={[
                  styles.navItemText,
                  currentRoute === 'Home' && styles.navItemTextActive,
                ]}
              >
                Home
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Export Item (Expandable) */}
        {filteredMatchesExport && (
          <View>
            <TouchableOpacity
              testID="export-nav-item"
              style={styles.navItem}
              onPress={handleToggleExport}
              activeOpacity={0.7}
            >
              <View style={styles.navItemLeft}>
                <ExportIcon size={18} color={colors.textSecondary} />
                <Text style={styles.navItemText}>Export</Text>
              </View>
              <View style={styles.chevronWrapper}>
                {isExportExpanded ? (
                  <ChevronDownIcon size={13} color={colors.textPlaceholder} />
                ) : (
                  <ChevronRightIcon size={13} color={colors.textPlaceholder} />
                )}
              </View>
            </TouchableOpacity>

            {/* Sub-item: SSR Approval (Child of Export) */}
            {isExportExpanded && (
              <View style={styles.submenuContainer}>
                <TouchableOpacity
                  testID="ssr-approval-nav-item"
                  style={[
                    styles.subnavItem,
                    currentRoute === 'SSR Approval' && styles.subnavItemActive,
                  ]}
                  onPress={handleSelectSsrApproval}
                  activeOpacity={0.7}
                >
                  <View style={styles.subnavItemLeft}>
                    <SsrIcon
                      size={15}
                      color={
                        currentRoute === 'SSR Approval'
                          ? colors.cyanPrimary
                          : colors.textMuted
                      }
                    />
                    <Text
                      style={[
                        styles.subnavItemText,
                        currentRoute === 'SSR Approval' && styles.subnavItemTextActive,
                      ]}
                    >
                      SSR Approval
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Bottom Information Section */}
      <View style={styles.footer}>
        <LocationChip
          city={user?.location || 'N/A'}
          agentName={
            user?.agentName ||
            (user?.agentId !== undefined ? `Agent #${user.agentId}` : '')
          }
          onPress={() => {
            if (onOpenLocationModal) {
              onOpenLocationModal();
            } else {
              setLocalLocationModalVisible(true);
            }
          }}
        />
        <UserProfileCard />
      </View>

      {!onOpenLocationModal ? (
        <ChangeLocationModal
          visible={localLocationModalVisible}
          onClose={() => setLocalLocationModalVisible(false)}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 270,
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.base,
    paddingBottom: spacing.md,
    justifyContent: 'space-between',
  },
  containerMobileDrawer: {
    borderRightWidth: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.md,
  },
  headerBrandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  collapseBtn: {
    width: 30,
    height: 30,
    borderRadius: borderRadius.sm,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginRight: spacing.sm + 2,
  },
  brandTitle: {
    fontSize: typography.fontSize.lg + 1,
    fontWeight: typography.fontWeight.black,
    color: colors.brandRed,
    letterSpacing: 0.5,
  },
  searchContainer: {
    marginBottom: spacing.base,
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    height: 38,
  },
  searchInput: {
    flex: 1,
    marginLeft: spacing.sm,
    fontSize: typography.fontSize.sm + 1,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  navScrollView: {
    flex: 1,
  },
  navScrollContent: {
    paddingVertical: spacing.xs,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs + 2,
  },
  navItemActive: {
    backgroundColor: colors.surfaceActive,
  },
  navItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  navItemText: {
    marginLeft: spacing.md,
    fontSize: typography.fontSize.base,
    color: colors.textSecondary,
    fontWeight: typography.fontWeight.medium,
  },
  navItemTextActive: {
    color: colors.textPrimary,
    fontWeight: typography.fontWeight.semiBold,
  },
  chevronWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  submenuContainer: {
    marginLeft: spacing.base,
    paddingLeft: spacing.md,
    borderLeftWidth: 1.5,
    borderLeftColor: colors.borderLight,
    marginVertical: spacing.xs,
  },
  subnavItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    marginVertical: 2,
  },
  subnavItemActive: {
    backgroundColor: colors.cyanLight,
  },
  subnavItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subnavItemText: {
    marginLeft: spacing.sm + 2,
    fontSize: typography.fontSize.sm + 1,
    color: colors.textSecondary,
    fontWeight: typography.fontWeight.medium,
  },
  subnavItemTextActive: {
    color: colors.cyanPrimary,
    fontWeight: typography.fontWeight.bold,
  },
  footer: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
});
