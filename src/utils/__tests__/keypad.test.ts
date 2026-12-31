import { describe, expect, it } from 'vitest';
import {
  appendDigit,
  backspace,
  clearKeypad,
  createInitialKeypadState,
  getKeypadMinutes,
  minutesToKeypadState,
  setHoursMode,
} from '../keypad';

describe('smart time keypad', () => {
  it('enters 1h 48m as 108 minutes', () => {
    let s = createInitialKeypadState();
    s = setHoursMode(s, 1);
    s = appendDigit(s, '4');
    s = appendDigit(s, '8');
    expect(getKeypadMinutes(s)).toBe(108);
  });

  it('blocks numbers > 59 when in 1h mode', () => {
    // 6 alone is valid (1h 6m = 66m), but 60 is blocked (> 59)
    let s = setHoursMode(createInitialKeypadState(), 1);
    s = appendDigit(s, '6');
    expect(getKeypadMinutes(s)).toBe(66);
    s = appendDigit(s, '0');
    expect(getKeypadMinutes(s)).toBe(66);

    s = setHoursMode(clearKeypad(), 1);
    s = appendDigit(s, '5');
    s = appendDigit(s, '9');
    expect(getKeypadMinutes(s)).toBe(119);

    // third digit blocked
    s = appendDigit(s, '0');
    expect(getKeypadMinutes(s)).toBe(119);
  });

  it('supports raw minutes entry in 0h mode up to 120m', () => {
    let s = createInitialKeypadState();
    s = appendDigit(s, '5');
    s = appendDigit(s, '4');
    expect(getKeypadMinutes(s)).toBe(54);

    s = clearKeypad();
    s = appendDigit(s, '1');
    s = appendDigit(s, '0');
    s = appendDigit(s, '8');
    expect(getKeypadMinutes(s)).toBe(108);

    // 125 blocked
    s = clearKeypad();
    s = appendDigit(s, '1');
    s = appendDigit(s, '2');
    s = appendDigit(s, '5');
    expect(getKeypadMinutes(s)).toBe(12);
  });

  it('supports exact 2h in 1 tap', () => {
    let s = setHoursMode(createInitialKeypadState(), 2);
    expect(getKeypadMinutes(s)).toBe(120);

    // Typing a digit switches to 0h mode with that digit
    s = appendDigit(s, '4');
    expect(s.hoursMode).toBe(0);
    expect(getKeypadMinutes(s)).toBe(4);
  });

  it('handles backspace and clear', () => {
    let s = setHoursMode(createInitialKeypadState(), 1);
    s = appendDigit(s, '4');
    s = appendDigit(s, '8');
    s = backspace(s);
    expect(getKeypadMinutes(s)).toBe(64);
    s = backspace(s);
    expect(getKeypadMinutes(s)).toBe(60);
    s = backspace(s);
    expect(s.hoursMode).toBe(0);
    expect(getKeypadMinutes(s)).toBe(0);
  });

  it('converts stored minutes back to keypad state', () => {
    expect(minutesToKeypadState(54)).toEqual({ hoursMode: 0, digits: '54' });
    expect(minutesToKeypadState(60)).toEqual({ hoursMode: 1, digits: '' });
    expect(minutesToKeypadState(108)).toEqual({ hoursMode: 1, digits: '48' });
    expect(minutesToKeypadState(120)).toEqual({ hoursMode: 2, digits: '' });
  });
});
