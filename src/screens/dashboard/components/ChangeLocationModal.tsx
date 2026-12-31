import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  TouchableWithoutFeedback,
  useWindowDimensions,
} from 'react-native';
import {
  PinIcon,
  CloseIcon,
  CheckmarkIcon,
  BriefcaseIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from '../../../components/icons/VectorIcons';
import { colors, typography, spacing, borderRadius, shadows } from '../../../theme';
import { useAuth, resolveAuthorizedAgentsForLocation } from '../../../context/AuthContext';
import { useAppInsets } from '../../../hooks/useAppInsets';
import {
  fetchAuthorizedUserLocationsApi,
  fetchActiveAgentsApi,
} from '../../../services/api';
import { GeoLocationOption, AgentOption, ActiveAgentItem } from '../../../types';

interface ChangeLocationModalProps {
  visible: boolean;
  onClose: () => void;
  onLocationChanged?: (location: GeoLocationOption, agent?: AgentOption) => void;
}

function buildAgentOptionsForLocation(
  geoLocationId: number | null,
  locationAgentMap: string | undefined,
  agentIds: number[],
  activeAgents: ActiveAgentItem[],
): AgentOption[] {
  if (geoLocationId === null) {
    return [];
  }
  const { authorizedAgentIds } = resolveAuthorizedAgentsForLocation(
    locationAgentMap,
    geoLocationId,
    agentIds,
  );
  return authorizedAgentIds.map(id => {
    const match = activeAgents.find(a => a.Id === id);
    const name =
      (match && typeof match.Description === 'string' && match.Description.trim()) ||
      (match && typeof match.Code === 'string' && match.Code.trim()) ||
      `Agent #${id}`;
    const code =
      match && typeof match.Code === 'string' && match.Code.trim()
        ? match.Code.trim()
        : undefined;
    return {
      id,
      name,
      code,
      isActive: match ? Boolean(match.IsActive) : true,
    };
  });
}

export const ChangeLocationModal: React.FC<ChangeLocationModalProps> = ({
  visible,
  onClose,
  onLocationChanged,
}) => {
  const {
    user,
    token,
    isLoggedIn,
    activeAgents: contextAgents,
    setActiveGeoLocation,
  } = useAuth();
  const insets = useAppInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const [locations, setLocations] = useState<GeoLocationOption[]>([]);
  const [agentsList, setAgentsList] = useState<ActiveAgentItem[]>(
    contextAgents || [],
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<number | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const isFetchingRef = useRef(false);

  // Keep local agents synced if AuthContext finishes fetching them
  useEffect(() => {
    if (contextAgents && contextAgents.length > 0) {
      setAgentsList(contextAgents);
    }
  }, [contextAgents]);

  const loadWorkspaceData = useCallback(async () => {
    if (!isLoggedIn || !user?.tenantId) {
      setLocations([]);
      setErrorMessage('You must be signed in to view working locations.');
      setLoading(false);
      return;
    }

    if (isFetchingRef.current) {
      return;
    }

    isFetchingRef.current = true;
    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setErrorMessage(null);
    setSwitchError(null);

    try {
      const [authorizedLocations, fetchedAgents] = await Promise.all([
        fetchAuthorizedUserLocationsApi({
          tenantId: user.tenantId,
          userId: user.id,
          geoLocationIds: user.geoLocationIds || [],
          token,
          geoLocationCountryMap: user.geoLocationCountryMap,
        }),
        fetchActiveAgentsApi({
          tenantId: user.tenantId,
          token,
        }).catch(() => contextAgents || []),
      ]);

      if (requestIdRef.current !== currentRequestId) {
        return;
      }

      setLocations(authorizedLocations);
      if (Array.isArray(fetchedAgents) && fetchedAgents.length > 0) {
        setAgentsList(fetchedAgents);
      }

      // Preselect user's last selected location if authorized
      const activeLocId = user.geoLocationId;
      const nextLocId =
        activeLocId !== undefined &&
        authorizedLocations.some(loc => loc.id === activeLocId)
          ? activeLocId
          : authorizedLocations.length > 0
          ? authorizedLocations[0].id
          : null;

      setSelectedId(nextLocId);

      // Preselect user's last selected agent if authorized for nextLocId
      if (nextLocId !== null) {
        const { authorizedAgentIds } = resolveAuthorizedAgentsForLocation(
          user.locationAgentMap,
          nextLocId,
          user.agentIds || [],
        );
        if (
          user.agentId !== undefined &&
          authorizedAgentIds.includes(user.agentId)
        ) {
          setSelectedAgentId(user.agentId);
        } else if (authorizedAgentIds.length > 0) {
          setSelectedAgentId(authorizedAgentIds[0]);
        } else {
          setSelectedAgentId(null);
        }
      } else {
        setSelectedAgentId(null);
      }
    } catch (err: any) {
      if (requestIdRef.current !== currentRequestId) {
        return;
      }
      setLocations([]);
      setErrorMessage(
        err?.message || 'Unable to load accessible locations. Please try again.',
      );
    } finally {
      if (requestIdRef.current === currentRequestId) {
        setLoading(false);
      }
      isFetchingRef.current = false;
    }
  }, [
    isLoggedIn,
    user?.tenantId,
    user?.id,
    user?.geoLocationIds,
    user?.geoLocationCountryMap,
    user?.geoLocationId,
    user?.locationAgentMap,
    user?.agentIds,
    user?.agentId,
    token,
    contextAgents,
  ]);

  useEffect(() => {
    if (visible) {
      setDropdownOpen(false);
      setSwitchError(null);
      setSelectedId(user?.geoLocationId ?? null);
      setSelectedAgentId(user?.agentId ?? null);
      loadWorkspaceData();
    } else {
      requestIdRef.current += 1;
      isFetchingRef.current = false;
      setDropdownOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const selectedLocation = useMemo(
    () => locations.find(loc => loc.id === selectedId) || null,
    [locations, selectedId],
  );

  const agentOptionsForSelectedLocation = useMemo(
    () =>
      buildAgentOptionsForLocation(
        selectedId,
        user?.locationAgentMap,
        user?.agentIds || [],
        agentsList,
      ),
    [selectedId, user?.locationAgentMap, user?.agentIds, agentsList],
  );

  const selectedAgent = useMemo(
    () =>
      agentOptionsForSelectedLocation.find(a => a.id === selectedAgentId) ||
      null,
    [agentOptionsForSelectedLocation, selectedAgentId],
  );

  const handleSelectLocation = (option: GeoLocationOption) => {
    const allowedIds = user?.geoLocationIds || [];
    if (!allowedIds.includes(option.id)) {
      setSwitchError('You are not authorized to access this location.');
      return;
    }
    setSwitchError(null);
    setSelectedId(option.id);
    setDropdownOpen(false);

    const nextAgents = buildAgentOptionsForLocation(
      option.id,
      user?.locationAgentMap,
      user?.agentIds || [],
      agentsList,
    );
    if (
      user?.agentId !== undefined &&
      option.id === user.geoLocationId &&
      nextAgents.some(a => a.id === user.agentId)
    ) {
      setSelectedAgentId(user.agentId);
    } else if (nextAgents.length > 0) {
      setSelectedAgentId(nextAgents[0].id);
    } else {
      setSelectedAgentId(null);
    }
  };

  const handleSelectAgent = (agent: AgentOption) => {
    setSwitchError(null);
    setSelectedAgentId(agent.id);
  };

  const handleConfirm = () => {
    if (!isLoggedIn || !user) {
      setSwitchError('You must be signed in to switch locations.');
      return;
    }
    if (selectedId === null) {
      setSwitchError('Please select a location.');
      return;
    }

    const chosenLocation = locations.find(loc => loc.id === selectedId);
    const allowedIds = user.geoLocationIds || [];
    if (!chosenLocation || !allowedIds.includes(selectedId)) {
      setSwitchError('Selected location is not authorized for your account.');
      return;
    }
    if (!setActiveGeoLocation) {
      setSwitchError('Location switching is currently unavailable.');
      return;
    }

    const switched = setActiveGeoLocation(
      chosenLocation.id,
      chosenLocation,
      selectedAgent || undefined,
    );
    if (!switched) {
      setSwitchError('Unable to switch to the selected workspace.');
      return;
    }

    onLocationChanged?.(chosenLocation, selectedAgent || undefined);
    onClose();
  };

  const isConfirmDisabled =
    loading ||
    !!errorMessage ||
    selectedId === null ||
    locations.length === 0;

  const agentCount = agentOptionsForSelectedLocation.length;
  const agentCountLabel = `${agentCount} ${agentCount === 1 ? 'agent' : 'agents'}`;
  const cardWidth = Math.min(windowWidth * 0.92, 480);
  const cardMaxHeight = Math.min(windowHeight * 0.86, 620);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View
          style={[
            styles.overlay,
            { paddingBottom: Math.max(insets.bottom, spacing.base) },
          ]}
        >
          <TouchableWithoutFeedback>
            <View
              testID="change-location-modal"
              style={[
                styles.modalCard,
                { width: cardWidth, maxHeight: cardMaxHeight },
              ]}
            >
              {/* Header */}
              <View style={styles.headerRow}>
                <View style={styles.headerLeft}>
                  <View style={styles.headerIconBadge}>
                    <BriefcaseIcon size={22} color="#FFFFFF" />
                  </View>
                  <View style={styles.headerTextGroup}>
                    <Text style={styles.title}>Workspace Selection</Text>
                    <Text style={styles.subtitle}>
                      Choose your location and agent
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  testID="change-location-close-btn"
                  style={styles.closeBtn}
                  onPress={onClose}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <CloseIcon size={16} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <View style={styles.headerDivider} />

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.bodyContent}
                keyboardShouldPersistTaps="handled"
              >
                {/* Validation Error */}
                {switchError ? (
                  <View
                    testID="location-switch-error"
                    style={styles.switchErrorBanner}
                  >
                    <Text style={styles.switchErrorText}>{switchError}</Text>
                  </View>
                ) : null}

                {loading ? (
                  <View
                    testID="location-loading-state"
                    style={styles.stateContainer}
                  >
                    <ActivityIndicator size="large" color={colors.brandGreen} />
                    <Text style={styles.stateText}>Loading workspace...</Text>
                  </View>
                ) : errorMessage ? (
                  <View
                    testID="location-error-state"
                    style={styles.stateContainer}
                  >
                    <Text style={styles.errorTitle}>
                      Failed to load locations
                    </Text>
                    <Text style={styles.errorSubtitle}>{errorMessage}</Text>
                    <TouchableOpacity
                      testID="location-retry-btn"
                      style={styles.retryBtn}
                      onPress={loadWorkspaceData}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.retryBtnText}>Retry</Text>
                    </TouchableOpacity>
                  </View>
                ) : locations.length === 0 ? (
                  <View
                    testID="location-empty-state"
                    style={styles.stateContainer}
                  >
                    <Text style={styles.emptyTitle}>
                      No accessible locations found
                    </Text>
                    <Text style={styles.emptySubtitle}>
                      Your account has no assigned working locations.
                    </Text>
                  </View>
                ) : (
                  <>
                    {/* LOCATION SECTION */}
                    <Text style={styles.sectionLabel}>LOCATION</Text>

                    <View style={styles.dropdownWrapper}>
                      <View style={styles.floatingLabelBadge}>
                        <Text style={styles.floatingLabelText}>
                          Select Location
                        </Text>
                      </View>
                      <TouchableOpacity
                        testID="location-dropdown-trigger"
                        style={[
                          styles.dropdownTrigger,
                          dropdownOpen && styles.dropdownTriggerActive,
                        ]}
                        onPress={() => setDropdownOpen(prev => !prev)}
                        activeOpacity={0.75}
                      >
                        <View style={styles.dropdownLeft}>
                          <PinIcon size={18} color={colors.textSecondary} />
                          <Text
                            style={styles.dropdownSelectedText}
                            numberOfLines={1}
                          >
                            {selectedLocation?.name || 'Select Location'}
                          </Text>
                        </View>
                        <View style={styles.dropdownRight}>
                          <View style={styles.agentCountChip}>
                            <Text style={styles.agentCountChipText}>
                              {agentCountLabel}
                            </Text>
                          </View>
                          {dropdownOpen ? (
                            <ChevronUpIcon size={12} color={colors.textMuted} />
                          ) : (
                            <ChevronDownIcon size={12} color={colors.textMuted} />
                          )}
                        </View>
                      </TouchableOpacity>

                      {/* Inline dropdown options */}
                      {dropdownOpen ? (
                        <View testID="location-list" style={styles.dropdownMenu}>
                          {locations.map(item => {
                            const isSelected = item.id === selectedId;
                            const count = buildAgentOptionsForLocation(
                              item.id,
                              user?.locationAgentMap,
                              user?.agentIds || [],
                              agentsList,
                            ).length;
                            return (
                              <TouchableOpacity
                                key={item.id}
                                testID={`location-option-${item.id}`}
                                style={[
                                  styles.dropdownOption,
                                  isSelected && styles.dropdownOptionSelected,
                                ]}
                                onPress={() => handleSelectLocation(item)}
                                activeOpacity={0.75}
                              >
                                <View style={styles.dropdownOptionLeft}>
                                  <PinIcon
                                    size={16}
                                    color={
                                      isSelected
                                        ? colors.brandGreen
                                        : colors.textMuted
                                    }
                                  />
                                  <Text
                                    style={[
                                      styles.dropdownOptionText,
                                      isSelected &&
                                        styles.dropdownOptionTextSelected,
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {item.name}
                                  </Text>
                                </View>
                                <View style={styles.dropdownOptionRight}>
                                  <Text style={styles.dropdownOptionCount}>
                                    {count} {count === 1 ? 'agent' : 'agents'}
                                  </Text>
                                  {isSelected ? (
                                    <View
                                      testID={`location-selected-indicator-${item.id}`}
                                      style={styles.locationSelectedDot}
                                    >
                                      <CheckmarkIcon
                                        size={9}
                                        color={colors.brandGreen}
                                      />
                                    </View>
                                  ) : null}
                                </View>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>

                    {/* AGENT SECTION */}
                    <View style={styles.agentSectionHeader}>
                      <View style={styles.agentHeaderLeft}>
                        <Text style={styles.sectionLabelInline}>AGENT</Text>
                        <View style={styles.agentCountBadge}>
                          <Text style={styles.agentCountBadgeText}>
                            {agentCount}
                          </Text>
                        </View>
                      </View>
                      {selectedAgent ? (
                        <View style={styles.selectedStatusPill}>
                          <Text style={styles.selectedStatusPillText}>
                            Selected
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {agentOptionsForSelectedLocation.length === 0 ? (
                      <View style={styles.emptyAgentBox}>
                        <Text style={styles.emptyAgentText}>
                          No agent assigned for this location.
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.agentList}>
                        {agentOptionsForSelectedLocation.map(agent => {
                          const isSelected = agent.id === selectedAgentId;
                          return (
                            <TouchableOpacity
                              key={agent.id}
                              testID={`agent-option-${agent.id}`}
                              style={[
                                styles.agentCard,
                                isSelected && styles.agentCardSelected,
                              ]}
                              onPress={() => handleSelectAgent(agent)}
                              activeOpacity={0.8}
                            >
                              <View
                                style={[
                                  styles.agentCheckBox,
                                  isSelected && styles.agentCheckBoxSelected,
                                ]}
                              >
                                {isSelected ? (
                                  <CheckmarkIcon size={13} color="#FFFFFF" />
                                ) : null}
                              </View>
                              <View style={styles.agentInfo}>
                                <Text
                                  style={[
                                    styles.agentNameText,
                                    isSelected && styles.agentNameTextSelected,
                                  ]}
                                  numberOfLines={1}
                                  ellipsizeMode="tail"
                                >
                                  {agent.name}
                                </Text>
                                {agent.code ? (
                                  <Text
                                    style={styles.agentCodeText}
                                    numberOfLines={1}
                                  >
                                    {agent.code}
                                  </Text>
                                ) : null}
                              </View>
                              <View
                                style={[
                                  styles.agentActivePill,
                                  isSelected && styles.agentActivePillSelected,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.agentActivePillText,
                                    isSelected &&
                                      styles.agentActivePillTextSelected,
                                  ]}
                                >
                                  {agent.isActive === false
                                    ? 'Inactive'
                                    : 'Active'}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </>
                )}
              </ScrollView>

              {/* Footer Actions */}
              <View style={styles.footerRow}>
                <TouchableOpacity
                  testID="change-location-cancel-btn"
                  style={styles.cancelBtn}
                  onPress={onClose}
                  activeOpacity={0.75}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="change-location-confirm-btn"
                  style={[
                    styles.confirmBtn,
                    isConfirmDisabled && styles.confirmBtnDisabled,
                  ]}
                  onPress={handleConfirm}
                  disabled={isConfirmDisabled}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.confirmBtnText,
                      isConfirmDisabled && styles.confirmBtnTextDisabled,
                    ]}
                  >
                    Confirm
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.base,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl + 4,
    overflow: 'hidden',
    ...shadows.modal,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.sm,
  },
  headerIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.brandGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  headerTextGroup: {
    flex: 1,
  },
  title: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    padding: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  headerDivider: {
    height: 1,
    backgroundColor: colors.borderLight,
  },
  bodyContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  switchErrorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  switchErrorText: {
    fontSize: typography.fontSize.sm,
    color: colors.statusDanger,
    fontWeight: typography.fontWeight.medium,
  },
  sectionLabel: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    color: colors.textMuted,
    letterSpacing: 0.7,
    marginBottom: spacing.md,
  },
  sectionLabelInline: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    color: colors.textMuted,
    letterSpacing: 0.7,
  },
  dropdownWrapper: {
    position: 'relative',
    marginBottom: spacing.lg,
  },
  floatingLabelBadge: {
    position: 'absolute',
    top: -8,
    left: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 5,
    zIndex: 2,
  },
  floatingLabelText: {
    fontSize: 11,
    fontWeight: typography.fontWeight.medium,
    color: colors.textMuted,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 50,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md + 2,
    borderWidth: 1.5,
    borderColor: colors.borderMedium,
    backgroundColor: '#FFFFFF',
  },
  dropdownTriggerActive: {
    borderColor: colors.brandGreen,
  },
  dropdownLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  dropdownSelectedText: {
    flex: 1,
    marginLeft: spacing.sm,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
    letterSpacing: 0.3,
  },
  dropdownRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  agentCountChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: borderRadius.sm + 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  agentCountChipText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semiBold,
    color: colors.textSecondary,
  },
  dropdownMenu: {
    marginTop: spacing.xs + 2,
    borderRadius: borderRadius.md + 2,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    ...shadows.card,
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownOptionSelected: {
    backgroundColor: '#F0FDF4',
  },
  dropdownOptionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  dropdownOptionText: {
    flex: 1,
    marginLeft: spacing.sm,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.medium,
    color: colors.textPrimary,
  },
  dropdownOptionTextSelected: {
    fontWeight: typography.fontWeight.bold,
    color: colors.brandGreenDark,
  },
  dropdownOptionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dropdownOptionCount: {
    fontSize: typography.fontSize.xs,
    color: colors.textMuted,
    fontWeight: typography.fontWeight.medium,
  },
  locationSelectedDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.brandGreenLight,
    borderWidth: 1.5,
    borderColor: colors.brandGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agentSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm + 2,
  },
  agentHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  agentCountBadge: {
    backgroundColor: colors.brandGreenLight,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  agentCountBadgeText: {
    fontSize: 11,
    fontWeight: typography.fontWeight.bold,
    color: colors.brandGreenDark,
  },
  selectedStatusPill: {
    borderWidth: 1,
    borderColor: colors.brandGreen,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  selectedStatusPillText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semiBold,
    color: colors.brandGreen,
  },
  agentList: {
    gap: spacing.sm,
  },
  agentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.lg,
    backgroundColor: '#FFFFFF',
    padding: spacing.md,
  },
  agentCardSelected: {
    borderColor: colors.brandGreen,
    backgroundColor: '#F0FDF4',
  },
  agentCheckBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  agentCheckBoxSelected: {
    backgroundColor: colors.brandGreen,
  },
  agentInfo: {
    flex: 1,
    marginRight: spacing.sm,
  },
  agentNameText: {
    fontSize: typography.fontSize.sm + 1,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
    letterSpacing: 0.2,
  },
  agentNameTextSelected: {
    color: colors.brandGreenDark,
  },
  agentCodeText: {
    fontSize: typography.fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
    fontWeight: typography.fontWeight.medium,
  },
  agentActivePill: {
    backgroundColor: '#F1F5F9',
    borderRadius: borderRadius.sm + 2,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  agentActivePillSelected: {
    backgroundColor: colors.brandGreenLight,
  },
  agentActivePillText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semiBold,
    color: colors.textSecondary,
  },
  agentActivePillTextSelected: {
    color: colors.brandGreenDark,
  },
  emptyAgentBox: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  emptyAgentText: {
    fontSize: typography.fontSize.sm,
    color: colors.textMuted,
  },
  stateContainer: {
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateText: {
    marginTop: spacing.sm,
    fontSize: typography.fontSize.sm,
    color: colors.textMuted,
  },
  errorTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semiBold,
    color: colors.statusDanger,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  errorSubtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  retryBtn: {
    backgroundColor: colors.brandGreen,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semiBold,
  },
  emptyTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semiBold,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.textMuted,
    textAlign: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: borderRadius.md + 2,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semiBold,
    color: colors.textPrimary,
  },
  confirmBtn: {
    flex: 1,
    height: 44,
    borderRadius: borderRadius.md + 2,
    backgroundColor: colors.brandGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnDisabled: {
    backgroundColor: colors.buttonDisabledBg,
  },
  confirmBtnText: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semiBold,
    color: '#FFFFFF',
  },
  confirmBtnTextDisabled: {
    color: colors.buttonDisabledText,
  },
});
