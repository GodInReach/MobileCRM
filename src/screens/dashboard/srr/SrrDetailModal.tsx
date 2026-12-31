import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useAppInsets } from '../../../hooks/useAppInsets';
import { useIsLandscapeOrWide } from '../../../hooks/useIsLandscapeOrWide';
import { useKeyboardHeight } from '../../../hooks/useKeyboardHeight';
import {
  CloseIcon,
  ClipboardCheckIcon,
  CheckmarkIcon,
  TimesCircleIcon,
  RequoteIcon,
  CalendarIcon,
  EditPenIcon,
} from '../../../components/icons/VectorIcons';
import { SrrRecord, SrrStatus, ApprovalDecisionPayload } from '../../../types';
import { validateRequoteValidityDate } from '../../../services/srrService';
import { colors, typography, spacing, borderRadius, shadows } from '../../../theme';

interface SrrDetailModalProps {
  visible: boolean;
  record: SrrRecord | null;
  loadingDetail?: boolean;
  onClose: () => void;
  onDecision: (id: string, payload: ApprovalDecisionPayload) => Promise<void>;
}

function getStatusBadgeStyle(status: SrrStatus): {
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case 'Approved':
      return { bg: '#DCFCE7', text: '#15803D', border: '#86EFAC' };
    case 'Rejected':
      return { bg: '#FEE2E2', text: '#B91C1C', border: '#FCA5A5' };
    case 'Requoted':
      return { bg: '#FEF3C7', text: '#B45309', border: '#FCD34D' };
    case 'Pending':
    default:
      return { bg: '#E2E8F0', text: '#334155', border: '#CBD5E1' };
  }
}

function formatNumber(value?: number): string {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return '-';
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function hasValue(val?: string | null): boolean {
  return Boolean(val && String(val).trim() && String(val).trim() !== '-');
}

export const SrrDetailModal: React.FC<SrrDetailModalProps> = ({
  visible,
  record,
  loadingDetail = false,
  onClose,
  onDecision,
}) => {
  const insets = useAppInsets();
  const isWide = useIsLandscapeOrWide(760);
  const { keyboardHeight, isKeyboardVisible } = useKeyboardHeight();
  const scrollViewRef = useRef<ScrollView | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollToDecisionFields = useCallback(() => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 150);
  }, []);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const [remarks, setRemarks] = useState('');
  const [validityDate, setValidityDate] = useState('');
  const [pendingDecision, setPendingDecision] = useState<
    'Approve' | 'Reject' | 'Requote' | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (record) {
      setRemarks(record.remarks || '');
      setValidityDate(hasValue(record.validity) ? record.validity : '');
    } else {
      setRemarks('');
      setValidityDate('');
    }
    setPendingDecision(null);
    setActionError(null);
  }, [record]);

  if (!record) return null;

  const statusBadge = getStatusBadgeStyle(record.status);
  const isApproved = record.status === 'Approved';
  const isRejected = record.status === 'Rejected';

  const reportError = (title: string, message: string) => {
    setActionError(message);
    if (Platform.OS !== 'web') {
      Alert.alert(title, message);
    }
  };

  const handleAction = (decision: 'Approve' | 'Reject' | 'Requote') => {
    if (isApproved || isSubmitting || pendingDecision) {
      return;
    }
    if (decision === 'Reject' && isRejected) {
      return;
    }
    setActionError(null);

    if (decision === 'Reject' && !remarks.trim()) {
      reportError('Remarks Required', 'Please enter remarks for rejecting the SRR.');
      return;
    }
    if (decision === 'Requote') {
      const check = validateRequoteValidityDate(validityDate);
      if (!check.valid) {
        reportError(
          'Invalid Validity Date',
          check.error || 'Please enter a valid validity date.',
        );
        return;
      }
    }

    // Ask for extra confirmation before making changes to the database
    setPendingDecision(decision);
  };

  const handleConfirmAction = async () => {
    if (!pendingDecision || isApproved) return;

    const decision = pendingDecision;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await onDecision(record.id, {
        decision,
        remarks: remarks.trim() || undefined,
        validityDate:
          decision === 'Requote' ? validityDate.trim() || undefined : undefined,
      });
      setPendingDecision(null);
      onClose();
    } catch (err: any) {
      setPendingDecision(null);
      reportError(
        'Error',
        err?.message || `Failed to ${decision.toLowerCase()} the SRR.`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      transparent={false}
    >
      <View style={styles.safeContainer}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.keyboardContainer,
            Platform.OS === 'android' && keyboardHeight > 0
              ? { paddingBottom: keyboardHeight }
              : null,
          ]}
        >
          {/* 1. Clean Enterprise Top Bar */}
          <View
            style={[
              styles.headerBar,
              { paddingTop: insets.top, height: 60 + insets.top },
            ]}
          >
            <View style={styles.headerLeft}>
              <ClipboardCheckIcon size={20} color="#FFFFFF" />
              <View>
                <Text style={styles.headerTitle}>SRR Approval</Text>
                <Text style={styles.headerSubtitle}>{record.srrNo}</Text>
              </View>
            </View>
            <TouchableOpacity
              testID="close-detail-modal"
              style={styles.closeBtn}
              onPress={onClose}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Close details"
            >
              <CloseIcon size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* 2. Scrollable Readable Body */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            contentContainerStyle={[
              styles.scrollContent,
              isWide && styles.scrollContentWide,
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={[styles.contentInner, isWide && styles.contentInnerWide]}>
              {loadingDetail ? (
                <View
                  style={styles.detailLoadingBanner}
                  testID="srr-detail-loading"
                >
                  <ActivityIndicator size="small" color={colors.brandGreen} />
                  <Text style={styles.detailLoadingText}>
                    Loading full SRR details...
                  </Text>
                </View>
              ) : null}

              {/* SUMMARY HERO CARD (High-contrast white card) */}
              <View style={styles.summaryCard}>
                <View style={styles.summaryTopRow}>
                  <View style={styles.summaryTitleBlock}>
                    <Text style={styles.metaCaption}>SRR NUMBER</Text>
                    <View style={styles.srrHeadlineRow}>
                      <Text style={styles.srrHeadline}>{record.srrNo}</Text>
                      {hasValue(record.serviceType) ? (
                        <View style={styles.serviceChip}>
                          <Text style={styles.serviceChipText}>
                            {record.serviceType}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: statusBadge.bg,
                        borderColor: statusBadge.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        { color: statusBadge.text },
                      ]}
                    >
                      {record.status}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardDivider} />

                {/* Customer & Principal — full readability, never truncated */}
                <View style={isWide ? styles.twoColRow : styles.stackedGroup}>
                  <View style={[styles.infoField, isWide && styles.colHalf]}>
                    <Text style={styles.fieldLabel}>Customer</Text>
                    <Text style={styles.fieldValueLarge}>
                      {record.customer || '-'}
                    </Text>
                  </View>
                  <View style={[styles.infoField, isWide && styles.colHalf]}>
                    <Text style={styles.fieldLabel}>Principal</Text>
                    <Text style={styles.fieldValueLarge}>
                      {record.principal || '-'}
                    </Text>
                  </View>
                </View>

                {/* Validity & Sales PIC */}
                <View style={styles.twoColRow}>
                  <View style={[styles.infoField, styles.colHalf]}>
                    <Text style={styles.fieldLabel}>Validity Till</Text>
                    <Text style={styles.fieldValue}>{record.validity || '-'}</Text>
                  </View>
                  <View style={[styles.infoField, styles.colHalf]}>
                    <Text style={styles.fieldLabel}>Sales PIC</Text>
                    <Text style={styles.fieldValue}>{record.salesPic || '-'}</Text>
                  </View>
                </View>

                {/* Approval audit row when already acted upon */}
                {hasValue(record.approvedBy) || hasValue(record.approvedDate) ? (
                  <View style={styles.twoColRow}>
                    <View style={[styles.infoField, styles.colHalf]}>
                      <Text style={styles.fieldLabel}>Approved By</Text>
                      <Text style={styles.fieldValue}>
                        {record.approvedBy || '-'}
                      </Text>
                    </View>
                    <View style={[styles.infoField, styles.colHalf]}>
                      <Text style={styles.fieldLabel}>Approved Date</Text>
                      <Text style={styles.fieldValue}>
                        {record.approvedDate || '-'}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {/* Existing Remarks callout */}
                {hasValue(record.remarks) ? (
                  <View style={styles.remarksCallout}>
                    <Text style={styles.remarksCalloutLabel}>Remarks</Text>
                    <Text style={styles.remarksCalloutText}>
                      {record.remarks}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* ROUTE & FREE DAYS CARD */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Route & Free Days</Text>

                <View style={styles.routeBox}>
                  <View style={styles.routeStepRow}>
                    <View style={styles.routeDotOrigin} />
                    <View style={styles.routeStepText}>
                      <Text style={styles.routeTag}>POR · Place of Receipt</Text>
                      <Text style={styles.routeName}>{record.por || '-'}</Text>
                    </View>
                  </View>

                  <View style={styles.routeLine} />

                  <View style={styles.routeStepRow}>
                    <View style={styles.routeDotOrigin} />
                    <View style={styles.routeStepText}>
                      <Text style={styles.routeTag}>POL · Port of Loading</Text>
                      <Text style={styles.routeName}>{record.pol || '-'}</Text>
                    </View>
                  </View>

                  <View style={styles.routeLine} />

                  <View style={styles.routeStepRow}>
                    <View style={styles.routeDotDest} />
                    <View style={styles.routeStepText}>
                      <Text style={styles.routeTag}>
                        POD · Port of Discharge
                      </Text>
                      <Text style={styles.routeName}>{record.pod || '-'}</Text>
                    </View>
                  </View>

                  <View style={styles.routeLine} />

                  <View style={styles.routeStepRow}>
                    <View style={styles.routeDotDest} />
                    <View style={styles.routeStepText}>
                      <Text style={styles.routeTag}>
                        FPOD · Final Destination
                      </Text>
                      <Text style={styles.routeName}>{record.fpod || '-'}</Text>
                    </View>
                  </View>
                </View>

                {/* Free Days 2x2 Grid */}
                <Text style={styles.subSectionLabel}>Free Days</Text>
                <View style={styles.freeDaysGrid}>
                  <View style={styles.freeDayTile}>
                    <Text style={styles.freeDayLabel}>Detention (Export)</Text>
                    <Text style={styles.freeDayValue}>
                      {record.freeDays.detentionExport || '-'}
                    </Text>
                  </View>
                  <View style={styles.freeDayTile}>
                    <Text style={styles.freeDayLabel}>Demurrage (Export)</Text>
                    <Text style={styles.freeDayValue}>
                      {record.freeDays.demurrageExport || '-'}
                    </Text>
                  </View>
                  <View style={styles.freeDayTile}>
                    <Text style={styles.freeDayLabel}>Detention (Import)</Text>
                    <Text style={styles.freeDayValue}>
                      {record.freeDays.detentionImport || '-'}
                    </Text>
                  </View>
                  <View style={styles.freeDayTile}>
                    <Text style={styles.freeDayLabel}>Demurrage (Import)</Text>
                    <Text style={styles.freeDayValue}>
                      {record.freeDays.demurrageImport || '-'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* CONTAINER DETAILS CARD */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.cardTitleInline}>Container Details</Text>
                  <View style={styles.slateCountBadge}>
                    <Text style={styles.countBadgeText}>
                      {record.containerDetails.length}{' '}
                      {record.containerDetails.length === 1 ? 'Type' : 'Types'}
                    </Text>
                  </View>
                </View>

                {record.containerDetails.length === 0 ? (
                  <Text style={styles.emptySectionText}>
                    No container details available.
                  </Text>
                ) : (
                  <View style={styles.itemList}>
                    {record.containerDetails.map(cnt => (
                      <View key={cnt.id} style={styles.containerRowCard}>
                        <View style={styles.containerLeft}>
                          <View style={styles.containerTypePill}>
                            <Text style={styles.containerTypeText}>
                              {cnt.containerType}
                            </Text>
                          </View>
                          <View style={styles.commodityBlock}>
                            <Text style={styles.inlineLabel}>Commodity</Text>
                            <Text style={styles.commodityValue}>
                              {cnt.commodity || '-'}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.qtyBox}>
                          <Text style={styles.qtyLabel}>QTY</Text>
                          <Text style={styles.qtyValue}>{cnt.quantity}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* TARIFF RATES CARD (Revenue) */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleWithDot}>
                    <View style={styles.greenAccentBar} />
                    <Text style={styles.cardTitleInline}>Tariff Rates</Text>
                  </View>
                  <View style={styles.greenCountBadge}>
                    <Text style={styles.countBadgeText}>
                      {record.tariffRates.length}{' '}
                      {record.tariffRates.length === 1 ? 'Item' : 'Items'}
                    </Text>
                  </View>
                </View>

                {record.tariffRates.length === 0 ? (
                  <Text style={styles.emptySectionText}>
                    No tariff rates available.
                  </Text>
                ) : (
                  <View style={styles.itemList}>
                    {record.tariffRates.map(tr => (
                      <View
                        key={tr.id}
                        style={[styles.rateCard, styles.rateCardGreen]}
                      >
                        {/* Top Identity Row */}
                        <View style={styles.rateTopRow}>
                          <View style={styles.rateIdentityLeft}>
                            <Text style={styles.chargeCode}>{tr.charge}</Text>
                            <View style={styles.tagPill}>
                              <Text style={styles.tagPillText}>
                                {tr.container}
                              </Text>
                            </View>
                            <View style={styles.tagPill}>
                              <Text style={styles.tagPillText}>
                                Qty: {tr.qty}
                              </Text>
                            </View>
                          </View>
                          <View style={styles.rateIdentityRight}>
                            <Text style={styles.termChipText}>
                              {tr.paymentTerm || '-'}
                            </Text>
                            <View style={styles.currencyPill}>
                              <Text style={styles.currencyPillText}>
                                {tr.currency}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <View style={styles.rateDivider} />

                        {/* Bottom Numbers Row (spacious & right-aligned) */}
                        <View style={styles.rateMetricsRow}>
                          {tr.unitRate !== undefined ? (
                            <View style={styles.metricCol}>
                              <Text style={styles.metricLabel}>Unit Rate</Text>
                              <Text style={styles.metricValue}>
                                {formatNumber(tr.unitRate)}
                              </Text>
                            </View>
                          ) : null}
                          <View style={styles.metricCol}>
                            <Text style={styles.metricLabel}>Manifest Rate</Text>
                            <Text style={styles.metricValue}>
                              {formatNumber(tr.manifestRate)}
                            </Text>
                          </View>
                          <View style={[styles.metricCol, styles.metricColEnd]}>
                            <Text style={styles.metricLabel}>Customer Rate</Text>
                            <Text style={styles.customerRateValue}>
                              {formatNumber(tr.customerRate)}
                            </Text>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* TARIFF COSTS CARD (Buying / Selling) */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleWithDot}>
                    <View style={styles.redAccentBar} />
                    <Text style={styles.cardTitleInline}>Tariff Costs</Text>
                  </View>
                  <View style={styles.redCountBadge}>
                    <Text style={styles.countBadgeText}>
                      {record.tariffCosts.length}{' '}
                      {record.tariffCosts.length === 1 ? 'Item' : 'Items'}
                    </Text>
                  </View>
                </View>

                {record.tariffCosts.length === 0 ? (
                  <Text style={styles.emptySectionText}>
                    No tariff costs available.
                  </Text>
                ) : (
                  <View style={styles.itemList}>
                    {record.tariffCosts.map(tc => (
                      <View
                        key={tc.id}
                        style={[styles.rateCard, styles.rateCardRed]}
                      >
                        {/* Top Identity Row */}
                        <View style={styles.rateTopRow}>
                          <View style={styles.rateIdentityLeft}>
                            <Text style={styles.chargeCode}>{tc.charge}</Text>
                            <View style={styles.tagPill}>
                              <Text style={styles.tagPillText}>
                                {tc.container}
                              </Text>
                            </View>
                            <View style={styles.tagPill}>
                              <Text style={styles.tagPillText}>
                                Qty: {tc.qty}
                              </Text>
                            </View>
                          </View>
                          <View style={styles.rateIdentityRight}>
                            <Text style={styles.termChipText}>
                              {tc.paymentTerm || '-'}
                            </Text>
                            <View style={styles.currencyPill}>
                              <Text style={styles.currencyPillText}>
                                {tc.currency}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <View style={styles.rateDivider} />

                        {/* Bottom Numbers Row */}
                        <View style={styles.rateMetricsRow}>
                          {tc.unitRate !== undefined ? (
                            <View style={styles.metricCol}>
                              <Text style={styles.metricLabel}>Unit Rate</Text>
                              <Text style={styles.metricValue}>
                                {formatNumber(tc.unitRate)}
                              </Text>
                            </View>
                          ) : null}
                          <View style={styles.metricCol}>
                            <Text style={styles.metricLabel}>Manifest Rate</Text>
                            <Text style={styles.metricValue}>
                              {formatNumber(tc.manifestRate)}
                            </Text>
                          </View>
                          <View style={styles.metricCol}>
                            <Text style={styles.metricLabel}>Principal Rate</Text>
                            <Text style={styles.costRateValue}>
                              {formatNumber(tc.principalRate)}
                            </Text>
                          </View>
                          {tc.amountSelling !== undefined ? (
                            <View
                              style={[styles.metricCol, styles.metricColEnd]}
                            >
                              <Text style={styles.metricLabel}>Selling</Text>
                              <Text style={styles.sellingRateValue}>
                                {formatNumber(tc.amountSelling)}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* APPROVAL DECISION INPUTS (hidden once Approved) */}
              {isApproved ? (
                <View
                  style={styles.approvedLockedCard}
                  testID="approved-readonly-banner"
                >
                  <View style={styles.approvedCheckCircle}>
                    <CheckmarkIcon size={13} color="#FFFFFF" />
                  </View>
                  <View style={styles.approvedLockedTextBlock}>
                    <Text style={styles.approvedLockedTitle}>
                      Approved — Read Only
                    </Text>
                    <Text style={styles.approvedLockedSubtitle}>
                      This SRR has already been approved and cannot be modified.
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.decisionCard}>
                  <View style={styles.decisionHeader}>
                    <EditPenIcon size={17} color="#B45309" />
                    <Text style={styles.decisionTitle}>Approval Decision</Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Remarks</Text>
                    <TextInput
                      testID="decision-remarks-input"
                      style={styles.textArea}
                      placeholder="Add comments or rejection reason..."
                      placeholderTextColor="#94A3B8"
                      value={remarks}
                      onFocus={scrollToDecisionFields}
                      onChangeText={text => {
                        setRemarks(text);
                        if (actionError) {
                          setActionError(null);
                        }
                      }}
                      multiline
                    />
                    <Text style={styles.helperText}>
                      Required when rejecting this SRR.
                    </Text>
                  </View>

                  <View style={styles.inputGroupLast}>
                    <Text style={styles.inputLabel}>Validity Date</Text>
                    <View style={styles.dateInputWrapper}>
                      <TextInput
                        testID="decision-validity-input"
                        style={styles.dateInput}
                        value={validityDate}
                        onFocus={scrollToDecisionFields}
                        onChangeText={text => {
                          setValidityDate(text);
                          if (actionError) {
                            setActionError(null);
                          }
                        }}
                        placeholder="DD-MMM-YYYY or YYYY-MM-DD"
                        placeholderTextColor="#94A3B8"
                      />
                      <CalendarIcon size={18} color="#64748B" />
                    </View>
                    <Text style={styles.helperText}>
                      Required when requoting (within 15 days from today).
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </ScrollView>

          {/* 3. Sticky Bottom Action Bar (hidden once Approved) */}
          {!isApproved ? (
            <View
              testID="srr-decision-action-bar"
              style={[
                styles.stickyActionBar,
                {
                  paddingBottom: isKeyboardVisible
                    ? spacing.sm
                    : insets.bottom + spacing.sm,
                },
              ]}
            >
              {actionError ? (
                <View
                  testID="srr-action-error-banner"
                  style={[
                    styles.actionErrorBanner,
                    isWide && styles.contentInnerWide,
                  ]}
                  accessibilityRole="alert"
                >
                  <Text style={styles.actionErrorText}>{actionError}</Text>
                </View>
              ) : null}
              <View
                style={[styles.actionBarInner, isWide && styles.contentInnerWide]}
              >
                <TouchableOpacity
                  testID="btn-reject"
                  style={[
                    styles.actionBtn,
                    styles.rejectBtnOutline,
                    isRejected && { opacity: 0.45 },
                  ]}
                  onPress={() => handleAction('Reject')}
                  disabled={isSubmitting || isRejected}
                  activeOpacity={0.75}
                >
                  <TimesCircleIcon size={15} color="#DC2626" />
                  <Text style={styles.rejectBtnText}>Reject</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  testID="btn-requote"
                  style={[styles.actionBtn, styles.requoteBtnOutline]}
                  onPress={() => handleAction('Requote')}
                  disabled={isSubmitting}
                  activeOpacity={0.75}
                >
                  <RequoteIcon size={15} color="#B45309" />
                  <Text style={styles.requoteBtnText}>Requote</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  testID="btn-approve"
                  style={[
                    styles.actionBtn,
                    styles.approveBtnSolid,
                    styles.approveBtnPrimary,
                  ]}
                  onPress={() => handleAction('Approve')}
                  disabled={isSubmitting}
                  activeOpacity={0.8}
                >
                  <CheckmarkIcon size={15} color="#FFFFFF" />
                  <Text style={styles.approveBtnText}>Approve</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </KeyboardAvoidingView>

        {/* Extra Confirmation Dialog before committing database changes */}
        {pendingDecision ? (
          <View style={styles.confirmOverlay} testID="confirm-action-modal">
            <View style={styles.confirmCard}>
              <Text style={styles.confirmTitle}>
                Confirm {pendingDecision}
              </Text>
              <Text style={styles.confirmMessage}>
                Are you sure you want to {pendingDecision.toLowerCase()} SRR{' '}
                <Text style={styles.confirmBold}>{record.srrNo}</Text>? This
                action will update the database.
              </Text>
              {remarks.trim() ? (
                <Text style={styles.confirmMeta}>
                  Remarks: {remarks.trim()}
                </Text>
              ) : null}
              {pendingDecision === 'Requote' && validityDate.trim() ? (
                <Text style={styles.confirmMeta}>
                  New Validity: {validityDate.trim()}
                </Text>
              ) : null}
              <View style={styles.confirmBtnRow}>
                <TouchableOpacity
                  testID="confirm-action-cancel"
                  style={styles.confirmCancelBtn}
                  onPress={() => setPendingDecision(null)}
                  disabled={isSubmitting}
                  activeOpacity={0.7}
                >
                  <Text style={styles.confirmCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="confirm-action-submit"
                  style={[
                    styles.confirmSubmitBtn,
                    pendingDecision === 'Approve'
                      ? styles.approveBtnSolid
                      : pendingDecision === 'Reject'
                      ? styles.rejectBtnSolid
                      : styles.requoteBtnSolid,
                  ]}
                  onPress={handleConfirmAction}
                  disabled={isSubmitting}
                  activeOpacity={0.8}
                >
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.confirmSubmitText}>
                      Yes, {pendingDecision}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  keyboardContainer: {
    flex: 1,
  },
  headerBar: {
    backgroundColor: colors.brandGreen,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  headerTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
    lineHeight: 22,
  },
  headerSubtitle: {
    fontSize: typography.fontSize.xs + 1,
    color: 'rgba(255, 255, 255, 0.9)',
    fontWeight: typography.fontWeight.medium,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  scrollContent: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.base,
    paddingBottom: spacing.xl,
  },
  scrollContentWide: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  contentInner: {
    width: '100%',
  },
  contentInnerWide: {
    maxWidth: 820,
    width: '100%',
  },
  detailLoadingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  detailLoadingText: {
    fontSize: typography.fontSize.sm,
    color: colors.brandGreenDark,
    fontWeight: typography.fontWeight.semiBold,
  },

  // Summary Hero Card (crisp white + green top accent)
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    borderTopWidth: 4,
    borderTopColor: colors.brandGreen,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: spacing.base,
    marginBottom: spacing.md,
    ...shadows.subtle,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  summaryTitleBlock: {
    flex: 1,
  },
  metaCaption: {
    fontSize: 11,
    fontWeight: typography.fontWeight.bold,
    color: '#64748B',
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  srrHeadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  srrHeadline: {
    fontSize: 20,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  serviceChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  serviceChipText: {
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    color: '#334155',
  },
  statusBadge: {
    borderWidth: 1,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  statusBadgeText: {
    fontSize: typography.fontSize.xs + 1,
    fontWeight: typography.fontWeight.bold,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: spacing.md,
  },
  stackedGroup: {
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: spacing.base,
    marginBottom: spacing.md,
  },
  colHalf: {
    flex: 1,
  },
  infoField: {
    minWidth: 0,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: typography.fontWeight.medium,
    color: '#64748B',
    marginBottom: 3,
  },
  fieldValueLarge: {
    fontSize: 15,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
    lineHeight: 21,
  },
  fieldValue: {
    fontSize: 14,
    fontWeight: typography.fontWeight.semiBold,
    color: '#0F172A',
    lineHeight: 20,
  },
  remarksCallout: {
    backgroundColor: '#F8FAFC',
    borderLeftWidth: 3,
    borderLeftColor: '#94A3B8',
    borderRadius: borderRadius.sm,
    padding: spacing.md,
    marginTop: spacing.xs,
  },
  remarksCalloutLabel: {
    fontSize: 11,
    fontWeight: typography.fontWeight.bold,
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  remarksCalloutText: {
    fontSize: 14,
    color: '#1E293B',
    lineHeight: 20,
  },

  // Standard Section Card
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: spacing.base,
    marginBottom: spacing.md,
    ...shadows.subtle,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
    marginBottom: spacing.md,
  },
  cardTitleInline: {
    fontSize: 16,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sectionTitleWithDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  greenAccentBar: {
    width: 4,
    height: 18,
    borderRadius: 2,
    backgroundColor: colors.brandGreen,
  },
  redAccentBar: {
    width: 4,
    height: 18,
    borderRadius: 2,
    backgroundColor: '#DC2626',
  },
  slateCountBadge: {
    backgroundColor: '#0F172A',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  greenCountBadge: {
    backgroundColor: colors.brandGreen,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  redCountBadge: {
    backgroundColor: '#DC2626',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  countBadgeText: {
    fontSize: 12,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
  },
  emptySectionText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    paddingVertical: spacing.md,
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
  },

  // Route Timeline
  routeBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  routeStepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  routeDotOrigin: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.brandGreen,
    marginTop: 5,
    marginRight: spacing.md,
  },
  routeDotDest: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#0A3B7A',
    marginTop: 5,
    marginRight: spacing.md,
  },
  routeLine: {
    width: 2,
    height: 14,
    backgroundColor: '#CBD5E1',
    marginLeft: 4,
    marginVertical: 2,
  },
  routeStepText: {
    flex: 1,
  },
  routeTag: {
    fontSize: 11,
    fontWeight: typography.fontWeight.semiBold,
    color: '#64748B',
    marginBottom: 1,
  },
  routeName: {
    fontSize: 14,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
    lineHeight: 20,
  },
  subSectionLabel: {
    fontSize: 13,
    fontWeight: typography.fontWeight.bold,
    color: '#334155',
    marginBottom: spacing.sm,
  },
  freeDaysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  freeDayTile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  freeDayLabel: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 3,
  },
  freeDayValue: {
    fontSize: 15,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
  },

  // Container Details
  itemList: {
    gap: spacing.sm + 2,
  },
  containerRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: spacing.md,
    gap: spacing.md,
  },
  containerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  containerTypePill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0F172A',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
  },
  containerTypeText: {
    fontSize: 13,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
  },
  commodityBlock: {
    flex: 1,
  },
  inlineLabel: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 2,
  },
  commodityValue: {
    fontSize: 14,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
  },
  qtyBox: {
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: borderRadius.sm + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    minWidth: 52,
  },
  qtyLabel: {
    fontSize: 10,
    fontWeight: typography.fontWeight.bold,
    color: 'rgba(255,255,255,0.75)',
    letterSpacing: 0.5,
  },
  qtyValue: {
    fontSize: 16,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
  },

  // Rate & Cost Cards (2-tier scannable design)
  rateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
    padding: spacing.md,
  },
  rateCardGreen: {
    borderLeftColor: colors.brandGreen,
  },
  rateCardRed: {
    borderLeftColor: '#DC2626',
  },
  rateTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  rateIdentityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  rateIdentityRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  chargeCode: {
    fontSize: 15,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
    marginRight: 2,
  },
  tagPill: {
    backgroundColor: '#F1F5F9',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tagPillText: {
    fontSize: 12,
    fontWeight: typography.fontWeight.semiBold,
    color: '#334155',
  },
  termChipText: {
    fontSize: 12,
    fontWeight: typography.fontWeight.semiBold,
    color: '#475569',
  },
  currencyPill: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  currencyPillText: {
    fontSize: 12,
    fontWeight: typography.fontWeight.bold,
    color: '#1D4ED8',
  },
  rateDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: spacing.sm + 2,
  },
  rateMetricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  metricCol: {
    minWidth: 85,
  },
  metricColEnd: {
    alignItems: 'flex-end',
  },
  metricLabel: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 15,
    fontWeight: typography.fontWeight.semiBold,
    color: '#334155',
    fontVariant: ['tabular-nums'],
  },
  customerRateValue: {
    fontSize: 17,
    fontWeight: typography.fontWeight.bold,
    color: '#15803D',
    fontVariant: ['tabular-nums'],
  },
  costRateValue: {
    fontSize: 17,
    fontWeight: typography.fontWeight.bold,
    color: '#DC2626',
    fontVariant: ['tabular-nums'],
  },
  sellingRateValue: {
    fontSize: 16,
    fontWeight: typography.fontWeight.bold,
    color: '#B45309',
    fontVariant: ['tabular-nums'],
  },

  // Approved Read-Only Banner
  approvedLockedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: borderRadius.lg,
    padding: spacing.base,
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  approvedCheckCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.brandGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approvedLockedTextBlock: {
    flex: 1,
  },
  approvedLockedTitle: {
    fontSize: 15,
    fontWeight: typography.fontWeight.bold,
    color: colors.brandGreenDark,
    marginBottom: 2,
  },
  approvedLockedSubtitle: {
    fontSize: 13,
    color: '#166534',
    lineHeight: 18,
  },

  // Decision Form Card
  decisionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.base,
    borderWidth: 1.5,
    borderColor: '#FCD34D',
    marginBottom: spacing.sm,
    ...shadows.subtle,
  },
  decisionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  decisionTitle: {
    fontSize: 16,
    fontWeight: typography.fontWeight.bold,
    color: '#B45309',
  },
  inputGroup: {
    marginBottom: spacing.md,
  },
  inputGroupLast: {
    marginBottom: 0,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: typography.fontWeight.semiBold,
    color: '#334155',
    marginBottom: spacing.xs + 2,
  },
  textArea: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 78,
    fontSize: 14,
    color: '#0F172A',
    textAlignVertical: 'top',
  },
  dateInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    height: 46,
  },
  dateInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  helperText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 5,
  },

  // Sticky Bottom Decision Bar
  stickyActionBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: spacing.base,
    paddingTop: spacing.sm + 2,
    alignItems: 'center',
    ...shadows.card,
  },
  actionErrorBanner: {
    width: '100%',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  actionErrorText: {
    fontSize: 13,
    fontWeight: typography.fontWeight.semiBold,
    color: '#B91C1C',
  },
  actionBarInner: {
    width: '100%',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionBtn: {
    flex: 1,
    height: 46,
    borderRadius: borderRadius.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  approveBtnPrimary: {
    flex: 1.25,
  },
  approveBtnSolid: {
    backgroundColor: colors.brandGreen,
  },
  rejectBtnSolid: {
    backgroundColor: '#DC2626',
  },
  requoteBtnSolid: {
    backgroundColor: '#D97706',
  },
  rejectBtnOutline: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#DC2626',
  },
  requoteBtnOutline: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#D97706',
  },
  approveBtnText: {
    fontSize: 15,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
  },
  rejectBtnText: {
    fontSize: 14,
    fontWeight: typography.fontWeight.bold,
    color: '#DC2626',
  },
  requoteBtnText: {
    fontSize: 14,
    fontWeight: typography.fontWeight.bold,
    color: '#B45309',
  },

  // Confirmation Dialog
  confirmOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    zIndex: 50,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg + 4,
    padding: spacing.lg,
    ...shadows.modal,
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
    marginBottom: spacing.sm,
  },
  confirmMessage: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 21,
    marginBottom: spacing.md,
  },
  confirmBold: {
    fontWeight: typography.fontWeight.bold,
    color: '#0F172A',
  },
  confirmMeta: {
    fontSize: 13,
    color: '#334155',
    backgroundColor: '#F8FAFC',
    padding: spacing.sm + 2,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: spacing.sm,
  },
  confirmBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  confirmCancelBtn: {
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  confirmCancelText: {
    fontSize: 14,
    fontWeight: typography.fontWeight.semiBold,
    color: '#334155',
  },
  confirmSubmitBtn: {
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    minWidth: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmSubmitText: {
    fontSize: 14,
    fontWeight: typography.fontWeight.bold,
    color: '#FFFFFF',
  },
});
