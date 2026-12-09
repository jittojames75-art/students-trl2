import React, { useState, useEffect } from 'react';
import { useAcademy } from '../context/AcademyContext';
import { 
  SlidersHorizontal, 
  DollarSign, 
  Percent, 
  CheckCircle2, 
  AlertCircle, 
  X, 
  ArrowRight, 
  RefreshCw,
  FileText,
  Sparkles,
  HelpCircle,
  Tag,
  Plus,
  Trash2,
  Edit3
} from 'lucide-react';

export default function FeeAdjustmentModal() {
  const {
    isFeeAdjustmentModalOpen,
    closeFeeAdjustment,
    selectedStudentForAdjustment,
    feeAdjustmentInitialMode,
    adjustStudentFee,
    openInvoice,
    settings,
    addToast
  } = useAcademy();

  const student = selectedStudentForAdjustment;

  // Adjustment mode: 'discount' | 'target_due' | 'target_total' | 'surcharge' | 'edit_all'
  const [adjustmentMode, setAdjustmentMode] = useState('discount');
  const [inputValue, setInputValue] = useState('');
  const [editableTotalFee, setEditableTotalFee] = useState('');
  const [editablePaidAmount, setEditablePaidAmount] = useState('');
  const [reasonCategory, setReasonCategory] = useState('Merit Scholarship');
  const [customReason, setCustomReason] = useState('');
  const [distributionMode, setDistributionMode] = useState('even'); // 'even' | 'manual'
  const [manualInstallments, setManualInstallments] = useState([]);

  // Reset state when student or initial mode changes
  useEffect(() => {
    if (student && isFeeAdjustmentModalOpen) {
      const startManual = feeAdjustmentInitialMode === 'manual';
      setAdjustmentMode(startManual ? 'edit_all' : 'discount');
      setInputValue('');
      setEditableTotalFee(String(Number(student.totalFee) || 0));
      setEditablePaidAmount(String(Number(student.paidAmount) || 0));
      setReasonCategory(startManual ? 'Management Discretion Waiver' : 'Merit Scholarship');
      setCustomReason('');
      setDistributionMode(startManual ? 'manual' : 'even');
      setManualInstallments(
        (student.installments || []).map((i, idx) => ({
          ...i,
          month: i.month || idx + 1,
          title: i.title || `Month ${idx + 1} Installment`,
          amount: Number(i.amount) || 0,
          dueDate: i.dueDate || new Date().toISOString().split('T')[0],
          status: i.status || 'pending',
          paidDate: i.paidDate || ''
        }))
      );
    }
  }, [student, isFeeAdjustmentModalOpen, feeAdjustmentInitialMode]);

  if (!isFeeAdjustmentModalOpen || !student) return null;

  const currentTotal = Number(student.totalFee) || 0;
  const currentPaid = Number(student.paidAmount) || 0;
  const currentDue = Number(student.remainingBalance) ?? Math.max(0, currentTotal - currentPaid);

  const numInput = Number(inputValue) || 0;

  // Compute newTotal, newPaid, and newDue based on mode
  let newTotal = currentTotal;
  let newPaid = currentPaid;
  let newDue = currentDue;
  let effectiveDiscount = 0;

  if (adjustmentMode === 'edit_all') {
    newTotal = Math.max(0, Number(editableTotalFee) || 0);
    newPaid = Math.max(0, Number(editablePaidAmount) || 0);
    newDue = Math.max(0, newTotal - newPaid);
    effectiveDiscount = currentTotal - newTotal;
  } else if (adjustmentMode === 'discount') {
    effectiveDiscount = Math.min(currentDue, Math.max(0, numInput));
    newTotal = Math.max(currentPaid, currentTotal - effectiveDiscount);
    newDue = Math.max(0, newTotal - currentPaid);
  } else if (adjustmentMode === 'surcharge') {
    const surcharge = Math.max(0, numInput);
    newTotal = currentTotal + surcharge;
    newDue = currentDue + surcharge;
    effectiveDiscount = -surcharge;
  } else if (adjustmentMode === 'target_due') {
    newDue = Math.max(0, numInput);
    newTotal = currentPaid + newDue;
    effectiveDiscount = currentTotal - newTotal;
  } else if (adjustmentMode === 'target_total') {
    newTotal = Math.max(currentPaid, numInput);
    newDue = Math.max(0, newTotal - currentPaid);
    effectiveDiscount = currentTotal - newTotal;
  }

  // Calculate unpaid installments re-balancing
  const unpaidInstallments = (student.installments || []).filter(i => i.status !== 'paid');
  const unpaidCount = unpaidInstallments.length || 1;
  const perInstallmentShare = Math.round(newDue / unpaidCount);

  const manualSumAll = manualInstallments.reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
  const manualSumPaid = manualInstallments
    .filter((i) => i.status === 'paid')
    .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
  const manualSumDue = manualInstallments
    .filter((i) => i.status !== 'paid')
    .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);

  const handleManualInstChange = (index, field, value) => {
    setManualInstallments((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const updated = { ...item, [field]: field === 'amount' ? Math.max(0, Number(value) || 0) : value };
        if (field === 'status' && value === 'paid' && !updated.paidDate) {
          updated.paidDate = new Date().toISOString().split('T')[0];
        }
        if (field === 'status' && value !== 'paid') {
          updated.paidDate = '';
        }
        return updated;
      })
    );
  };

  const handleAddManualInstallment = () => {
    const nextMonth = manualInstallments.length + 1;
    const lastDue = manualInstallments[manualInstallments.length - 1]?.dueDate || new Date().toISOString().split('T')[0];
    const parts = lastDue.split('-').map(Number);
    const nextDue = parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 30)).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0];

    setManualInstallments((prev) => [
      ...prev,
      {
        id: `inst-custom-${Date.now()}-${nextMonth}`,
        month: nextMonth,
        title: `Month ${nextMonth} Installment`,
        amount: 0,
        dueDate: nextDue,
        status: 'pending',
        paidDate: ''
      }
    ]);
  };

  const handleRemoveManualInstallment = (index) => {
    if (manualInstallments.length <= 1) {
      addToast('At least one installment milestone is required.', 'warning');
      return;
    }
    setManualInstallments((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((item, idx) => ({ ...item, month: idx + 1 }))
    );
  };

  const handleSyncTotalsFromInstallments = () => {
    setAdjustmentMode('edit_all');
    setEditableTotalFee(String(manualSumAll));
    setEditablePaidAmount(String(manualSumPaid));
    addToast(`Synced fees from installments: Total ${settings.currency}${manualSumAll.toLocaleString()} • Paid ${settings.currency}${manualSumPaid.toLocaleString()}`, 'info');
  };

  const handleEvenSplitManualUnpaid = () => {
    const unpaidRows = manualInstallments.filter((i) => i.status !== 'paid');
    if (unpaidRows.length === 0) return;
    const share = Math.round(newDue / unpaidRows.length);
    let rem = newDue;
    let seen = 0;
    setManualInstallments((prev) =>
      prev.map((inst) => {
        if (inst.status === 'paid') return inst;
        seen += 1;
        const amt = seen === unpaidRows.length ? rem : share;
        rem = Math.max(0, rem - amt);
        return { ...inst, amount: amt };
      })
    );
  };

  // Quick preset handlers
  const handlePresetDiscount = (amt) => {
    setAdjustmentMode('discount');
    setInputValue(amt.toString());
  };

  const handlePresetPercentage = (pct) => {
    setAdjustmentMode('discount');
    const amt = Math.round(currentTotal * (pct / 100));
    setInputValue(amt.toString());
  };

  const handlePresetDue = (targetDueAmt) => {
    setAdjustmentMode('target_due');
    setInputValue(targetDueAmt.toString());
  };

  const handleSave = async (openInvoiceAfter = false) => {
    const finalReason = customReason.trim() ? `${reasonCategory}: ${customReason.trim()}` : reasonCategory;

    // Build finalized installments
    let finalInstallments = [];
    if (distributionMode === 'manual') {
      finalInstallments = manualInstallments.map((inst, idx) => ({
        ...inst,
        month: idx + 1,
        amount: Math.max(0, Number(inst.amount) || 0),
        paidDate: inst.status === 'paid' ? (inst.paidDate || new Date().toISOString().split('T')[0]) : null
      }));
    } else {
      let runningDue = newDue;
      const totalUnpaid = unpaidInstallments.length;
      let unpaidSeen = 0;

      finalInstallments = (student.installments || []).map((inst) => {
        if (inst.status === 'paid') return inst;
        unpaidSeen += 1;
        const isLastUnpaid = unpaidSeen === totalUnpaid;
        const allocated = isLastUnpaid ? runningDue : perInstallmentShare;
        runningDue = Math.max(0, runningDue - allocated);

        return {
          ...inst,
          amount: newDue === 0 ? 0 : allocated,
          status: newDue === 0 ? 'paid' : 'pending'
        };
      });
    }

    const updated = await adjustStudentFee(student.id, {
      newTotalFee: newTotal,
      newPaidAmount: newPaid,
      newRemainingBalance: newDue,
      discountAmount: effectiveDiscount,
      adjustmentReason: finalReason,
      adjustmentType: adjustmentMode,
      installments: finalInstallments,
      replaceInstallments: true
    });

    closeFeeAdjustment();

    if (openInvoiceAfter && updated) {
      setTimeout(() => {
        openInvoice(updated, student.programType === 'internship' ? 'retainer' : 'tax');
      }, 150);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="glass-card rounded-2xl max-w-2xl w-full p-4 sm:p-6 border shadow-2xl bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 max-h-[94vh] overflow-y-auto space-y-4">
        
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-600 text-white shadow-md shadow-cyan-500/20">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  Adjust Tuition Fee & Due Amount
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-200">
                  Ledger Modification
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Convosis Financial Management • Adjust concessions, waivers, surcharges, and remaining due.
              </p>
            </div>
          </div>

          <button
            onClick={closeFeeAdjustment}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Candidate Identifier Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-2">
            <img
              src={student.avatar}
              alt={student.name}
              className="w-7 h-7 rounded-full object-cover border border-slate-300 dark:border-slate-700"
            />
            <div>
              <span className="font-bold text-slate-900 dark:text-slate-100">{student.name}</span>
              <span className="text-[10px] font-mono text-slate-400 ml-1.5">({student.id})</span>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium border border-slate-200 dark:border-slate-600">
              {student.programTitle}
            </span>
            <span className="text-slate-400">Enrolled: {student.enrollmentDate}</span>
          </div>
        </div>

        {/* Current Financial Status Cards */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Current Total Fee</span>
            <span className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-200">
              {settings.currency}{currentTotal.toLocaleString()}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50">
            <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400 block tracking-wider">Paid to Date</span>
            <span className="text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
              {settings.currency}{currentPaid.toLocaleString()}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50">
            <span className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400 block tracking-wider">Current Due Amount</span>
            <span className="text-base sm:text-lg font-extrabold text-amber-700 dark:text-amber-300">
              {settings.currency}{currentDue.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Adjustment Mode Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
            Select Adjustment Method
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => { setAdjustmentMode('discount'); setInputValue(''); }}
              className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                adjustmentMode === 'discount'
                  ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs font-bold'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-400'
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>Discount</span>
                <span>(-)</span>
              </div>
              <div className="text-[10px] opacity-80 mt-0.5">Scholarship / waiver</div>
            </button>

            <button
              type="button"
              onClick={() => { setAdjustmentMode('target_due'); setInputValue(currentDue.toString()); }}
              className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                adjustmentMode === 'target_due'
                  ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs font-bold'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-400'
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>Set Due</span>
                <span>(=)</span>
              </div>
              <div className="text-[10px] opacity-80 mt-0.5">Target due amount</div>
            </button>

            <button
              type="button"
              onClick={() => { setAdjustmentMode('target_total'); setInputValue(currentTotal.toString()); }}
              className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                adjustmentMode === 'target_total'
                  ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs font-bold'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-400'
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>Set Total</span>
                <span>({settings.currency})</span>
              </div>
              <div className="text-[10px] opacity-80 mt-0.5">Package fee</div>
            </button>

            <button
              type="button"
              onClick={() => { setAdjustmentMode('surcharge'); setInputValue(''); }}
              className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                adjustmentMode === 'surcharge'
                  ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs font-bold'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-400'
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>Surcharge</span>
                <span>(+)</span>
              </div>
              <div className="text-[10px] opacity-80 mt-0.5">Exam / ext. fee</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setAdjustmentMode('edit_all');
                setEditableTotalFee(String(currentTotal));
                setEditablePaidAmount(String(currentPaid));
                setDistributionMode('manual');
              }}
              className={`p-2 rounded-xl border text-left transition-all cursor-pointer col-span-2 sm:col-span-1 ${
                adjustmentMode === 'edit_all'
                  ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs font-bold'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-cyan-400'
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>Edit All</span>
                <Edit3 className="w-3 h-3" />
              </div>
              <div className="text-[10px] opacity-80 mt-0.5">All fees & schedule</div>
            </button>
          </div>
        </div>

        {/* Input Field & Quick Presets */}
        {adjustmentMode === 'edit_all' ? (
          <div className="p-3.5 rounded-xl border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50/30 dark:bg-cyan-950/15 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Direct Fee Amounts Editor (Total & Paid)
              </span>
              <button
                type="button"
                onClick={handleSyncTotalsFromInstallments}
                className="text-[10px] font-bold text-cyan-700 hover:text-cyan-900 underline cursor-pointer"
              >
                Sync from Installments ({settings.currency}{manualSumAll.toLocaleString()})
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Total Program Fee ({settings.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  value={editableTotalFee}
                  onChange={(e) => setEditableTotalFee(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold text-xs outline-hidden focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Paid Amount ({settings.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  value={editablePaidAmount}
                  onChange={(e) => setEditablePaidAmount(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold text-emerald-700 text-xs outline-hidden focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Computed Balance Due
                </label>
                <div className="w-full px-3 py-1.5 rounded-lg bg-amber-50/70 border border-amber-200 font-extrabold text-amber-700 text-xs">
                  {settings.currency}{newDue.toLocaleString()}
                </div>
              </div>
            </div>
          </div>
        ) : (
        <div className="p-3.5 rounded-xl border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50/30 dark:bg-cyan-950/15 space-y-3">
          <div>
            <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1">
              {adjustmentMode === 'discount' && 'Discount / Concession Amount (₹)'}
              {adjustmentMode === 'target_due' && 'Target Remaining Due Amount (₹)'}
              {adjustmentMode === 'target_total' && 'Revised Total Package Fee (₹)'}
              {adjustmentMode === 'surcharge' && 'Additional Surcharge Amount (₹)'}
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-500 text-sm">
                {settings.currency}
              </span>
              <input
                type="number"
                min="0"
                step="100"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="0"
                className="w-full pl-8 pr-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold text-sm focus:ring-2 focus:ring-cyan-500 outline-hidden"
              />
            </div>
          </div>

          {/* Quick preset chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 font-semibold flex items-center gap-1 mr-1">
              <Sparkles className="w-3 h-3 text-cyan-600" /> Presets:
            </span>
            {adjustmentMode === 'discount' && (
              <>
                <button
                  type="button"
                  onClick={() => handlePresetDiscount(2500)}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹2,500 Off
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetDiscount(5000)}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹5,000 Off
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetDiscount(10000)}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹10,000 Off
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetPercentage(10)}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  10% Off
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetPercentage(20)}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  20% Off
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetDiscount(currentDue)}
                  className="px-2 py-0.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 hover:border-emerald-500 cursor-pointer font-bold"
                >
                  Full Due Waiver (₹0 Due)
                </button>
              </>
            )}

            {adjustmentMode === 'target_due' && (
              <>
                <button
                  type="button"
                  onClick={() => handlePresetDue(0)}
                  className="px-2 py-0.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 hover:border-emerald-500 cursor-pointer font-bold"
                >
                  ₹0 Due (Fully Settled)
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetDue(10000)}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹10,000 Due
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetDue(15000)}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹15,000 Due
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetDue(20000)}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹20,000 Due
                </button>
              </>
            )}

            {adjustmentMode === 'target_total' && (
              <>
                <button
                  type="button"
                  onClick={() => { setInputValue('15000'); }}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹15,000 Flat
                </button>
                <button
                  type="button"
                  onClick={() => { setInputValue('20000'); }}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹20,000 Flat
                </button>
                <button
                  type="button"
                  onClick={() => { setInputValue('25000'); }}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹25,000 Flat
                </button>
                <button
                  type="button"
                  onClick={() => { setInputValue('30000'); }}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  ₹30,000 Flat
                </button>
              </>
            )}

            {adjustmentMode === 'surcharge' && (
              <>
                <button
                  type="button"
                  onClick={() => { setInputValue('1000'); }}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  +₹1,000 Exam Fee
                </button>
                <button
                  type="button"
                  onClick={() => { setInputValue('2500'); }}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  +₹2,500 Lab / Cert
                </button>
                <button
                  type="button"
                  onClick={() => { setInputValue('5000'); }}
                  className="px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-cyan-500 cursor-pointer font-medium"
                >
                  +₹5,000 Course Module
                </button>
              </>
            )}
          </div>
        </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div>
            <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
              Adjustment Reason Category
            </label>
            <select
              value={reasonCategory}
              onChange={(e) => setReasonCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-medium outline-hidden"
            >
              <option value="Merit Scholarship">Merit Scholarship</option>
              <option value="Convosis Early Bird Concession">Convosis Early Bird Concession</option>
              <option value="Institutional / College Partnership">Institutional / College Partnership</option>
              <option value="Sibling / Referral Concession">Sibling / Referral Concession</option>
              <option value="Management Discretion Waiver">Management Discretion Waiver</option>
              <option value="Financial Hardship Aid">Financial Hardship Aid</option>
              <option value="Examination / Certification Add-on">Examination / Certification Add-on</option>
              <option value="Late Registration Fee">Late Registration Fee</option>
            </select>
          </div>

          <div>
            <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
              Specific Remarks / Approval Ref (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Approved by Director, Ref #ADM-402"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 outline-hidden"
            />
          </div>
        </div>

        {/* Real-Time Impact Comparison Table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden text-xs">
          <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 font-bold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span>Ledger Adjustment Impact Preview</span>
            <span className="text-[10px] text-slate-400 font-normal">Auto-reconciles base fee & GST</span>
          </div>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase text-slate-400 font-bold bg-slate-50/40">
                <th className="py-2 px-3">Metric</th>
                <th className="py-2 px-3">Before Adjustment</th>
                <th className="py-2 px-3">After Adjustment</th>
                <th className="py-2 px-3 text-right">Net Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="py-2 px-3 font-medium text-slate-700 dark:text-slate-300">Total Program Fee</td>
                <td className="py-2 px-3 font-semibold text-slate-500">{settings.currency}{currentTotal.toLocaleString()}</td>
                <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100">{settings.currency}{newTotal.toLocaleString()}</td>
                <td className={`py-2 px-3 text-right font-bold ${newTotal < currentTotal ? 'text-emerald-600' : newTotal > currentTotal ? 'text-rose-600' : 'text-slate-400'}`}>
                  {newTotal < currentTotal && `-₹${(currentTotal - newTotal).toLocaleString()}`}
                  {newTotal > currentTotal && `+₹${(newTotal - currentTotal).toLocaleString()}`}
                  {newTotal === currentTotal && '₹0'}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-medium text-slate-700 dark:text-slate-300">Paid to Date</td>
                <td className="py-2 px-3 font-semibold text-emerald-600">{settings.currency}{currentPaid.toLocaleString()}</td>
                <td className="py-2 px-3 font-semibold text-emerald-600">{settings.currency}{newPaid.toLocaleString()}</td>
                <td className={`py-2 px-3 text-right font-bold ${newPaid !== currentPaid ? 'text-cyan-700' : 'text-slate-400'}`}>
                  {newPaid > currentPaid && `+${settings.currency}${(newPaid - currentPaid).toLocaleString()}`}
                  {newPaid < currentPaid && `-${settings.currency}${(currentPaid - newPaid).toLocaleString()}`}
                  {newPaid === currentPaid && 'Unchanged'}
                </td>
              </tr>
              <tr className="bg-amber-50/40 dark:bg-amber-950/20 font-bold">
                <td className="py-2.5 px-3 text-amber-900 dark:text-amber-200">Remaining Due Amount</td>
                <td className="py-2.5 px-3 text-amber-700 dark:text-amber-400">{settings.currency}{currentDue.toLocaleString()}</td>
                <td className="py-2.5 px-3 text-lg text-amber-700 dark:text-amber-300">
                  {settings.currency}{newDue.toLocaleString()}
                </td>
                <td className={`py-2.5 px-3 text-right font-extrabold ${newDue < currentDue ? 'text-emerald-600' : newDue > currentDue ? 'text-rose-600' : 'text-slate-400'}`}>
                  {newDue < currentDue && `-₹${(currentDue - newDue).toLocaleString()} Due`}
                  {newDue > currentDue && `+₹${(newDue - currentDue).toLocaleString()} Due`}
                  {newDue === currentDue && 'Unchanged'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Installment Milestone Redistribution & Manual Editor */}
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <span>
                Installment Schedule ({distributionMode === 'manual' ? manualInstallments.length : (student.installments?.length || 0)} Milestones)
              </span>
            </span>

            <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]">
              <button
                type="button"
                onClick={() => setDistributionMode('even')}
                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-all ${
                  distributionMode === 'even'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                Auto-Balance
              </button>
              <button
                type="button"
                onClick={() => setDistributionMode('manual')}
                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-all ${
                  distributionMode === 'manual'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                Edit All Installments
              </button>
            </div>
          </div>

          {distributionMode === 'manual' ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                <span className="text-slate-600 dark:text-slate-300">
                  Sum: <strong>{settings.currency}{manualSumAll.toLocaleString()}</strong> • Paid: <strong className="text-emerald-700">{settings.currency}{manualSumPaid.toLocaleString()}</strong> • Unpaid: <strong className="text-amber-700">{settings.currency}{manualSumDue.toLocaleString()}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleEvenSplitManualUnpaid}
                    className="text-cyan-700 hover:underline font-bold cursor-pointer"
                  >
                    Auto-Split Due
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncTotalsFromInstallments}
                    className="text-emerald-700 hover:underline font-bold cursor-pointer"
                  >
                    Sync Totals
                  </button>
                  <button
                    type="button"
                    onClick={handleAddManualInstallment}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-600 hover:bg-cyan-700 text-white font-bold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                {manualInstallments.map((inst, idx) => (
                  <div
                    key={inst.id || idx}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <div className="sm:col-span-4">
                      <label className="text-[9px] font-bold uppercase text-slate-400 block">Title</label>
                      <input
                        type="text"
                        value={inst.title}
                        onChange={(e) => handleManualInstChange(idx, 'title', e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-[11px] font-semibold outline-hidden"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[9px] font-bold uppercase text-slate-400 block">Amount ({settings.currency})</label>
                      <input
                        type="number"
                        min="0"
                        value={inst.amount}
                        onChange={(e) => handleManualInstChange(idx, 'amount', e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-[11px] font-bold outline-hidden"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="text-[9px] font-bold uppercase text-slate-400 block">Due Date</label>
                      <input
                        type="date"
                        value={inst.dueDate || ''}
                        onChange={(e) => handleManualInstChange(idx, 'dueDate', e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-[11px] outline-hidden"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[9px] font-bold uppercase text-slate-400 block">Status</label>
                      <select
                        value={inst.status}
                        onChange={(e) => handleManualInstChange(idx, 'status', e.target.value)}
                        className="w-full px-1.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-[11px] font-bold outline-hidden cursor-pointer"
                      >
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="overdue">Overdue</option>
                      </select>
                    </div>
                    <div className="sm:col-span-1 flex justify-end pt-3">
                      <button
                        type="button"
                        onClick={() => handleRemoveManualInstallment(idx)}
                        className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Remove installment row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="text-[10px] text-slate-500">
                {newDue === 0 ? 'All milestones will be marked Settled' : `Even distribution of ${settings.currency}${newDue.toLocaleString()} across remaining ${unpaidCount} unpaid milestone(s)`}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {student.installments?.map((inst, idx) => {
                  const isPaid = inst.status === 'paid';
                  const targetAmt = isPaid ? inst.amount : (newDue === 0 ? 0 : perInstallmentShare);

                  return (
                    <div
                      key={inst.id || idx}
                      className={`p-2.5 rounded-lg border text-xs flex flex-col justify-between ${
                        isPaid
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-[11px] truncate">
                          {inst.title || `Month ${inst.month}`}
                        </span>
                        {isPaid ? (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                            Paid
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                            Pending
                          </span>
                        )}
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className="text-[10px] text-slate-400">Amount:</span>
                        <span className={`font-bold ${isPaid ? 'text-emerald-700' : 'text-slate-900 dark:text-slate-100'}`}>
                          {settings.currency}{targetAmt.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Modal Action Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={closeFeeAdjustment}
            className="w-full sm:w-auto px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0a2f5c] hover:bg-[#072447] text-white shadow-xs cursor-pointer transition-all"
              title="Apply adjustment and open official Retainer Invoice preview"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Apply & Open Retainer</span>
            </button>

            <button
              type="button"
              onClick={() => handleSave(false)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-700 text-white shadow-md shadow-cyan-500/25 cursor-pointer transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm & Update Due (₹{newDue.toLocaleString()})</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

