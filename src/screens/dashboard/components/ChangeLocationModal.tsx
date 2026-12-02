import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  useWindowDimensions,
} from 'react-native';
import {
  PinIcon,
  SearchIcon,
  CloseIcon,
  CheckmarkIcon,
} from '../../../components/icons/VectorIcons';
import { colors, typography, spacing, borderRadius, shadows } from '../../../theme';
import { useAuth } from '../../../context/AuthContext';
import { fetchAuthorizedUserLocationsApi } from '../../../services/api';
import { GeoLocationOption } from '../../../types';

interface ChangeLocationModalProps {
  visible: boolean;
  onClose: () => void;
  onLocationChanged?: (location: GeoLocationOption) => void;
}

export const ChangeLocationModal: React.FC<ChangeLocationModalProps> = ({
  visible,
  onClose,
  onLocationChanged,
}) => {
  const { user, token, isLoggedIn, setActiveGeoLocation } = useAuth();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const [locations, setLocations] = useState<GeoLocationOption[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const isFetchingRef = useRef(false);

  const loadLocations = useCallback(async () => {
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
      const authorizedLocations = await fetchAuthorizedUserLocationsApi({
        tenantId: user.tenantId,
        userId: user.id,
        geoLocationIds: user.geoLocationIds || [],
        token,
        geoLocationCountryMap: user.geoLocationCountryMap,
      });

      if (requestIdRef.current !== currentRequestId) {
        return;
      }

      setLocations(authorizedLocations);

      // Preselect active location if it's in the authorized list
      const activeId = user.geoLocationId;
      if (
        activeId !== undefined &&
        authorizedLocations.some(loc => loc.id === activeId)
      ) {
        setSelectedId(activeId);
      } else if (authorizedLocations.length > 0) {
        setSelectedId(authorizedLocations[0].id);
      } else {
        setSelectedId(null);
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
    token,
  ]);

  useEffect(() => {
    if (visible) {
      setSearchQuery('');
      setSwitchError(null);
      setSelectedId(user?.geoLocationId ?? null);
      loadLocations();
    } else {
      // Invalidate any in-flight load when modal closes
      requestIdRef.current += 1;
      isFetchingRef.current = false;
    }
  }, [visible, loadLocations, user?.geoLocationId]);

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return locations;
    }
    return locations.filter(
      loc =>
        loc.name.toLowerCase().includes(q) ||
        (loc.code && loc.code.toLowerCase().includes(q)) ||
        (loc.countryName && loc.countryName.toLowerCase().includes(q)),
    );
  }, [locations, searchQuery]);

  const handleSelectOption = (option: GeoLocationOption) => {
    const allowedIds = user?.geoLocationIds || [];
    if (!allowedIds.includes(option.id)) {
      setSwitchError('You are not authorized to access this location.');
      return;
    }
    setSwitchError(null);
    setSelectedId(option.id);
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

    const selectedOption = locations.find(loc => loc.id === selectedId);
    const allowedIds = user.geoLocationIds || [];

    if (!selectedOption || !allowedIds.includes(selectedId)) {
      setSwitchError('Selected location is not authorized for your account.');
      return;
    }

    if (!setActiveGeoLocation) {
      setSwitchError('Location switching is currently unavailable.');
      return;
    }

    const switched = setActiveGeoLocation(selectedOption.id, selectedOption);
    if (!switched) {
      setSwitchError('Unable to switch to the selected location.');
      return;
    }

    onLocationChanged?.(selectedOption);
    onClose();
  };

  const isConfirmDisabled =
    loading ||
    !!errorMessage ||
    selectedId === null ||
    locations.length === 0;

  const cardWidth = Math.min(windowWidth * 0.92, 440);
  const cardMaxHeight = Math.min(windowHeight * 0.84, 580);
  const listMaxHeight = Math.max(160, cardMaxHeight - 230);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.keyboardWrapper}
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
                  <View style={styles.headerTextGroup}>
                    <Text style={styles.title}>Change Location</Text>
                    <Text style={styles.subtitle}>
                      Select your working location
                    </Text>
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

                {/* Search Bar */}
                <View style={styles.searchBar}>
                  <SearchIcon size={16} color={colors.textPlaceholder} />
                  <TextInput
                    testID="location-search-input"
                    style={styles.searchInput}
                    placeholder="Search locations..."
                    placeholderTextColor={colors.textPlaceholder}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  {searchQuery.length > 0 && (
                    <TouchableOpacity
                      testID="location-search-clear-btn"
                      onPress={() => setSearchQuery('')}
                      activeOpacity={0.7}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <CloseIcon size={14} color={colors.textMuted} />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Switch validation error */}
                {switchError ? (
                  <View
                    testID="location-switch-error"
                    style={styles.switchErrorBanner}
                  >
                    <Text style={styles.switchErrorText}>{switchError}</Text>
                  </View>
                ) : null}

                {/* Body: Loading / Error / Empty / List */}
                <View style={[styles.listWrapper, { maxHeight: listMaxHeight }]}>
                  {loading ? (
                    <View
                      testID="location-loading-state"
                      style={styles.stateContainer}
                    >
                      <ActivityIndicator size="large" color={colors.brandGreen} />
                      <Text style={styles.stateText}>Loading locations...</Text>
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
                        onPress={loadLocations}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.retryBtnText}>Retry</Text>
                      </TouchableOpacity>
                    </View>
                  ) : filteredLocations.length === 0 ? (
                    <View
                      testID="location-empty-state"
                      style={styles.stateContainer}
                    >
                      <Text style={styles.emptyTitle}>
                        {locations.length === 0
                          ? 'No accessible locations found'
                          : 'No matching locations'}
                      </Text>
                      <Text style={styles.emptySubtitle}>
                        {locations.length === 0
                          ? 'Your account has no assigned working locations.'
                          : 'Try adjusting your search query.'}
                      </Text>
                    </View>
                  ) : (
                    <FlatList
                      testID="location-list"
                      data={filteredLocations}
                      keyExtractor={item => String(item.id)}
                      showsVerticalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={styles.listContent}
                      renderItem={({ item }) => {
                        const isSelected = item.id === selectedId;
                        return (
                          <TouchableOpacity
                            testID={`location-option-${item.id}`}
                            style={[
                              styles.optionRow,
                              isSelected && styles.optionRowSelected,
                            ]}
                            onPress={() => handleSelectOption(item)}
                            activeOpacity={0.75}
                          >
                            <View style={styles.optionLeft}>
                              <PinIcon
                                size={18}
                                color={
                                  isSelected
                                    ? colors.brandGreen
                                    : colors.textMuted
                                }
                              />
                              <Text
                                style={[
                                  styles.optionName,
                                  isSelected && styles.optionNameSelected,
                                ]}
                                numberOfLines={1}
                              >
                                {item.name}
                              </Text>
                            </View>

                            {isSelected ? (
                              <View
                                testID={`location-selected-indicator-${item.id}`}
                                style={styles.selectedCircle}
                              >
                                <CheckmarkIcon size={10} color={colors.brandGreen} />
                              </View>
                            ) : (
                              <View style={styles.unselectedCircle} />
                            )}
                          </TouchableOpacity>
                        );
                      }}
                    />
                  )}
                </View>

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
          </KeyboardAvoidingView>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.base,
  },
  keyboardWrapper: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.modal,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  headerTextGroup: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  title: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  closeBtn: {
    padding: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    height: 42,
    marginBottom: spacing.md,
  },
  searchInput: {
    flex: 1,
    marginLeft: spacing.sm,
    fontSize: typography.fontSize.base,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  switchErrorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  switchErrorText: {
    fontSize: typography.fontSize.sm,
    color: colors.statusDanger,
    fontWeight: typography.fontWeight.medium,
  },
  listWrapper: {
    minHeight: 120,
    marginBottom: spacing.base,
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  optionRowSelected: {
    borderColor: colors.brandGreen,
    backgroundColor: '#F0FDF4',
  },
  optionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  optionName: {
    flex: 1,
    marginLeft: spacing.sm + 2,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.medium,
    color: colors.textPrimary,
  },
  optionNameSelected: {
    fontWeight: typography.fontWeight.semiBold,
    color: colors.textPrimary,
  },
  selectedCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.brandGreen,
    backgroundColor: colors.brandGreenLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unselectedCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.textPlaceholder,
    opacity: 0.75,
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
  },
  cancelBtn: {
    flex: 1,
    height: 42,
    borderRadius: borderRadius.md,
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
    height: 42,
    borderRadius: borderRadius.md,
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
