export type LocaleCode = 'en' | 'id' | 'vi' | 'zh';

export type RuleId = 'R01' | 'R02' | 'R03' | 'R04' | 'R05' | 'R06' | 'R07' | 'R08' | 'R09';

export type CustomerId =
  | 'wattan'
  | 'nightStudent'
  | 'politeWoman'
  | 'deliveryMan'
  | 'motherAndChild'
  | 'redGuest'
  | 'duplicateClerk'
  | 'outsideCustomer';

export type BranchId = 'branchA' | 'branchB' | 'branchC' | 'branchD' | 'branchE';

export type EndingId = 'endingA' | 'endingB' | 'endingC';

export type V2EndingId =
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

export interface V2EndingEntry {
  id: string;
  code: string;
  title: string;
  tagline: string;
  unlockHint: string;
  paragraphs: string[];
}

export interface RuleEntry {
  id: RuleId;
  number: string;
  printedText: string;
  corruptedText: string;
  bossFakeText: string;
  warningCue: string;
  manifestationAlert: string;
  recoveryInstruction: string;
  capturedReset: string;
}

export interface CustomerEntry {
  id: CustomerId;
  name: string;
  role: string;
  description: string;
  greetings: string[];
  requestLines: string[];
  trapLines: string[];
  cctvNote: string;
}

export interface BranchChoiceOption {
  label: string;
  outcome: string;
}

export interface BranchEntry {
  id: BranchId;
  title: string;
  situation: string;
  choices: [BranchChoiceOption, BranchChoiceOption, BranchChoiceOption];
  choice3LockedHint?: string;
}

export interface BossAuditPrompt {
  ruleId: RuleId;
  bossStatement: string;
  correctOption: string;
  fakeOption: string;
}

export interface BossFinalChoice {
  label: string;
  hint: string;
  outcome: string;
}

export interface EndingEntry {
  id: EndingId;
  code: string;
  title: string;
  tagline: string;
  paragraphs: string[];
}

export interface LocaleDict {
  titleScreen: {
    title: string;
    subtitle: string;
    play: string;
    continueShift: string;
    settings: string;
    controlsHint: string;
    open24Hours: string;
  };
  settings: {
    title: string;
    graphics: string;
    preset: string;
    qualityLow: string;
    qualityMed: string;
    qualityHigh: string;
    shadows: string;
    reflections: string;
    rainVfx: string;
    audio: string;
    masterVol: string;
    ambienceVol: string;
    sfxVol: string;
    voiceVol: string;
    muteAll: string;
    controls: string;
    sensitivity: string;
    invertY: string;
    touchMode: string;
    touchAuto: string;
    touchOn: string;
    touchOff: string;
    reducedIntensity: string;
    language: string;
    subtitleSize: string;
    normal: string;
    large: string;
    close: string;
    resetDefaults: string;
  };
  mobileOverlay: {
    rotateTitle: string;
    rotateDesc: string;
  };
  hud: {
    interact: string;
    pickUp: string;
    drop: string;
    place: string;
    scan: string;
    inspect: string;
    rulebook: string;
    cctv: string;
    bell: string;
    pause: string;
    resume: string;
    restart: string;
    backToTitle: string;
    sprint: string;
    clockIn: string;
    heldPrefix: string;
    shiftTime: string;
    objectiveLabel: string;
    awarenessHint: string;
    escapeMash: string;
    pausedTitle: string;
    close: string;
    on: string;
    off: string;
    scanTotal: string;
  };
  items: {
    snack: string;
    tea: string;
    bread: string;
    noodles: string;
    water: string;
    juice: string;
    juiceUnknown: string;
    employeeBadge: string;
    mopBucket: string;
  };
  props: {
    register: string;
    scanner: string;
    receiptPrinter: string;
    storePhone: string;
    managerTerminal: string;
    frontDoor: string;
    microwave: string;
    fridgeDoor: string;
    aisleGate: string;
    staffDoor: string;
    stockLightSwitch: string;
    deliveryManifest: string;
    unlistedPackage: string;
    quarantineCage: string;
    staffSink: string;
    staffPhoto: string;
    wetFootprints: string;
    fuseBreaker: string;
    entranceSensor: string;
  };
  encounters: {
    staffPhotoClue: string;
    motherChoices: {
      scanSecondJuice: string;
      askAboutChild: string;
      checkCctvFirst: string;
    };
  };
  speakers: {
    player: string;
    mrVale: string;
    storeManager: string;
    system: string;
    phoneAuto: string;
    wattan: string;
    nightStudent: string;
    politeWoman: string;
    deliveryMan: string;
    mother: string;
    redGuest: string;
    duplicateClerk: string;
    outsideCustomer: string;
  };
  opening: {
    timestamp: string;
    storeName: string;
    innerVoice: string;
    valeCall1: string;
    playerReply1: string;
    valeCall2: string;
    afterReadingRulebook: string;
    phoneAutoMessage: string;
    playerReply2: string;
    valeCall3: string;
    objectives: {
      clockIn: string;
      readRulebook: string;
      powerOnRegister: string;
      scanPracticeItem: string;
      checkCctv: string;
    };
  };
  rulebookUi: {
    title: string;
    subtitle: string;
    verifiedStamp: string;
    corruptedBanner: string;
    closeHint: string;
  };
  rules: Record<RuleId, RuleEntry>;
  customers: Record<CustomerId, CustomerEntry>;
  branches: Record<BranchId, BranchEntry>;
  deliveryManifest: {
    header: string;
    subtitle: string;
    listedHeader: string;
    listedItems: string[];
    unlistedLabel: string;
    unlistedWarning: string;
    quarantineBtn: string;
    openBtn: string;
    acceptVerbalBtn: string;
    statusQuarantined: string;
    statusOpened: string;
    statusVerbal: string;
  };
  managerTerminal: {
    header: string;
    signatureLabel: string;
    signatureCode: string;
    timestampLabel: string;
    verifyRulesBtn: string;
    reprintRulebookBtn: string;
    printExitAuthBtn: string;
    printOriginalRecordBtn: string;
    statusIdle: string;
    statusVerified: string;
    statusCorrupted: string;
    statusReprinted: string;
    statusNoOrder: string;
    statusExitAuthPrinted: string;
    statusOriginalRecordPrinted: string;
    statusLocked: string;
  };
  cctv: {
    header: string;
    liveTag: string;
    liveShort: string;
    delayedShort: string;
    delayedWarning: string;
    cams: {
      cam01: string;
      cam02: string;
      cam03: string;
      cam04: string;
    };
    anomalyNotes: {
      normal: string;
      studentMissing: string;
      redGuestFacing: string;
      fakeManager: string;
      outsideWaiting: string;
      outsideClear: string;
      bossMoving: string;
      storeEmpty: string;
    };
  };
  scares: {
    receiptHand: {
      subtitle: string;
      aftermath: string;
    };
    reflectionMismatch: {
      subtitle: string;
      aftermath: string;
    };
    microwaveLunge: {
      subtitle: string;
      aftermath: string;
    };
    ceilingDrop: {
      subtitle: string;
      aftermath: string;
    };
    duplicateTurn: {
      subtitle: string;
      aftermath: string;
    };
  };
  boss: {
    name: string;
    introLines: string[];
    phase1: {
      title: string;
      instructions: string;
      correctFeedback: string;
      wrongFeedback: string;
      chaseTrigger: string;
      auditPrompts: [BossAuditPrompt, BossAuditPrompt, BossAuditPrompt];
    };
    phase2: {
      title: string;
      instructions: string;
      breakerObjective: string;
      breakerResetDone: string;
      registerObjective: string;
      exitAuthReady: string;
      caughtReset: string;
    };
    phase3: {
      title: string;
      instructions: string;
      dualVoiceLines: string[];
      choices: {
        scanBadge: BossFinalChoice;
        refuse: BossFinalChoice;
        destroyAndPrint: BossFinalChoice;
      };
      insufficientEvidenceChase: string;
    };
  };
  endings: {
    endingA: EndingEntry;
    endingB: EndingEntry;
    endingC: EndingEntry;
    stats: {
      trust: string;
      evidence: string;
      violations: string;
      playAgain: string;
      returnToTitle: string;
    };
  };
  v2: {
    hud: {
      strikes: string;
      wage: string;
      orderHeader: string;
      noCustomer: string;
      rejectBellBtn: string;
      shutterBtn: string;
      hideBtn: string;
      unhideBtn: string;
      nightVisionBtn: string;
      endingsBtn: string;
      bagProgress: string;
      cashValid: string;
      cashLeafWarning: string;
      selectChange: string;
      exactBtn: string;
      change5Btn: string;
      change10Btn: string;
      handBagBtn: string;
      restockPrompt: string;
      takeCratePrompt: string;
      fixFlyingPrompt: string;
      radioOffPrompt: string;
      hidingStatus: string;
    };
    alerts: {
      strikeHuman: string;
      strikeAnomaly: string;
      anomalyBanished: string;
      wrongChange: string;
      shelfLow: string;
      flyingAnomaly: string;
      radioAnomaly: string;
      phoneAfter2Am: string;
      witchingHour3Am: string;
      shutterSaved: string;
    };
    items: {
      cupNoodles: string;
      waterBottle: string;
      teaCarton: string;
      milkBread: string;
      snackChips: string;
      cannedCoffee: string;
      juiceBox: string;
      riceSack: string;
      restockCrate: string;
      plasticBag: string;
      cashNotes: string;
      leafMoney: string;
    };
    props: {
      rejectBell: string;
      bagStand: string;
      cashTray: string;
      counterShutter: string;
      hideAlcove: string;
      counterCctv: string;
      vintageRadio: string;
      warehouseRack: string;
      shoppingBasket: string;
    };
    guide: {
      header: string;
      serveSteps: string[];
      anomalyTells: string[];
      nightRules: string[];
    };
    shoppers: {
      villagerRegular: { name: string; line: string };
      tiredWorker: { name: string; line: string };
      nightCourier: { name: string; line: string };
      hungryStudent: { name: string; line: string };
      leafPayer: { name: string; line: string };
      blankStare: { name: string; line: string };
      nvPhantom: { name: string; line: string };
      nameCaller: { name: string; line: string };
      shroudCustomer: { name: string; line: string };
      backHead: { name: string; line: string };
    };
    gallery: {
      title: string;
      subtitle: string;
      unlockedCount: string;
      lockedTitle: string;
    };
    endings: Record<V2EndingId, V2EndingEntry>;
  };
  v4: {
    brandName: string;
    branchTag: string;
    fullscreenBtn: string;
    exitFullscreenBtn: string;
    pointerLockHint: string;
    skipIntroBtn: string;
    introSubtitles: [string, string, string];
    uvLightBtn: string;
    uvLightOn: string;
    politeRefusalBtn: string;
    politeExcuseLine: string;
    hideCabinetBtn: string;
    exitCabinetBtn: string;
    holdBreathHint: string;
    breathHolding: string;
    composureLabel: string;
    composureWarning: string;
    nvStayCalmServed: string;
    nvRefusedStrike: string;
    politeRefusalSuccess: string;
    politeRefusalWrongHuman: string;
    redGuestHideSaved: string;
    uvCashReal: string;
    uvCashFake: string;
    fakeRule6Text: string;
    fakeRule6UvHint: string;
    fakeRule6Crossed: string;
    pinboardTitle: string;
    pinboardToggle: string;
    pinboardRules: [
      { icon: string; short: string; detail: string; color: string },
      { icon: string; short: string; detail: string; color: string },
      { icon: string; short: string; detail: string; color: string },
      { icon: string; short: string; detail: string; color: string },
      { icon: string; short: string; detail: string; color: string },
    ];
    ruleCards: [
      { title: string; caption: string },
      { title: string; caption: string },
      { title: string; caption: string },
      { title: string; caption: string },
    ];
    tutorialSteps: {
      step1Clock: string;
      step2PinRules: string;
      step3PosBread: string;
      step4CctvUv: string;
      step5HideCabinet: string;
    };
    waypoints: {
      timeClock: string;
      ruleSheet: string;
      posRegister: string;
      cctvMonitor: string;
      hideCabinet: string;
    };
  };
  v5: {
    shiftSelectLabel: string;
    overtimeTag: string;
    lockedTag: string;
    shiftNames: {
      shift1: string;
      shift2: string;
      shift3: string;
      shift4: string;
      shift5: string;
      overtime: string;
    };
    assistMode: string;
    assistModeDesc: string;
    closeUpHint: string;
    blackoutAlert: string;
    flashlightLabel: string;
    wetClumpAlert: string;
    changeExactZero: string;
    changeAmountFmt: string;
  };
}
