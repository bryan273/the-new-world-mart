export type RuleId = 'R01' | 'R02' | 'R03' | 'R04' | 'R05' | 'R06' | 'R07' | 'R08' | 'R09';
export type RulePhase = 'idle' | 'warning' | 'manifestation' | 'recovered';
export type EndingId = 'OUTSIDE' | 'THE_TRUTH' | 'NEXT_MANAGER';
export type V2EndingCode =
  | 'E01'
  | 'E02'
  | 'E03'
  | 'E04'
  | 'E05'
  | 'E06'
  | 'E07'
  | 'E08'
  | 'E09'
  | 'E10'
  | 'E11'
  | 'E12'
  | 'E13'
  | 'E14'
  | 'E15'
  | 'E16'
  | 'E17'
  | 'E18'
  | 'E19'
  | 'E20'
  | 'E21'
  | 'E22'
  | 'E23'
  | 'E24'
  | 'E25';

export const ALL_V2_ENDINGS: readonly V2EndingCode[] = [
  'E01',
  'E02',
  'E03',
  'E04',
  'E05',
  'E06',
  'E07',
  'E08',
  'E09',
  'E10',
  'E11',
  'E12',
  'E13',
  'E14',
  'E15',
  'E16',
  'E17',
  'E18',
  'E19',
  'E20',
  'E21',
  'E22',
  'E23',
  'E24',
  'E25',
] as const;

export type ChapterId =
  | 'title'
  | 'opening'
  | 'tutorial'
  | 'kopdes_queue'
  | 'shift_wattan'
  | 'shift_student'
  | 'shift_polite'
  | 'shift_delivery'
  | 'shift_mother'
  | 'shift_chime'
  | 'shift_final_call'
  | 'boss_audit'
  | 'boss_lockdown'
  | 'boss_final_customer'
  | 'ending';

export interface ShiftSnapshot {
  chapter: ChapterId;
  shiftNumber: number; // 1..5 = Shift 1-5, 6..10 = Overtime
  assistMode: boolean;
  inspectingCloseUp: boolean;
  blackoutActive: boolean;
  leafMoneyKept: number;
  wrongChangeCount: number;
  consecutiveHumanKicks: number;
  shiftMinutes: number; // 0 = 00:00, 360 = 06:00
  strikes: number; // 0..3 (3 = E03 Fired)
  maxStrikes: number;
  wagesEarned: number;
  customersServed: number;
  anomaliesRejected: number;
  anomaliesMissed: number;
  queueIndex: number;
  shelfStock: Record<string, number>;
  radioPlaying: boolean;
  radioTouchCount: number;
  flyingAnomalyActive: boolean;
  playerHiding: boolean;
  shutterClosed: boolean;
  cctvNightVision: boolean;
  uvLightOn: boolean;
  holdingBreath: boolean;
  breathStamina: number; // 0..100
  composure: number; // 0..100 (drops when staring at q2 face)
  rulesPinned: boolean;
  testedUv: boolean;
  testedHide: boolean;
  fakeRule6Active: boolean;
  fakeRule6Crossed: boolean;
  v2EndingCode: V2EndingCode | null;
  trust: number;
  awareness: number;
  evidence: number;
  violations: number;
  clockedIn: boolean;
  readRulebook: boolean;
  registerOn: boolean;
  scannedPractice: boolean;
  checkedCctv: boolean;
  wattanClue: boolean;
  wattanDistractionAvailable: boolean;
  wattanVerifiedCall: boolean;
  politeSixJointClue: boolean;
  quarantinedUnlisted: boolean;
  tornStaffRecord: boolean;
  seenStaffPhoto: boolean;
  rulesScrambledUntil: number;
  duplicateRecoveryUsed: boolean;
  handsDirty: boolean;
  badgeLost: boolean;
  frontDoorLocked: boolean;
  sensorEnabled: boolean;
  stockLightOn: boolean;
  stockDoorLockedUntil: number;
  aisleGateClosed: boolean;
  breakerTripped: boolean;
  exitAuthPrinted: boolean;
  originalRecordPrinted: boolean;
  doubleClockOutTrap: boolean;
  endingId: EndingId | null;
  branchChoices: Record<string, number>;
  scaresTriggered: string[];
  rulePhases: Record<RuleId, RulePhase>;
}

const CHECKPOINT_KEY = 'pm_checkpoint_v4';
const ENDINGS_UNLOCKED_KEY = 'pm_unlocked_endings_v4';
const HIGHEST_SHIFT_KEY = 'pm_highest_shift_v5';

export function createInitialSnapshot(): ShiftSnapshot {
  return {
    chapter: 'title',
    shiftNumber: 1,
    assistMode: false,
    inspectingCloseUp: false,
    blackoutActive: false,
    leafMoneyKept: 0,
    wrongChangeCount: 0,
    consecutiveHumanKicks: 0,
    shiftMinutes: 0,
    strikes: 0,
    maxStrikes: 3,
    wagesEarned: 0,
    customersServed: 0,
    anomaliesRejected: 0,
    anomaliesMissed: 0,
    queueIndex: 0,
    shelfStock: {
      aisle1: 4,
      aisle2: 4,
      aisle3: 4,
    },
    radioPlaying: false,
    radioTouchCount: 0,
    flyingAnomalyActive: false,
    playerHiding: false,
    shutterClosed: false,
    cctvNightVision: false,
    uvLightOn: false,
    holdingBreath: false,
    breathStamina: 100,
    composure: 100,
    rulesPinned: false,
    testedUv: false,
    testedHide: false,
    fakeRule6Active: false,
    fakeRule6Crossed: false,
    v2EndingCode: null,
    trust: 0,
    awareness: 0,
    evidence: 0,
    violations: 0,
    clockedIn: false,
    readRulebook: false,
    registerOn: false,
    scannedPractice: false,
    checkedCctv: false,
    wattanClue: false,
    wattanDistractionAvailable: false,
    wattanVerifiedCall: false,
    politeSixJointClue: false,
    quarantinedUnlisted: false,
    tornStaffRecord: booleanFalse(),
    seenStaffPhoto: false,
    rulesScrambledUntil: 0,
    duplicateRecoveryUsed: false,
    handsDirty: false,
    badgeLost: false,
    frontDoorLocked: false,
    sensorEnabled: true,
    stockLightOn: true,
    stockDoorLockedUntil: 0,
    aisleGateClosed: false,
    breakerTripped: false,
    exitAuthPrinted: false,
    originalRecordPrinted: false,
    doubleClockOutTrap: false,
    endingId: null,
    branchChoices: {},
    scaresTriggered: [],
    rulePhases: {
      R01: 'idle',
      R02: 'idle',
      R03: 'idle',
      R04: 'idle',
      R05: 'idle',
      R06: 'idle',
      R07: 'idle',
      R08: 'idle',
      R09: 'idle',
    },
  };
}

function booleanFalse(): boolean {
  return false;
}

export function formatShiftClock(minutes: number): string {
  const clamped = Math.max(0, Math.min(360, Math.floor(minutes)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function saveCheckpoint(snapshot: ShiftSnapshot): void {
  try {
    if (snapshot.chapter === 'title' || snapshot.chapter === 'ending') return;
    localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage errors
  }
}

export function loadCheckpoint(): ShiftSnapshot | null {
  try {
    const raw = localStorage.getItem(CHECKPOINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ShiftSnapshot>;
    return { ...createInitialSnapshot(), ...parsed };
  } catch {
    return null;
  }
}

export function clearCheckpoint(): void {
  try {
    localStorage.removeItem(CHECKPOINT_KEY);
  } catch {
    // Ignore
  }
}

export function getUnlockedEndings(): V2EndingCode[] {
  try {
    const raw = localStorage.getItem(ENDINGS_UNLOCKED_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as string[];
    return arr.filter((x): x is V2EndingCode =>
      (ALL_V2_ENDINGS as readonly string[]).includes(x)
    );
  } catch {
    return [];
  }
}

export function recordUnlockedEnding(code: V2EndingCode): V2EndingCode[] {
  const cur = new Set<V2EndingCode>(getUnlockedEndings());
  cur.add(code);
  const out = Array.from(cur);
  try {
    localStorage.setItem(ENDINGS_UNLOCKED_KEY, JSON.stringify(out));
  } catch {
    // Ignore
  }
  return out;
}

export function getHighestUnlockedShift(): number {
  try {
    const raw = localStorage.getItem(HIGHEST_SHIFT_KEY);
    if (!raw) return 1;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return 1;
    return Math.max(1, Math.min(10, parsed));
  } catch {
    return 1;
  }
}

export function recordShiftCleared(shiftNumber: number): number {
  const current = getHighestUnlockedShift();
  const clampedCleared = Math.max(1, Math.min(10, Math.floor(shiftNumber)));
  const nextUnlocked = Math.min(10, Math.max(current, clampedCleared + 1));
  try {
    localStorage.setItem(HIGHEST_SHIFT_KEY, String(nextUnlocked));
  } catch {
    // Ignore
  }
  return nextUnlocked;
}

export function setHighestUnlockedShift(shiftNumber: number): number {
  const clamped = Math.max(1, Math.min(10, Math.floor(shiftNumber)));
  try {
    localStorage.setItem(HIGHEST_SHIFT_KEY, String(clamped));
  } catch {
    // Ignore
  }
  return clamped;
}
