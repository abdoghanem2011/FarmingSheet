import type { Language } from '../types/models';

export interface Translations {
  appName: string;
  currency: string;
  hoursUnit: string;
  minutesUnit: string;
  all: string;
  other: string;
  totalHours: string;
  totalAmount: string;
  workers: string;
  round: string;
  nextRound: string;
  exportBtn: string;
  addWorker: string;
  sortById: string;
  sortByInserted: string;
  sortByWaiting: string;
  payoutMode: string;
  paidAmountLabel: string;
  unpaidAmountLabel: string;
  unpaidOnly: string;
  allPaidDone: string;
  activeSection: string;
  loggedInRound: string;
  noWorkersTitle: string;
  noWorkersSubtitle: string;
  allLoggedInRound: string;
  finished: string;
  finishedSection: string;
  markFinished: string;
  resumeWorker: string;
  finishAllBtn: string;
  allFinishedBadge: string;
  finishAllTitle: string;
  finishAllBody: (count: number) => string;
  finishAllToast: (count: number) => string;
  handOverPhone: string;
  handOverConflict: (phoneId: string, prevName: string) => string;
  handOverConfirmBtn: (prevName: string) => string;
  handOverToast: (phoneId: string, prevName: string, nextName: string) => string;
  reusedIdInfo: (names: string) => string;
  paid: string;
  unpaid: string;
  paidSummary: (paid: number, total: number, remaining: number, currency: string) => string;
  sessionsCount: (count: number) => string;
  minutesCount: (mins: number) => string;
  hasNotes: string;
  justNow: string;
  // Quick add modal
  quickAddTitle: string;
  phoneIdLabel: string;
  phoneIdPlaceholder: string;
  workerNameLabel: string;
  workerNamePlaceholder: string;
  noteOptionalLabel: string;
  notePlaceholder: string;
  savedWorkersTitle: string;
  saveAndAddNext: string;
  saveAndClose: string;
  cancel: string;
  errPhoneIdRequired: string;
  errDuplicatePhoneId: (name: string) => string;
  errNameRequired: string;
  // Worker detail sheet
  addSession: string;
  editSession: string;
  saveChanges: string;
  resetTimer: string;
  resetTimerDone: string;
  projectedTotal: string;
  loggedSessionsTitle: string;
  noSessionsYet: string;
  notesLabel: string;
  deleteSession: string;
  deleteWorker: string;
  deleteWorkerConfirm: (name: string) => string;
  editWorkerTitle: string;
  shareReceipt: string;
  ocrComingSoon: string;
  tabKeypad: string;
  tabScanScreen: string;
  ocrTakePhoto: string;
  ocrPickImage: string;
  ocrLiveCamera: string;
  ocrLiveScan: string;
  ocrLiveScanning: string;
  ocrLiveHint: string;
  ocrUseDetected: (count: number) => string;
  ocrResetLive: string;
  ocrZoomLabel: string;
  ocrLockedBadge: string;
  ocrCapture: string;
  ocrCancelCamera: string;
  ocrCameraError: string;
  ocrTrimTitle: string;
  ocrTopTrim: string;
  ocrBottomTrim: string;
  ocrRescan: string;
  ocrScanning: string;
  ocrLoadingEngine: string;
  ocrDetectedTitle: (count: number) => string;
  ocrLatestOnly: string;
  ocrDuplicateBadge: string;
  ocrOlderDateBadge: string;
  ocrAddMissing: string;
  ocrAddMissingPlaceholder: string;
  ocrAddSelectedBtn: (count: number, formatted: string, amount: number, currency: string) => string;
  ocrNoResultsTitle: string;
  ocrNoResultsTip: string;
  ocrRetake: string;
  ocrOfflineTitle: string;
  ocrPrepareOffline: string;
  ocrPreparingOffline: string;
  ocrOfflineReady: string;
  ocrOfflineHint: string;
  ocrScanError: string;
  sessionsBatchAddedToast: (phoneId: string, name: string, count: number, formatted: string) => string;
  timerSinceCheck: string;
  totalLabel: string;
  hoursLabel: string;
  amountLabel: string;
  // Export modal
  exportTitle: string;
  presetsTitle: string;
  presetPayout: string;
  presetSimpleCash: string;
  presetFull: string;
  columnsTitle: string;
  colPhoneId: string;
  colName: string;
  colSessions: string;
  colTotalMinutes: string;
  colHours: string;
  colAmount: string;
  colNotes: string;
  colPaid: string;
  includeTotals: string;
  exportLanguage: string;
  exportSortBy: string;
  sortOptionPhoneId: string;
  sortOptionInserted: string;
  sortOptionName: string;
  sortOptionAmount: string;
  exportExcelBtn: string;
  generateImageBtn: string;
  generating: string;
  shareBtn: string;
  downloadPngBtn: string;
  closePreview: string;
  hourlyRateLabel: string;
  excelHeaderTotalsHours: string;
  excelHeaderTotalsAmount: string;
  excelSummaryTitle: string;
  // Sheets drawer
  sheetsTitle: string;
  newSheet: string;
  createSheet: string;
  sheetTitleLabel: string;
  sheetTitlePlaceholder: string;
  sheetDateLabel: string;
  editCurrentSheet: string;
  deleteSheet: string;
  deleteSheetConfirm: (title: string) => string;
  cannotDeleteLastSheet: string;
  backupSection: string;
  exportJsonBtn: string;
  importJsonBtn: string;
  importSuccess: string;
  importFailed: string;
  rosterSection: string;
  noSavedRoster: string;
  // Toasts
  undo: string;
  sessionAddedToast: (phoneId: string, name: string, formatted: string) => string;
  sessionDeletedToast: (phoneId: string, formatted: string) => string;
  workerAddedToast: (phoneId: string, name: string) => string;
  nextRoundToast: (round: number) => string;
  receiptTitle: string;
  dateLabel: string;
  saved: string;
  done: string;
  edit: string;
  close: string;
  confirm: string;
  defaultSheetTitle: (date: string) => string;
  noMatchesInFilter: string;
  showAll: string;
}

export const translations: Record<Language, Translations> = {
  ar: {
    appName: 'شيت المزرعة',
    currency: 'ج.م',
    hoursUnit: 'س',
    minutesUnit: 'د',
    all: 'الكل',
    other: 'أخرى',
    totalHours: 'إجمالي الساعات',
    totalAmount: 'إجمالي الحساب',
    workers: 'العمال',
    round: 'جولة',
    nextRound: 'جولة جديدة',
    exportBtn: 'تصدير',
    addWorker: 'إضافة عامل',
    sortById: 'بالرقم',
    sortByInserted: 'الإدخال',
    sortByWaiting: 'الانتظار',
    payoutMode: 'الدفع',
    paidAmountLabel: 'المدفوع',
    unpaidAmountLabel: 'المتبقي',
    unpaidOnly: 'غير المدفوع فقط',
    allPaidDone: 'تم الدفع لجميع العمال 🎉',
    activeSection: 'لم يُسجَّل بعد',
    loggedInRound: 'تم تسجيلهم في الجولة',
    noWorkersTitle: 'لا يوجد عمال في هذا الشيت بعد',
    noWorkersSubtitle: 'ابدأ بإضافة رقم التليفون (ID) واسم العامل لتسجيل الوقت بسرعة.',
    allLoggedInRound: 'تم تسجيل جميع العمال في هذه الجولة 🎉',
    finished: 'انتهى',
    finishedSection: 'انتهى عملهم',
    markFinished: 'إنهاء العمل',
    resumeWorker: 'استئناف',
    finishAllBtn: 'إنهاء الكل',
    allFinishedBadge: 'الكل انتهى',
    finishAllTitle: 'إنهاء عمل جميع العمال؟',
    finishAllBody: (count) => `سيتم إيقاف العدادات وإنهاء عمل ${count} عمال نشطين.`,
    finishAllToast: (count) => `تم إنهاء عمل ${count} عمال`,
    handOverPhone: 'تسليم الهاتف',
    handOverConflict: (phoneId, prevName) => `الهاتف ${phoneId} نشط حالياً مع "${prevName}"`,
    handOverConfirmBtn: (prevName) => `إنهاء "${prevName}" وتسليم الهاتف`,
    handOverToast: (phoneId, prevName, nextName) =>
      `تم تسليم ${phoneId} من ${prevName} إلى ${nextName}`,
    reusedIdInfo: (names) => `كان سابقاً مع: ${names} (انتهى)`,
    paid: 'مدفوع',
    unpaid: 'غير مدفوع',
    paidSummary: (paid, total, remaining, currency) =>
      `مدفوع ${paid}/${total} · المتبقي ${remaining} ${currency}`,
    sessionsCount: (count) => (count === 0 ? 'بدون جلسات' : `${count} جلسات`),
    minutesCount: (mins) => `${mins} د`,
    hasNotes: 'يوجد ملاحظة',
    justNow: 'الآن',
    quickAddTitle: 'إضافة عامل جديد',
    phoneIdLabel: 'رقم الهاتف (ID)',
    phoneIdPlaceholder: 'مثال: 2086',
    workerNameLabel: 'اسم العامل',
    workerNamePlaceholder: 'اكتب الاسم أو اختر بالأسفل',
    noteOptionalLabel: 'ملاحظة (اختياري)',
    notePlaceholder: 'سلفة، عطل، ملاحظة...',
    savedWorkersTitle: 'العمال المحفوظون',
    saveAndAddNext: 'حفظ وإضافة التالي',
    saveAndClose: 'حفظ وإغلاق',
    cancel: 'إلغاء',
    errPhoneIdRequired: 'يرجى إدخال رقم الهاتف (ID)',
    errDuplicatePhoneId: (name) => `هذا الرقم مسجَّل بالفعل باسم: ${name}`,
    errNameRequired: 'يرجى إدخال اسم العامل',
    addSession: 'إضافة الجلسة',
    editSession: 'تعديل الجلسة',
    saveChanges: 'حفظ التعديل',
    resetTimer: 'تصفير العداد فقط',
    resetTimerDone: 'تم تصفير العداد',
    projectedTotal: 'الإجمالي بعد الإضافة',
    loggedSessionsTitle: 'الجلسات المسجلة',
    noSessionsYet: 'لا توجد جلسات مسجلة بعد',
    notesLabel: 'ملاحظات',
    deleteSession: 'حذف الجلسة',
    deleteWorker: 'حذف العامل',
    deleteWorkerConfirm: (name) => `هل تريد حذف "${name}" وجميع جلساته؟`,
    editWorkerTitle: 'تعديل بيانات العامل',
    shareReceipt: 'مشاركة إيصال',
    ocrComingSoon: 'مسح الشاشة (قريباً)',
    tabKeypad: 'لوحة الأرقام',
    tabScanScreen: 'مسح الشاشة',
    ocrTakePhoto: 'تصوير الشاشة',
    ocrPickImage: 'اختيار صورة',
    ocrLiveCamera: 'كاميرا مباشرة',
    ocrLiveScan: 'مسح مباشر',
    ocrLiveScanning: 'جاري المسح المباشر...',
    ocrLiveHint: 'حرّك الهاتف أو أمِله لتقليل الانعكاس حتى تثبت الجلسات باللون الأخضر.',
    ocrUseDetected: (count) => `استخدام ${count} جلسات`,
    ocrResetLive: 'مسح الكل',
    ocrZoomLabel: 'تكبير',
    ocrLockedBadge: 'مثبّت',
    ocrCapture: 'التقاط',
    ocrCancelCamera: 'إغلاق الكاميرا',
    ocrCameraError: 'تعذر فتح الكاميرا — استخدم "تصوير الشاشة"',
    ocrTrimTitle: 'قص أعلى / أسفل الصورة',
    ocrTopTrim: 'أعلى',
    ocrBottomTrim: 'أسفل',
    ocrRescan: 'إعادة المسح',
    ocrScanning: 'جاري قراءة الجلسات...',
    ocrLoadingEngine: 'جاري تحميل محرك القراءة...',
    ocrDetectedTitle: (count) => `تم العثور على ${count} جلسات`,
    ocrLatestOnly: 'اليوم / الأحدث فقط',
    ocrDuplicateBadge: 'مكرر',
    ocrOlderDateBadge: 'يوم سابق',
    ocrAddMissing: 'إضافة جلسة ناقصة',
    ocrAddMissingPlaceholder: 'الدقائق (1-120)',
    ocrAddSelectedBtn: (count, formatted, amount, currency) =>
      `إضافة ${count} جلسات (+${formatted} · +${amount} ${currency})`,
    ocrNoResultsTitle: 'لم يتم العثور على جلسات واضحة',
    ocrNoResultsTip: 'أمِل الهاتف قليلاً لتقليل الانعكاس واقترب أكثر من مربعات الوقت.',
    ocrRetake: 'إعادة التصوير',
    ocrOfflineTitle: 'مسح الشاشة بدون إنترنت (OCR)',
    ocrPrepareOffline: 'تجهيز للعمل بدون نت',
    ocrPreparingOffline: 'جاري التحميل...',
    ocrOfflineReady: 'جاهز للعمل بدون إنترنت ✓',
    ocrOfflineHint: 'قم بالتجهيز مرة واحدة على الواي فاي قبل النزول للمزرعة.',
    ocrScanError: 'حدث خطأ أثناء قراءة الصورة — حاول مرة أخرى',
    sessionsBatchAddedToast: (phoneId, name, count, formatted) =>
      `${phoneId} — ${name} (+${count} جلسات · ${formatted})`,
    timerSinceCheck: 'منذ آخر فحص',
    totalLabel: 'الإجمالي',
    hoursLabel: 'الساعات',
    amountLabel: 'الحساب',
    exportTitle: 'تصدير ومشاركة الشيت',
    presetsTitle: 'قوالب سريعة',
    presetPayout: 'ملخص الصرف',
    presetSimpleCash: 'اسم ومبلغ فقط',
    presetFull: 'الشيت الكامل',
    columnsTitle: 'الأعمدة المطلوبة',
    colPhoneId: 'رقم الهاتف (ID)',
    colName: 'الاسم',
    colSessions: 'تفاصيل الجلسات',
    colTotalMinutes: 'مجموع الدقائق',
    colHours: 'عدد الساعات',
    colAmount: 'الحساب بالجنيه',
    colNotes: 'الملاحظات',
    colPaid: 'حالة الدفع',
    includeTotals: 'تضمين الإجماليات',
    exportLanguage: 'لغة التصدير',
    exportSortBy: 'الترتيب حسب',
    sortOptionPhoneId: 'رقم الهاتف',
    sortOptionInserted: 'ترتيب الإدخال',
    sortOptionName: 'الاسم',
    sortOptionAmount: 'الحساب',
    exportExcelBtn: 'تصدير Excel',
    generateImageBtn: 'إنشاء صورة',
    generating: 'جاري الإنشاء...',
    shareBtn: 'مشاركة',
    downloadPngBtn: 'تحميل PNG',
    closePreview: 'إغلاق المعاينة',
    hourlyRateLabel: 'سعر الساعة',
    excelHeaderTotalsHours: 'إجمالي عدد الساعات',
    excelHeaderTotalsAmount: 'إجمالي حساب العمال',
    excelSummaryTitle: 'ملخص الإجماليات',
    sheetsTitle: 'الشيتات والإعدادات',
    newSheet: 'شيت جديد',
    createSheet: 'إنشاء الشيت',
    sheetTitleLabel: 'اسم الشيت',
    sheetTitlePlaceholder: 'مثال: يوم الخميس',
    sheetDateLabel: 'التاريخ',
    editCurrentSheet: 'تعديل الشيت الحالي',
    deleteSheet: 'حذف الشيت',
    deleteSheetConfirm: (title) => `هل تريد حذف شيت "${title}" نهائياً؟`,
    cannotDeleteLastSheet: 'لا يمكن حذف آخر شيت',
    backupSection: 'نقل البيانات / نسخة احتياطية',
    exportJsonBtn: 'تصدير ملف JSON',
    importJsonBtn: 'استيراد ملف JSON',
    importSuccess: 'تم استيراد الشيت بنجاح',
    importFailed: 'ملف غير صالح — فشل الاستيراد',
    rosterSection: 'العمال المحفوظون',
    noSavedRoster: 'لا توجد أسماء محفوظة بعد',
    undo: 'تراجع',
    sessionAddedToast: (phoneId, name, formatted) => `${phoneId} — ${name} (+${formatted})`,
    sessionDeletedToast: (phoneId, formatted) => `تم حذف جلسة ${formatted} من ${phoneId}`,
    workerAddedToast: (phoneId, name) => `تمت إضافة ${phoneId} — ${name}`,
    nextRoundToast: (round) => `بدأت الجولة ${round}`,
    receiptTitle: 'إيصال عمل',
    dateLabel: 'التاريخ',
    saved: 'تم الحفظ',
    done: 'تم',
    edit: 'تعديل',
    close: 'إغلاق',
    confirm: 'تأكيد',
    defaultSheetTitle: (date) => `شيت ${date}`,
    noMatchesInFilter: 'لا يوجد عمال في هذه المجموعة',
    showAll: 'عرض الكل',
  },
  en: {
    appName: 'FarmingSheet',
    currency: 'EGP',
    hoursUnit: 'h',
    minutesUnit: 'm',
    all: 'All',
    other: 'Other',
    totalHours: 'Total Hours',
    totalAmount: 'Total Payout',
    workers: 'Workers',
    round: 'Round',
    nextRound: 'Next Round',
    exportBtn: 'Export',
    addWorker: 'Add Worker',
    sortById: 'By ID',
    sortByInserted: 'Order',
    sortByWaiting: 'Waiting',
    payoutMode: 'Payout',
    paidAmountLabel: 'Paid',
    unpaidAmountLabel: 'Unpaid',
    unpaidOnly: 'Unpaid only',
    allPaidDone: 'All workers have been paid 🎉',
    activeSection: 'Not logged yet',
    loggedInRound: 'Logged in Round',
    noWorkersTitle: 'No workers in this sheet yet',
    noWorkersSubtitle: 'Add each phone ID and worker name to start tracking minutes fast.',
    allLoggedInRound: 'Everyone logged in this round 🎉',
    finished: 'Finished',
    finishedSection: 'Finished Shift',
    markFinished: 'Finish Shift',
    resumeWorker: 'Resume',
    finishAllBtn: 'Finish All',
    allFinishedBadge: 'All Finished',
    finishAllTitle: 'Finish shift for all workers?',
    finishAllBody: (count) => `This will stop timers and mark ${count} active workers as finished.`,
    finishAllToast: (count) => `Marked ${count} workers as finished`,
    handOverPhone: 'Hand Over Phone',
    handOverConflict: (phoneId, prevName) => `Phone ${phoneId} is currently active with "${prevName}"`,
    handOverConfirmBtn: (prevName) => `Finish "${prevName}" & Hand Over`,
    handOverToast: (phoneId, prevName, nextName) =>
      `Handed ${phoneId} from ${prevName} to ${nextName}`,
    reusedIdInfo: (names) => `Previously with: ${names} (Finished)`,
    paid: 'Paid',
    unpaid: 'Unpaid',
    paidSummary: (paid, total, remaining, currency) =>
      `Paid ${paid}/${total} · Remaining ${remaining} ${currency}`,
    sessionsCount: (count) => (count === 0 ? 'No sessions' : `${count} sessions`),
    minutesCount: (mins) => `${mins}m`,
    hasNotes: 'Has note',
    justNow: 'Now',
    quickAddTitle: 'Add Worker',
    phoneIdLabel: 'Phone ID',
    phoneIdPlaceholder: 'e.g. 2086',
    workerNameLabel: 'Worker Name',
    workerNamePlaceholder: 'Type name or tap below',
    noteOptionalLabel: 'Note (optional)',
    notePlaceholder: 'Advance, phone issue, note...',
    savedWorkersTitle: 'Saved Workers',
    saveAndAddNext: 'Save & Add Next',
    saveAndClose: 'Save & Close',
    cancel: 'Cancel',
    errPhoneIdRequired: 'Please enter a phone ID',
    errDuplicatePhoneId: (name) => `This ID is already assigned to: ${name}`,
    errNameRequired: 'Please enter a worker name',
    addSession: 'Add Session',
    editSession: 'Edit Session',
    saveChanges: 'Save Changes',
    resetTimer: 'Reset Timer Only',
    resetTimerDone: 'Timer reset',
    projectedTotal: 'New Total',
    loggedSessionsTitle: 'Logged Sessions',
    noSessionsYet: 'No sessions logged yet',
    notesLabel: 'Notes',
    deleteSession: 'Delete Session',
    deleteWorker: 'Delete Worker',
    deleteWorkerConfirm: (name) => `Delete "${name}" and all recorded sessions?`,
    editWorkerTitle: 'Edit Worker',
    shareReceipt: 'Share Receipt',
    ocrComingSoon: 'Scan Screen (Soon)',
    tabKeypad: 'Keypad',
    tabScanScreen: 'Scan Screen',
    ocrTakePhoto: 'Take Photo',
    ocrPickImage: 'Pick Image',
    ocrLiveCamera: 'Live Camera',
    ocrLiveScan: 'Live Scan',
    ocrLiveScanning: 'Scanning live...',
    ocrLiveHint: 'Tilt slightly away from glare until session pills lock in green.',
    ocrUseDetected: (count) => `Use ${count} Sessions`,
    ocrResetLive: 'Reset',
    ocrZoomLabel: 'Zoom',
    ocrLockedBadge: 'Locked',
    ocrCapture: 'Capture',
    ocrCancelCamera: 'Close Camera',
    ocrCameraError: 'Camera unavailable — use "Take Photo" instead',
    ocrTrimTitle: 'Trim Top / Bottom',
    ocrTopTrim: 'Top',
    ocrBottomTrim: 'Bottom',
    ocrRescan: 'Re-scan',
    ocrScanning: 'Reading sessions...',
    ocrLoadingEngine: 'Loading OCR engine...',
    ocrDetectedTitle: (count) => `Found ${count} sessions`,
    ocrLatestOnly: 'Latest / Today only',
    ocrDuplicateBadge: 'Duplicate',
    ocrOlderDateBadge: 'Older date',
    ocrAddMissing: 'Add missing',
    ocrAddMissingPlaceholder: 'Minutes (1-120)',
    ocrAddSelectedBtn: (count, formatted, amount, currency) =>
      `Add ${count} sessions (+${formatted} · +${amount} ${currency})`,
    ocrNoResultsTitle: 'No clear sessions detected',
    ocrNoResultsTip: 'Tilt slightly to reduce screen glare and frame the session tiles closer.',
    ocrRetake: 'Retake Photo',
    ocrOfflineTitle: 'Offline Screen OCR',
    ocrPrepareOffline: 'Prepare Offline OCR',
    ocrPreparingOffline: 'Downloading...',
    ocrOfflineReady: 'Offline OCR Ready ✓',
    ocrOfflineHint: 'Download once on Wi-Fi before heading offline.',
    ocrScanError: 'Could not scan image — please try again',
    sessionsBatchAddedToast: (phoneId, name, count, formatted) =>
      `${phoneId} — ${name} (+${count} sessions · ${formatted})`,
    timerSinceCheck: 'Since last check',
    totalLabel: 'Total',
    hoursLabel: 'Hours',
    amountLabel: 'Amount',
    exportTitle: 'Export & Share Sheet',
    presetsTitle: 'Quick Presets',
    presetPayout: 'Payout Summary',
    presetSimpleCash: 'Name & Amount',
    presetFull: 'Full Sheet',
    columnsTitle: 'Columns to Include',
    colPhoneId: 'Phone ID',
    colName: 'Name',
    colSessions: 'Sessions Breakdown',
    colTotalMinutes: 'Total Minutes',
    colHours: 'Final Hours',
    colAmount: 'Amount (EGP)',
    colNotes: 'Notes',
    colPaid: 'Paid Status',
    includeTotals: 'Include Totals Summary',
    exportLanguage: 'Export Language',
    exportSortBy: 'Sort By',
    sortOptionPhoneId: 'Phone ID',
    sortOptionInserted: 'Insert Order',
    sortOptionName: 'Name',
    sortOptionAmount: 'Amount',
    exportExcelBtn: 'Export Excel',
    generateImageBtn: 'Generate Image',
    generating: 'Generating...',
    shareBtn: 'Share',
    downloadPngBtn: 'Download PNG',
    closePreview: 'Close Preview',
    hourlyRateLabel: 'Hourly Rate',
    excelHeaderTotalsHours: 'Total Hours',
    excelHeaderTotalsAmount: 'Total Payout',
    excelSummaryTitle: 'Totals Summary',
    sheetsTitle: 'Sheets & Settings',
    newSheet: 'New Sheet',
    createSheet: 'Create Sheet',
    sheetTitleLabel: 'Sheet Title',
    sheetTitlePlaceholder: 'e.g. Thursday Shift',
    sheetDateLabel: 'Date',
    editCurrentSheet: 'Edit Current Sheet',
    deleteSheet: 'Delete Sheet',
    deleteSheetConfirm: (title) => `Permanently delete "${title}"?`,
    cannotDeleteLastSheet: 'Cannot delete the last sheet',
    backupSection: 'Phone Handoff / Backup',
    exportJsonBtn: 'Export JSON File',
    importJsonBtn: 'Import JSON File',
    importSuccess: 'Sheet imported successfully',
    importFailed: 'Invalid file — import failed',
    rosterSection: 'Saved Roster',
    noSavedRoster: 'No saved workers yet',
    undo: 'Undo',
    sessionAddedToast: (phoneId, name, formatted) => `${phoneId} — ${name} (+${formatted})`,
    sessionDeletedToast: (phoneId, formatted) => `Removed ${formatted} from ${phoneId}`,
    workerAddedToast: (phoneId, name) => `Added ${phoneId} — ${name}`,
    nextRoundToast: (round) => `Started Round ${round}`,
    receiptTitle: 'Work Receipt',
    dateLabel: 'Date',
    saved: 'Saved',
    done: 'Done',
    edit: 'Edit',
    close: 'Close',
    confirm: 'Confirm',
    defaultSheetTitle: (date) => `Sheet ${date}`,
    noMatchesInFilter: 'No workers in this group',
    showAll: 'Show All',
  },
};

export function useI18n(lang: Language) {
  const isRtl = lang === 'ar';
  return {
    t: translations[lang],
    isRtl,
    dir: (isRtl ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
  };
}
