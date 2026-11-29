import { ReduceMotion, useReducedMotion } from 'react-native-reanimated';

export { ReduceMotion, useReducedMotion };

/**
 * Entering/exiting animations pass `.reduceMotion(ReduceMotion.System)` so the
 * system setting turns them off; hand-written animations check
 * useReducedMotion() and skip the movement.
 */
export const systemReduceMotion = ReduceMotion.System;
