import { useState, useEffect } from 'react';
import { Dimensions, useWindowDimensions, ScaledSize } from 'react-native';

/**
 * Custom hook to detect whether the device is in landscape mode or has a wide screen (tablet/desktop).
 *
 * Uses:
 * 1. Physical screen dimensions from `Dimensions.get('screen')` (which are NOT resized by the keyboard).
 * 2. Window width from `useWindowDimensions()` for tablet/desktop breakpoints (keyboard only changes height, not width).
 *
 * This guarantees a phone in portrait NEVER switches to landscape layout when the soft keyboard appears.
 */
export const useIsLandscapeOrWide = (wideBreakpoint: number = 720): boolean => {
  const window = useWindowDimensions();
  const [screen, setScreen] = useState<ScaledSize>(() => {
    try {
      const s = Dimensions.get('screen');
      if (s && typeof s.width === 'number' && typeof s.height === 'number') {
        return s;
      }
    } catch {
      // fallback if Dimensions.get fails
    }
    return {
      width: window.width,
      height: window.height,
      scale: 1,
      fontScale: 1,
    };
  });

  useEffect(() => {
    const dimSub = Dimensions.addEventListener('change', ({ screen: nextScreen }: { screen: ScaledSize; window: ScaledSize }) => {
      if (nextScreen) {
        setScreen(nextScreen);
      }
    });

    return () => {
      dimSub?.remove();
    };
  }, []);

  const screenWidth = screen.width || window.width;
  const screenHeight = screen.height || window.height;

  // Physical orientation: device is in landscape only when physical screen width > physical screen height
  const isPhysicalLandscape = screenWidth > screenHeight && screenHeight > 0;

  // Large screen check (tablet / desktop) - width is unaffected by virtual keyboard
  const isWide = window.width >= wideBreakpoint || screenWidth >= wideBreakpoint;

  return isPhysicalLandscape || isWide;
};
