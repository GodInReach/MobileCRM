import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TouchableWithoutFeedback,
} from 'react-native';
import { useAppInsets } from '../../hooks/useAppInsets';
import {
  ClipboardCheckIcon,
  SearchIcon,
  CloseIcon,
  FilterIcon,
  ChevronDownIcon,
  CheckmarkIcon,
  PinIcon,
  PinSmallIcon,
  LogoutIcon,
} from '../../components/icons/VectorIcons';
import { SrrMetricsHeader } from './srr/SrrMetricsHeader';
import { SrrRecordsTable } from './srr/SrrRecordsTable';
import { SrrDetailModal } from './srr/SrrDetailModal';
import { ConfirmLogoutModal } from '../../components/common/ConfirmLogoutModal';
import { srrService } from '../../services/srrService';
import { useAuth } from '../../context/AuthContext';
import { SrrRecord, SrrMetrics, SrrStatus, ApprovalDecisionPayload } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const STATUS_FILTER_MAP: Record<SrrStatus, number> = {
  Pending: 0,
  Approved: 1,
  Rejected: 2,
  Requoted: 3,
};

interface SsrApprovalScreenProps {
  onOpenMenu?: () => void;
  onOpenLocationModal?: () => void;
}

export const SsrApprovalScreen: React.FC<SsrApprovalScreenProps> = ({
  onOpenMenu,
  onOpenLocationModal,
}) => {
  const insets = useAppInsets();
  const { user, token, logout } = useAuth();

  const [records, setRecords] = useState<SrrRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [pageSizeMenuVisible, setPageSizeMenuVisible] = useState(false);
  const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);
  const [stickySrrColumn, setStickySrrColumn] = useState(false);
  const [metrics, setMetrics] = useState<SrrMetrics>({
    pending: 0,
    approved: 0,
    rejected: 0,
    requoted: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<SrrStatus | null>(null);

  // Selected Record for Detail Modal
  const [selectedRecord, setSelectedRecord] = useState<SrrRecord | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  const tenantId = user?.tenantId;
  const geoLocationId = user?.geoLocationId;
  const agentId = user?.agentId;

  const flatListRef = useRef<FlatList<SrrRecord> | null>(null);
  const dashboardRequestIdRef = useRef(0);
  const detailRequestIdRef = useRef(0);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setCurrentPage(1);
      setDebouncedSearch('');
      return;
    }
    const timer = setTimeout(() => {
      setCurrentPage(1);
      setDebouncedSearch(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset to page 1 whenever location/agent context changes
  useEffect(() => {
    setCurrentPage(1);
  }, [tenantId, geoLocationId, agentId]);

  const handleSelectFilter = (filter: SrrStatus | null) => {
    setCurrentPage(1);
    setActiveFilter(filter);
  };

  const statusFilterParam = activeFilter
    ? STATUS_FILTER_MAP[activeFilter]
    : undefined;

  const loadData = useCallback(async () => {
    const currentRequestId = ++dashboardRequestIdRef.current;

    if (!tenantId || geoLocationId === undefined) {
      setLoading(false);
      setRefreshing(false);
      setRecords([]);
      setTotalRecords(0);
      setMetrics({
        pending: 0,
        approved: 0,
        rejected: 0,
        requoted: 0,
        total: 0,
      });
      setErrorMessage(
        'Missing tenant or location configuration for your account.',
      );
      return;
    }

    setErrorMessage(null);
    try {
      const result = await srrService.getDashboard({
        tenantId,
        geoLocationId,
        token,
        agentId,
        statusFilter: statusFilterParam,
        search: debouncedSearch || undefined,
        page: currentPage,
        pageSize,
      });
      if (dashboardRequestIdRef.current !== currentRequestId) {
        return;
      }
      setRecords(result.records);
      setMetrics(result.metrics);
      setTotalRecords(result.total);
    } catch (err: any) {
      if (dashboardRequestIdRef.current !== currentRequestId) {
        return;
      }
      setErrorMessage(err?.message || 'Failed to load SRR approval data.');
    } finally {
      if (dashboardRequestIdRef.current === currentRequestId) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [
    tenantId,
    geoLocationId,
    token,
    agentId,
    statusFilterParam,
    debouncedSearch,
    currentPage,
    pageSize,
  ]);

  useEffect(() => {
    // Clear selected detail to prevent stale cross-location/page data
    detailRequestIdRef.current += 1;
    setSelectedRecord(null);
    setDetailVisible(false);
    setDetailLoading(false);
    setLoading(true);
    loadData();
  }, [loadData]);

  // Clear records immediately when location/agent context changes
  useEffect(() => {
    setRecords([]);
    setTotalRecords(0);
    setMetrics({
      pending: 0,
      approved: 0,
      rejected: 0,
      requoted: 0,
      total: 0,
    });
  }, [tenantId, geoLocationId, agentId]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleRecordPress = async (record: SrrRecord) => {
    setSelectedRecord(record);
    setDetailVisible(true);

    if (!tenantId || geoLocationId === undefined) {
      return;
    }

    const currentDetailId = ++detailRequestIdRef.current;
    setDetailLoading(true);
    try {
      const fullRecord = await srrService.getApprovalView({
        srrId: record.id,
        tenantId,
        geoLocationId,
        token,
        agentId,
      });
      if (detailRequestIdRef.current !== currentDetailId) {
        return;
      }
      setSelectedRecord({
        ...fullRecord,
        salesPic:
          fullRecord.salesPic && fullRecord.salesPic !== '-'
            ? fullRecord.salesPic
            : record.salesPic,
        approvedBy:
          fullRecord.approvedBy && fullRecord.approvedBy !== '-'
            ? fullRecord.approvedBy
            : record.approvedBy,
        approvedDate:
          fullRecord.approvedDate && fullRecord.approvedDate !== '-'
            ? fullRecord.approvedDate
            : record.approvedDate,
      });
    } catch (err) {
      // Keep summary record visible if detail fetch fails
      if (detailRequestIdRef.current === currentDetailId) {
        console.warn('Error fetching SRR approval detail:', err);
      }
    } finally {
      if (detailRequestIdRef.current === currentDetailId) {
        setDetailLoading(false);
      }
    }
  };

  const handleDecision = async (id: string, payload: ApprovalDecisionPayload) => {
    if (!tenantId || geoLocationId === undefined) {
      throw new Error('Missing tenant or location context.');
    }
    const modifiedBy = Number(user?.id || 0);
    await srrService.updateDecision({
      srrId: id,
      tenantId,
      geoLocationId,
      modifiedBy,
      token,
      payload,
    });
    await loadData();
  };

  // Apply client-side slice fallback only if backend/mock returned more than pageSize
  const paginatedRecords =
    records.length > pageSize
      ? records.slice((currentPage - 1) * pageSize, currentPage * pageSize)
      : records;

  const effectiveTotalRecords =
    records.length > pageSize ? records.length : totalRecords;
  const totalPages = Math.max(1, Math.ceil(effectiveTotalRecords / pageSize));
  const isFirstPage = currentPage <= 1;
  const isLastPage = currentPage >= totalPages;

  const handleSelectPageSize = (nextSize: number) => {
    setPageSizeMenuVisible(false);
    if (nextSize === pageSize) {
      return;
    }
    setPageSize(nextSize);
    setCurrentPage(1);
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) {
      return;
    }
    setCurrentPage(nextPage);
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  return (
    <View style={styles.container}>
      {/* 1. Green Enterprise Header Bar */}
      <View style={[styles.headerBar, { paddingTop: insets.top }]}>
        <View style={styles.headerContentRow}>
          <View style={styles.headerLeftGroup}>
            {onOpenMenu && (
              <TouchableOpacity
                testID="mobile-drawer-toggle"
                style={styles.headerMenuBtn}
                onPress={onOpenMenu}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <View style={styles.menuIconBar} />
                <View style={styles.menuIconBar} />
                <View style={styles.menuIconBar} />
              </TouchableOpacity>
            )}
            <View style={styles.headerTitleRow}>
              <ClipboardCheckIcon size={20} color="#FFFFFF" />
              <Text style={styles.headerTitle}>SRR Approval</Text>
            </View>
          </View>

          {onOpenLocationModal && (
            <View style={styles.headerRightGroup}>
              <TouchableOpacity
                testID="header-location-btn"
                style={styles.headerLocationChip}
                onPress={onOpenLocationModal}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Change workspace location and agent"
              >
                <PinIcon size={14} color="#FFFFFF" />
                <View style={styles.headerLocationTextWrap}>
                  <Text style={styles.headerLocationCity} numberOfLines={1}>
                    {user?.location || 'Location'}
                  </Text>
                  {user?.agentName ? (
                    <Text style={styles.headerLocationAgent} numberOfLines={1}>
                      {user.agentName}
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                testID="header-logout-btn"
                style={styles.headerLogoutBtn}
                onPress={() => setLogoutConfirmVisible(true)}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Sign Out"
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <LogoutIcon size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>

      {/* 2. Top Metric KPI Cards */}
      <SrrMetricsHeader
        metrics={metrics}
        activeFilter={activeFilter}
        onSelectFilter={handleSelectFilter}
      />

      {/* 3. Search & Count Bar */}
      <View style={styles.searchSection}>
        <View style={styles.countRow}>
          <Text style={styles.recordsCountText}>
            All Records (
            {debouncedSearch.length > 0 || activeFilter
              ? effectiveTotalRecords
              : metrics.total || effectiveTotalRecords}
            )
          </Text>
          {activeFilter && (
            <TouchableOpacity
              style={styles.activeFilterChip}
              onPress={() => handleSelectFilter(null)}
              activeOpacity={0.7}
            >
              <Text style={styles.activeFilterText}>Filtered: {activeFilter} ✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <SearchIcon size={18} color="#94A3B8" />
          <TextInput
            testID="srr-search-input"
            style={styles.searchInput}
            placeholder="Search by SRR No, Customer, Principal..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              style={styles.clearSearchBtn}
              onPress={() => setSearchQuery('')}
              activeOpacity={0.7}
            >
              <CloseIcon size={16} color="#64748B" />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            testID="srr-sticky-srr-toggle"
            style={[
              styles.stickyToggleBtn,
              stickySrrColumn && styles.stickyToggleBtnActive,
            ]}
            onPress={() => setStickySrrColumn(prev => !prev)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Toggle sticky SRR No column"
            accessibilityState={{ selected: stickySrrColumn }}
          >
            <PinSmallIcon
              size={14}
              color={stickySrrColumn ? colors.brandGreenDark : '#475569'}
            />
          </TouchableOpacity>
          <TouchableOpacity
            testID="srr-filter-cycle-btn"
            style={styles.filterIconBtn}
            onPress={() => {
              const order: Array<SrrStatus | null> = [
                null,
                'Pending',
                'Approved',
                'Rejected',
                'Requoted',
              ];
              const idx = order.indexOf(activeFilter);
              handleSelectFilter(order[(idx + 1) % order.length]);
            }}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Cycle status filter"
          >
            <FilterIcon size={18} color={activeFilter ? '#16A34A' : '#475569'} />
          </TouchableOpacity>
        </View>
      </View>

      {/* 4. Error Banner if API fails */}
      {errorMessage ? (
        <View style={styles.errorBanner} testID="srr-error-banner">
          <Text style={styles.errorBannerText}>{errorMessage}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              setLoading(true);
              loadData();
            }}
            activeOpacity={0.7}
            testID="srr-retry-button"
          >
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* 5. SRR Records Horizontally Scrollable Table */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#16A34A" />
        </View>
      ) : (
        <>
          <SrrRecordsTable
            records={paginatedRecords}
            refreshing={refreshing}
            onRefresh={onRefresh}
            onRecordPress={handleRecordPress}
            flatListRef={flatListRef}
            stickySrrNo={stickySrrColumn}
          />

          {effectiveTotalRecords > 0 && (
            <View
              testID="srr-pagination-bar"
              style={[
                styles.paginationBar,
                { paddingBottom: insets.bottom + spacing.sm },
              ]}
            >
              {/* Rows per page selector */}
              <View style={styles.pageSizeRow}>
                <Text style={styles.pageSizeLabel}>Rows:</Text>
                <TouchableOpacity
                  testID="srr-page-size-trigger"
                  style={styles.pageSizeSelector}
                  onPress={() => setPageSizeMenuVisible(true)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel="Rows per page"
                >
                  <Text style={styles.pageSizeValue}>{pageSize}</Text>
                  <ChevronDownIcon size={10} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              {/* Prev / Page Info / Next */}
              <View style={styles.paginationNavRow}>
                <TouchableOpacity
                  testID="srr-pagination-prev"
                  style={[
                    styles.pageBtn,
                    (isFirstPage || loading) && styles.pageBtnDisabled,
                  ]}
                  onPress={() => handlePageChange(currentPage - 1)}
                  disabled={isFirstPage || loading}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.pageBtnText,
                      (isFirstPage || loading) && styles.pageBtnTextDisabled,
                    ]}
                  >
                    Previous
                  </Text>
                </TouchableOpacity>

                <View style={styles.pageInfoContainer}>
                  <Text testID="srr-pagination-info" style={styles.pageInfoText}>
                    Page {currentPage} of {totalPages}
                  </Text>
                  <Text testID="srr-pagination-count" style={styles.pageCountText}>
                    {effectiveTotalRecords}{' '}
                    {effectiveTotalRecords === 1 ? 'record' : 'records'}
                  </Text>
                </View>

                <TouchableOpacity
                  testID="srr-pagination-next"
                  style={[
                    styles.pageBtn,
                    (isLastPage || loading) && styles.pageBtnDisabled,
                  ]}
                  onPress={() => handlePageChange(currentPage + 1)}
                  disabled={isLastPage || loading}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.pageBtnText,
                      (isLastPage || loading) && styles.pageBtnTextDisabled,
                    ]}
                  >
                    Next
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </>
      )}

      {/* Rows per page picker modal */}
      <Modal
        visible={pageSizeMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPageSizeMenuVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setPageSizeMenuVisible(false)}>
          <View style={styles.pageSizeOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.pageSizeMenu} testID="srr-page-size-menu">
                <Text style={styles.pageSizeMenuTitle}>Rows per page</Text>
                {PAGE_SIZE_OPTIONS.map(option => {
                  const isSelected = option === pageSize;
                  return (
                    <TouchableOpacity
                      key={option}
                      testID={`srr-page-size-option-${option}`}
                      style={[
                        styles.pageSizeOption,
                        isSelected && styles.pageSizeOptionSelected,
                      ]}
                      onPress={() => handleSelectPageSize(option)}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.pageSizeOptionText,
                          isSelected && styles.pageSizeOptionTextSelected,
                        ]}
                      >
                        {option} rows
                      </Text>
                      {isSelected ? (
                        <CheckmarkIcon size={13} color={colors.brandGreen} />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* 6. Detail Inspection & Decision Modal */}
      <SrrDetailModal
        visible={detailVisible}
        record={selectedRecord}
        loadingDetail={detailLoading}
        onClose={() => {
          setDetailVisible(false);
          setSelectedRecord(null);
        }}
        onDecision={handleDecision}
      />

      {/* 7. Logout Confirmation Modal */}
      <ConfirmLogoutModal
        visible={logoutConfirmVisible}
        onCancel={() => setLogoutConfirmVisible(false)}
        onConfirm={() => {
          setLogoutConfirmVisible(false);
          logout();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  headerBar: {
    backgroundColor: '#16A34A',
  },
  headerContentRow: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  headerLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    flexShrink: 1,
    justifyContent: 'flex-end',
  },
  headerLocationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    maxWidth: 190,
    gap: 6,
  },
  headerLocationTextWrap: {
    flexShrink: 1,
  },
  headerLocationCity: {
    fontSize: 12,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
    lineHeight: 14,
  },
  headerLocationAgent: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.88)',
    lineHeight: 12,
  },
  headerLogoutBtn: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMenuBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm + 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  menuIconBar: {
    width: 18,
    height: 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 1,
    marginVertical: 2,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  searchSection: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  countRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs + 2,
  },
  recordsCountText: {
    fontSize: typography.fontSize.sm + 1,
    fontWeight: typography.fontWeight.bold,
    color: colors.brandGreen,
  },
  activeFilterChip: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
  },
  activeFilterText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    color: '#15803D',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: spacing.md,
    height: 42,
  },
  searchInput: {
    flex: 1,
    marginLeft: spacing.sm,
    fontSize: typography.fontSize.sm + 1,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  clearSearchBtn: {
    padding: spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stickyToggleBtn: {
    marginLeft: spacing.xs,
    width: 30,
    height: 30,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stickyToggleBtnActive: {
    backgroundColor: '#DCFCE7',
    borderColor: colors.brandGreen,
  },
  filterIconBtn: {
    marginLeft: spacing.xs,
    padding: spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paginationBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  pageSizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  pageSizeLabel: {
    fontSize: typography.fontSize.xs + 1,
    color: colors.textMuted,
    fontWeight: typography.fontWeight.medium,
  },
  pageSizeSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    borderWidth: 1,
    borderColor: colors.borderMedium,
    borderRadius: borderRadius.sm + 2,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    minWidth: 56,
    justifyContent: 'space-between',
  },
  pageSizeValue: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
  },
  paginationNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
  pageBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.brandGreen,
    minWidth: 80,
    alignItems: 'center',
  },
  pageSizeOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  pageSizeMenu: {
    width: '100%',
    maxWidth: 240,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    ...shadows.modal,
  },
  pageSizeMenuTitle: {
    fontSize: typography.fontSize.sm + 1,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  pageSizeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: borderRadius.md,
  },
  pageSizeOptionSelected: {
    backgroundColor: '#F0FDF4',
  },
  pageSizeOptionText: {
    fontSize: typography.fontSize.base,
    color: colors.textPrimary,
    fontWeight: typography.fontWeight.medium,
  },
  pageSizeOptionTextSelected: {
    color: colors.brandGreenDark,
    fontWeight: typography.fontWeight.bold,
  },
  pageBtnDisabled: {
    backgroundColor: colors.buttonDisabledBg,
  },
  pageBtnText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
  },
  pageBtnTextDisabled: {
    color: colors.buttonDisabledText,
  },
  pageInfoContainer: {
    alignItems: 'center',
  },
  pageInfoText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
  },
  pageCountText: {
    fontSize: typography.fontSize.xs,
    color: colors.textMuted,
    marginTop: 1,
  },
  emptyContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: typography.fontSize.sm,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: borderRadius.md,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  errorBannerText: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    color: '#991B1B',
    fontWeight: typography.fontWeight.medium,
    marginRight: spacing.sm,
  },
  retryBtn: {
    backgroundColor: '#DC2626',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
});
