import React from 'react';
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

interface SrrRecordsTableProps {
  records: SrrRecord[];
  refreshing: boolean;
  onRefresh: () => void;
  onRecordPress: (record: SrrRecord) => void;
  flatListRef?: React.RefObject<FlatList<SrrRecord> | null>;
}

const MIN_TABLE_WIDTH = 945;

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

export const SrrRecordsTable: React.FC<SrrRecordsTableProps> = ({
  records,
  refreshing,
  onRefresh,
  onRecordPress,
  flatListRef,
}) => {
  const renderRow = ({ item, index }: { item: SrrRecord; index: number }) => {
    const statusColors = getStatusPillColors(item.status);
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
        <View style={[styles.cell, styles.colSrrNo]}>
          <Text style={styles.srrNoText} numberOfLines={1}>
            {item.srrNo}
          </Text>
        </View>

        <View style={[styles.cell, styles.colPrincipal]}>
          <Text style={styles.cellText} numberOfLines={1}>
            {item.principal || '-'}
          </Text>
        </View>

        <View style={[styles.cell, styles.colSalesPic]}>
          <Text style={styles.cellText} numberOfLines={1}>
            {item.salesPic || '-'}
          </Text>
        </View>

        <View style={[styles.cell, styles.colServiceType]}>
          <Text style={styles.cellText} numberOfLines={1}>
            {item.serviceType || '-'}
          </Text>
        </View>

        <View style={[styles.cell, styles.colStatus]}>
          <View
            style={[styles.statusPill, { backgroundColor: statusColors.bg }]}
          >
            <Text style={[styles.statusPillText, { color: statusColors.text }]}>
              {item.status}
            </Text>
          </View>
        </View>

        <View style={[styles.cell, styles.colApprovedBy]}>
          <Text style={styles.cellText} numberOfLines={1}>
            {item.approvedBy || '-'}
          </Text>
        </View>

        <View style={[styles.cell, styles.colApprovedDate]}>
          <Text style={styles.cellText} numberOfLines={1}>
            {item.approvedDate || '-'}
          </Text>
        </View>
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
            <View style={[styles.headerCell, styles.colSrrNo]}>
              <Text style={styles.headerText}>SRR No</Text>
            </View>
            <View style={[styles.headerCell, styles.colPrincipal]}>
              <Text style={styles.headerText}>Principal</Text>
            </View>
            <View style={[styles.headerCell, styles.colSalesPic]}>
              <Text style={styles.headerText}>Sales PIC</Text>
            </View>
            <View style={[styles.headerCell, styles.colServiceType]}>
              <Text style={styles.headerText}>Service Type</Text>
            </View>
            <View style={[styles.headerCell, styles.colStatus]}>
              <Text style={styles.headerText}>Status</Text>
            </View>
            <View style={[styles.headerCell, styles.colApprovedBy]}>
              <Text style={styles.headerText}>Approved By</Text>
            </View>
            <View style={[styles.headerCell, styles.colApprovedDate]}>
              <Text style={styles.headerText}>Approved Date</Text>
            </View>
          </View>

          {/* Vertically Scrollable Rows */}
          <FlatList
            ref={flatListRef}
            data={records}
            keyExtractor={item => item.id}
            renderItem={renderRow}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={
              records.length === 0 ? styles.emptyListContent : undefined
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.brandGreen]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyTitle}>No SRR records found</Text>
                <Text style={styles.emptySubtitle}>
                  Try adjusting your search query or filter selection.
                </Text>
              </View>
            }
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
    minWidth: MIN_TABLE_WIDTH,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A3B7A',
    height: 44,
    paddingHorizontal: spacing.xs,
  },
  headerCell: {
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  headerText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: spacing.xs,
  },
  rowAlt: {
    backgroundColor: '#FAFBFD',
  },
  cell: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    justifyContent: 'center',
  },
  srrNoText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
    color: colors.textPrimary,
    letterSpacing: 0.2,
  },
  cellText: {
    fontSize: typography.fontSize.sm,
    color: colors.textPrimary,
  },
  statusPill: {
    alignSelf: 'flex-start',
    borderRadius: borderRadius.sm + 2,
    paddingHorizontal: spacing.md - 2,
    paddingVertical: 4,
    minWidth: 74,
    alignItems: 'center',
  },
  statusPillText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  colSrrNo: {
    flex: 1.2,
    minWidth: 155,
  },
  colPrincipal: {
    flex: 1.5,
    minWidth: 180,
  },
  colSalesPic: {
    flex: 1,
    minWidth: 120,
  },
  colServiceType: {
    flex: 0.9,
    minWidth: 115,
  },
  colStatus: {
    flex: 0.9,
    minWidth: 115,
  },
  colApprovedBy: {
    flex: 1,
    minWidth: 130,
  },
  colApprovedDate: {
    flex: 1,
    minWidth: 130,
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
