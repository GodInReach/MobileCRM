import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SrrRecord, SrrStatus } from '../../../types';
import { colors, typography, spacing, borderRadius } from '../../../theme';

export type SrrSortColumn =
  | 'srrNo'
  | 'principal'
  | 'salesPic'
  | 'serviceType'
  | 'status'
  | 'approvedBy'
  | 'approvedDate';

export type SortDirection = 'asc' | 'desc';

interface SrrRecordsTableProps {
  records: SrrRecord[];
  refreshing: boolean;
  onRefresh: () => void;
  onRecordPress: (record: SrrRecord) => void;
  flatListRef?: React.RefObject<FlatList<SrrRecord> | null>;
  stickySrrNo?: boolean;
}

const STICKY_COL_WIDTH = 124;
const SCROLLABLE_MIN_WIDTH = 592;
const FULL_MIN_WIDTH = STICKY_COL_WIDTH + SCROLLABLE_MIN_WIDTH;
const HEADER_HEIGHT = 42;
const ROW_HEIGHT = 48;

interface ColumnDef {
  key: SrrSortColumn;
  label: string;
  styleKey:
    | 'colSrrNo'
    | 'colPrincipal'
    | 'colSalesPic'
    | 'colServiceType'
    | 'colStatus'
    | 'colApprovedBy'
    | 'colApprovedDate';
}

const ALL_COLUMNS: ColumnDef[] = [
  { key: 'srrNo', label: 'SRR No', styleKey: 'colSrrNo' },
  { key: 'principal', label: 'Principal', styleKey: 'colPrincipal' },
  { key: 'salesPic', label: 'Sales PIC', styleKey: 'colSalesPic' },
  { key: 'serviceType', label: 'Service Type', styleKey: 'colServiceType' },
  { key: 'status', label: 'Status', styleKey: 'colStatus' },
  { key: 'approvedBy', label: 'Approved By', styleKey: 'colApprovedBy' },
  { key: 'approvedDate', label: 'Approved Date', styleKey: 'colApprovedDate' },
];

const SCROLLABLE_COLUMNS = ALL_COLUMNS.slice(1);

function getStatusPillColors(status: SrrStatus): { bg: string; text: string } {
  switch (status) {
    case 'Approved':
      return { bg: '#22C55E', text: '#FFFFFF' };
    case 'Rejected':
      return { bg: '#EF4444', text: '#FFFFFF' };
    case 'Requoted':
      return { bg: '#F59E0B', text: '#FFFFFF' };
    case 'Pending':
    default:
      return { bg: '#E2E8F0', text: '#334155' };
  }
}

function parseSlashDateToTimestamp(raw?: string | null): number | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === '-') return null;
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]) - 1;
    const year = Number(slashMatch[3]);
    return new Date(year, month, day).getTime();
  }
  const parsed = new Date(trimmed).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

function compareRecords(
  a: SrrRecord,
  b: SrrRecord,
  column: SrrSortColumn,
  direction: SortDirection,
): number {
  const factor = direction === 'asc' ? 1 : -1;

  if (column === 'approvedDate') {
    const tsA = parseSlashDateToTimestamp(a.approvedDate);
    const tsB = parseSlashDateToTimestamp(b.approvedDate);
    if (tsA === null && tsB === null) return 0;
    if (tsA === null) return 1;
    if (tsB === null) return -1;
    return (tsA - tsB) * factor;
  }

  const getVal = (rec: SrrRecord): string => {
    const raw = rec[column];
    return raw && String(raw).trim() !== '-' ? String(raw).trim() : '';
  };

  const valA = getVal(a);
  const valB = getVal(b);
  if (!valA && !valB) return 0;
  if (!valA) return 1;
  if (!valB) return -1;
  return valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' }) * factor;
}

export const SrrRecordsTable: React.FC<SrrRecordsTableProps> = ({
  records,
  refreshing,
  onRefresh,
  onRecordPress,
  flatListRef,
  stickySrrNo = false,
}) => {
  const [sortColumn, setSortColumn] = useState<SrrSortColumn | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSortPress = (col: SrrSortColumn) => {
    if (sortColumn === col) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDirection('asc');
    }
  };

  const sortedRecords = useMemo(() => {
    if (!sortColumn) {
      return records;
    }
    return [...records].sort((a, b) =>
      compareRecords(a, b, sortColumn, sortDirection),
    );
  }, [records, sortColumn, sortDirection]);

  const renderHeaderCell = (
    col: ColumnDef,
    isStickyCell: boolean = false,
    isLast: boolean = false,
  ) => {
    const isActive = sortColumn === col.key;
    const arrow = isActive ? (sortDirection === 'asc' ? ' ▲' : ' ▼') : '';

    return (
      <TouchableOpacity
        key={col.key}
        testID={`srr-sort-${col.key}`}
        style={[
          styles.headerCell,
          !isLast && styles.headerCellDivider,
          isStickyCell ? styles.colStickySrrNo : styles[col.styleKey],
        ]}
        onPress={() => handleSortPress(col.key)}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={`Sort by ${col.label}`}
      >
        <Text
          style={[styles.headerText, isActive && styles.headerTextActive]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {col.label}
          {arrow}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderDataCells = (item: SrrRecord, columns: ColumnDef[]) => {
    const statusColors = getStatusPillColors(item.status);
    return columns.map((col, idx) => {
      const isLast = idx === columns.length - 1;
      if (col.key === 'srrNo') {
        return (
          <View
            key={col.key}
            style={[
              styles.cell,
              !isLast && styles.cellDivider,
              styles.colSrrNo,
            ]}
          >
            <Text
              style={styles.srrNoText}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {item.srrNo}
            </Text>
          </View>
        );
      }
      if (col.key === 'status') {
        return (
          <View
            key={col.key}
            style={[
              styles.cell,
              !isLast && styles.cellDivider,
              styles.colStatus,
            ]}
          >
            <View
              style={[styles.statusPill, { backgroundColor: statusColors.bg }]}
            >
              <Text
                style={[styles.statusPillText, { color: statusColors.text }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {item.status}
              </Text>
            </View>
          </View>
        );
      }
      const value = item[col.key] || '-';
      return (
        <View
          key={col.key}
          style={[
            styles.cell,
            !isLast && styles.cellDivider,
            styles[col.styleKey],
          ]}
        >
          <Text
            style={styles.cellText}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {value}
          </Text>
        </View>
      );
    });
  };

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyTitle}>No SRR records found</Text>
      <Text style={styles.emptySubtitle}>
        Try adjusting your search query or filter selection.
      </Text>
    </View>
  );

  // MODE 1: Sticky SRR No column pinned on the left; remaining columns scroll horizontally
  if (stickySrrNo) {
    return (
      <View
        style={styles.tableCard}
        testID="srr-records-table"
        accessibilityState={{ expanded: true }}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={
            sortedRecords.length === 0 ? styles.emptyListContent : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.brandGreen]}
            />
          }
        >
          {sortedRecords.length === 0 ? (
            <>
              <View style={styles.headerRow}>
                {renderHeaderCell(ALL_COLUMNS[0], true)}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.horizontalScroll}
                  contentContainerStyle={styles.horizontalContent}
                >
                  <View style={styles.scrollableHeaderInner}>
                    {SCROLLABLE_COLUMNS.map((col, idx) =>
                      renderHeaderCell(
                        col,
                        false,
                        idx === SCROLLABLE_COLUMNS.length - 1,
                      ),
                    )}
                  </View>
                </ScrollView>
              </View>
              {renderEmptyState()}
            </>
          ) : (
            <View style={styles.stickySplitRow}>
              {/* Fixed left pane: SRR No column */}
              <View style={styles.stickyLeftPane} testID="srr-sticky-column">
                <View style={styles.stickyHeaderBox}>
                  {renderHeaderCell(ALL_COLUMNS[0], true, true)}
                </View>
                {sortedRecords.map((item, index) => {
                  const isEven = index % 2 === 1;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      testID={`srr-record-${item.id}`}
                      style={[
                        styles.stickyCellRow,
                        isEven && styles.rowAlt,
                      ]}
                      onPress={() => onRecordPress(item)}
                      activeOpacity={0.65}
                      accessibilityRole="button"
                      accessibilityLabel={`Open SRR ${item.srrNo}`}
                    >
                      <Text
                        style={styles.srrNoText}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {item.srrNo}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Horizontally scrollable right pane: all other columns */}
              <ScrollView
                testID="srr-table-horizontal-scroll"
                horizontal
                showsHorizontalScrollIndicator
                bounces={false}
                style={styles.horizontalScroll}
                contentContainerStyle={styles.horizontalContent}
              >
                <View style={styles.scrollableTableInner}>
                  <View style={styles.headerRowRight}>
                    {SCROLLABLE_COLUMNS.map((col, idx) =>
                      renderHeaderCell(
                        col,
                        false,
                        idx === SCROLLABLE_COLUMNS.length - 1,
                      ),
                    )}
                  </View>
                  {sortedRecords.map((item, index) => {
                    const isEven = index % 2 === 1;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[styles.rowRight, isEven && styles.rowAlt]}
                        onPress={() => onRecordPress(item)}
                        activeOpacity={0.65}
                      >
                        {renderDataCells(item, SCROLLABLE_COLUMNS)}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          )}
        </ScrollView>
      </View>
    );
  }

  // MODE 2: Standard horizontally scrollable table (all 7 columns scroll together)
  const renderRow = ({ item, index }: { item: SrrRecord; index: number }) => {
    const isEven = index % 2 === 1;

    return (
      <TouchableOpacity
        testID={`srr-record-${item.id}`}
        style={[styles.row, isEven && styles.rowAlt]}
        onPress={() => onRecordPress(item)}
        activeOpacity={0.65}
        accessibilityRole="button"
        accessibilityLabel={`Open SRR ${item.srrNo}`}
      >
        {renderDataCells(item, ALL_COLUMNS)}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.tableCard} testID="srr-records-table">
      <ScrollView
        testID="srr-table-horizontal-scroll"
        horizontal
        showsHorizontalScrollIndicator
        bounces={false}
        style={styles.horizontalScroll}
        contentContainerStyle={styles.horizontalContent}
      >
        <View style={styles.tableInner}>
          {/* Sticky Navy Header */}
          <View style={styles.headerRow}>
            {ALL_COLUMNS.map((col, idx) =>
              renderHeaderCell(col, false, idx === ALL_COLUMNS.length - 1),
            )}
          </View>

          {/* Vertically Scrollable Rows */}
          <FlatList
            ref={flatListRef}
            data={sortedRecords}
            keyExtractor={item => item.id}
            renderItem={renderRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={
              sortedRecords.length === 0 ? styles.emptyListContent : undefined
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.brandGreen]}
              />
            }
            ListEmptyComponent={renderEmptyState}
          />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  tableCard: {
    flex: 1,
    marginHorizontal: spacing.md,
    marginBottom: spacing.xs,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
  },
  horizontalScroll: {
    flex: 1,
  },
  horizontalContent: {
    flexGrow: 1,
  },
  tableInner: {
    flex: 1,
    minWidth: FULL_MIN_WIDTH,
  },
  stickySplitRow: {
    flexDirection: 'row',
    flex: 1,
  },
  stickyLeftPane: {
    width: STICKY_COL_WIDTH,
    borderRightWidth: 1.5,
    borderRightColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    zIndex: 2,
  },
  stickyHeaderBox: {
    height: HEADER_HEIGHT,
    backgroundColor: '#0A3B7A',
    justifyContent: 'center',
  },
  stickyCellRow: {
    height: ROW_HEIGHT,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    overflow: 'hidden',
  },
  scrollableTableInner: {
    flex: 1,
    minWidth: SCROLLABLE_MIN_WIDTH,
  },
  scrollableHeaderInner: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: SCROLLABLE_MIN_WIDTH,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A3B7A',
    height: HEADER_HEIGHT,
  },
  headerRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A3B7A',
    height: HEADER_HEIGHT,
  },
  headerCell: {
    height: HEADER_HEIGHT,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  headerCellDivider: {
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.2)',
  },
  headerText: {
    fontSize: typography.fontSize.xs + 1,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
  headerTextActive: {
    color: '#BBF7D0',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ROW_HEIGHT,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ROW_HEIGHT,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  rowAlt: {
    backgroundColor: '#FAFBFD',
  },
  cell: {
    height: ROW_HEIGHT,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cellDivider: {
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  srrNoText: {
    fontSize: typography.fontSize.xs + 1,
    fontWeight: typography.fontWeight.semiBold,
    color: colors.textPrimary,
  },
  cellText: {
    fontSize: typography.fontSize.xs + 1,
    color: colors.textPrimary,
  },
  statusPill: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: borderRadius.sm + 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    minWidth: 66,
    alignItems: 'center',
    overflow: 'hidden',
  },
  statusPillText: {
    fontSize: typography.fontSize.xs - 1,
    fontWeight: typography.fontWeight.bold,
  },
  colStickySrrNo: {
    width: STICKY_COL_WIDTH,
  },
  colSrrNo: {
    flex: 1.15,
    minWidth: STICKY_COL_WIDTH,
  },
  colPrincipal: {
    flex: 1.35,
    minWidth: 130,
  },
  colSalesPic: {
    flex: 0.9,
    minWidth: 86,
  },
  colServiceType: {
    flex: 0.85,
    minWidth: 92,
  },
  colStatus: {
    flex: 0.85,
    minWidth: 88,
  },
  colApprovedBy: {
    flex: 0.95,
    minWidth: 94,
  },
  colApprovedDate: {
    flex: 1,
    minWidth: 102,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  emptyContainer: {
    paddingVertical: 48,
    paddingHorizontal: spacing.lg,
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
  },
});
