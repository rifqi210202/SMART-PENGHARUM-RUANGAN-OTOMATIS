import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addSmartSchedule,
  applySprayEvent,
  createInitialDispenserState,
  cycleDeviceMode,
  deleteSmartSchedule,
  deserializeDispenserState,
  formatCountdown,
  getBatteryVoltage,
  getRefillPercent,
  intervalToSeconds,
  isLowRefill,
  MAX_REFILL_SPRAYS,
  replaceBatteries,
  replaceRefillCanister,
  serializeDispenserState,
  setDispenserInterval,
  tickDispenserCountdown,
  toggleSmartSchedule,
} from './dispenserState';

test('initial state has valid refill, battery, and countdown values', () => {
  const state = createInitialDispenserState();
  assert.equal(state.poweredOn, true);
  assert.equal(state.interval, '20');
  assert.equal(state.countdownSec, 1200);
  assert.equal(getRefillPercent(state.remainingSprays, state.maxSprays), 89);
  assert.equal(isLowRefill(state.remainingSprays, state.maxSprays), false);
});

test('applySprayEvent decrements refill count, records history, and respects power state', () => {
  const state = createInitialDispenserState();
  const res = applySprayEvent(state, 'mobile', 1, '09:15:00');
  assert.equal(res.didSpray, true);
  assert.equal(res.nextState.remainingSprays, state.remainingSprays - 1);
  assert.equal(res.nextState.history[0].timestamp, '09:15:00');
  assert.equal(res.nextState.history[0].source, 'mobile');

  const poweredOff = { ...state, poweredOn: false };
  const blocked = applySprayEvent(poweredOff, 'manual', 1);
  assert.equal(blocked.didSpray, false);
  assert.equal(blocked.nextState.remainingSprays, state.remainingSprays);
});

test('boost double spray consumes 2 bursts and low refill triggers at <= 15%', () => {
  const lowState = { ...createInitialDispenserState(), remainingSprays: 361 };
  assert.equal(isLowRefill(lowState.remainingSprays), false);

  const res = applySprayEvent(lowState, 'boost', 2, '10:00:00');
  assert.equal(res.didSpray, true);
  assert.equal(res.nextState.remainingSprays, 359);
  assert.equal(isLowRefill(res.nextState.remainingSprays), true);
});

test('replaceRefillCanister and replaceBatteries reset levels cleanly', () => {
  const depleted = {
    ...createInitialDispenserState(),
    remainingSprays: 12,
    batteryPercent: 8,
  };
  const refilled = replaceRefillCanister(depleted, 'nordic-pine');
  assert.equal(refilled.remainingSprays, MAX_REFILL_SPRAYS);
  assert.equal(refilled.scentId, 'nordic-pine');

  const freshBat = replaceBatteries(refilled);
  assert.equal(freshBat.batteryPercent, 100);
  assert.equal(getBatteryVoltage(freshBat.batteryPercent), 3.12);
});

test('cycleDeviceMode cycles 10 -> 20 -> 40 -> boost -> 10 and turns device on if off', () => {
  let state = setDispenserInterval(createInitialDispenserState(), '10');
  state = cycleDeviceMode(state);
  assert.equal(state.interval, '20');
  state = cycleDeviceMode(state);
  assert.equal(state.interval, '40');
  state = cycleDeviceMode(state);
  assert.equal(state.interval, 'boost');
  state = cycleDeviceMode(state);
  assert.equal(state.interval, '10');
  assert.equal(state.countdownSec, intervalToSeconds('10'));

  const turnedOn = cycleDeviceMode({ ...state, poweredOn: false });
  assert.equal(turnedOn.poweredOn, true);
  assert.equal(turnedOn.interval, '10');
});

test('schedule validation, add, toggle, and delete work deterministically', () => {
  const state = createInitialDispenserState();
  const invalid = addSmartSchedule(state, {
    label: '   ',
    time: '08:00',
    mode: '10',
    days: ['Sen'],
  });
  assert.ok(invalid.error);
  assert.equal(invalid.nextState.schedules.length, state.schedules.length);

  const added = addSmartSchedule(state, {
    label: 'Aroma Tamu',
    time: '14:30',
    mode: 'boost',
    days: ['Sab', 'Min'],
  });
  assert.equal(added.error, null);
  assert.equal(added.nextState.schedules.length, state.schedules.length + 1);
  const newId = added.nextState.schedules[0].id;

  const toggled = toggleSmartSchedule(added.nextState, newId);
  assert.equal(toggled.schedules[0].enabled, false);

  const removed = deleteSmartSchedule(toggled, newId);
  assert.equal(removed.schedules.length, state.schedules.length);
});

test('countdown ticks properly and triggers auto spray at zero', () => {
  const state = { ...createInitialDispenserState(), countdownSec: 2, autoDemoCycle: false };
  const t1 = tickDispenserCountdown(state, 1);
  assert.equal(t1.shouldAutoSpray, false);
  assert.equal(t1.nextState.countdownSec, 1);

  const t2 = tickDispenserCountdown(t1.nextState, 1);
  assert.equal(t2.shouldAutoSpray, true);
  assert.equal(t2.nextState.countdownSec, intervalToSeconds(state.interval));
});

test('formatCountdown and state serialization round-trip', () => {
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(0), '00:00');

  const original = createInitialDispenserState();
  const restored = deserializeDispenserState(serializeDispenserState(original));
  assert.equal(restored.roomName, original.roomName);
  assert.equal(restored.remainingSprays, original.remainingSprays);
  assert.equal(restored.schedules.length, original.schedules.length);
});
