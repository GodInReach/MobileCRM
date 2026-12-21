import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { PinIcon } from '../../../components/icons/VectorIcons';
import { colors, typography, spacing, borderRadius } from '../../../theme';

interface LocationChipProps {
  city?: string;
  agentName?: string;
  onPress?: () => void;
}

export const LocationChip: React.FC<LocationChipProps> = ({
  city = 'N/A',
  agentName = '',
  onPress,
}) => {
  const content = (
    <>
      <View style={styles.iconWrapper}>
        <PinIcon size={18} color="#334155" />
      </View>
      <View style={styles.textContainer}>
        <Text style={styles.cityText} numberOfLines={1} ellipsizeMode="tail">
          {city}
        </Text>
        {agentName ? (
          <Text style={styles.agentText} numberOfLines={1} ellipsizeMode="tail">
            {agentName}
          </Text>
        ) : null}
      </View>
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        testID="location-chip-btn"
        style={styles.container}
        onPress={onPress}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel="Change workspace location and agent"
      >
        {content}
      </TouchableOpacity>
    );
  }

  return <View style={styles.container}>{content}</View>;
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.md + 2,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  iconWrapper: {
    marginRight: spacing.sm + 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cityText: {
    fontSize: typography.fontSize.sm + 1,
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
    letterSpacing: 0.4,
    maxWidth: '100%',
  },
  agentText: {
    fontSize: typography.fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
    letterSpacing: 0.2,
    fontWeight: typography.fontWeight.medium,
    maxWidth: '100%',
  },
});
