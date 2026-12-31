export type HoursMode = 0 | 1 | 2;

export interface KeypadState {
  hoursMode: HoursMode;
  digits: string;
}

export function createInitialKeypadState(): KeypadState {
  return { hoursMode: 0, digits: '' };
}

export function clearKeypad(): KeypadState {
  return { hoursMode: 0, digits: '' };
}

export function setHoursMode(state: KeypadState, mode: HoursMode): KeypadState {
  if (mode === 2) {
    return { hoursMode: 2, digits: '' };
  }
  if (mode === 1) {
    const val = Number(state.digits || '0');
    const keepDigits = state.digits.length <= 2 && val <= 59;
    return {
      hoursMode: 1,
      digits: keepDigits ? state.digits : '',
    };
  }
  return {
    hoursMode: 0,
    digits: state.digits,
  };
}

export function appendDigit(state: KeypadState, digit: string): KeypadState {
  if (!/^\d$/.test(digit)) {
    return state;
  }

  // Switching from exact 2h directly into minute entry
  if (state.hoursMode === 2) {
    return {
      hoursMode: 0,
      digits: digit === '0' ? '' : digit,
    };
  }

  // Avoid leading zeros clutter (allow typing e.g. '0' then '5' -> '5')
  const rawNext = state.digits === '0' ? digit : `${state.digits}${digit}`;
  const numeric = Number(rawNext);

  if (state.hoursMode === 1) {
    if (rawNext.length > 2 || numeric > 59) {
      return state;
    }
    return {
      hoursMode: 1,
      digits: rawNext,
    };
  }

  // hoursMode === 0: allow raw minutes up to 120 (e.g. 54, 92, 108, 120)
  if (rawNext.length > 3 || numeric > 120) {
    return state;
  }
  return {
    hoursMode: 0,
    digits: rawNext,
  };
}

export function backspace(state: KeypadState): KeypadState {
  if (state.hoursMode === 2) {
    return { hoursMode: 0, digits: '' };
  }
  if (state.digits.length > 0) {
    return {
      hoursMode: state.hoursMode,
      digits: state.digits.slice(0, -1),
    };
  }
  if (state.hoursMode === 1) {
    return { hoursMode: 0, digits: '' };
  }
  return state;
}

export function getKeypadMinutes(state: KeypadState): number {
  if (state.hoursMode === 2) {
    return 120;
  }
  const mins = Number(state.digits || '0');
  if (state.hoursMode === 1) {
    return 60 + mins;
  }
  return mins;
}

export function minutesToKeypadState(minutes: number): KeypadState {
  const safe = Math.max(0, Math.min(120, Math.round(minutes)));
  if (safe === 120) {
    return { hoursMode: 2, digits: '' };
  }
  if (safe >= 60) {
    const rem = safe - 60;
    return { hoursMode: 1, digits: rem === 0 ? '' : String(rem) };
  }
  return { hoursMode: 0, digits: safe === 0 ? '' : String(safe) };
}
