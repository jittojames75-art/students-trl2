import React, { useState, useEffect } from 'react';
import { useAcademy } from '../context/AcademyContext';
import { UserPlus, BookOpen, Briefcase, CreditCard, X, Percent, CheckCircle2, FileText, Calendar, RotateCcw } from 'lucide-react';

function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysToIsoDate(isoDate, days) {
  const parts = (isoDate || getTodayIsoDate()).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return getTodayIsoDate();
  const utc = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return utc.toISOString().split('T')[0];
}

export default function NewAdmissionModal() {
  const { 
    isAdmissionModalOpen, 
    setIsAdmissionModalOpen, 
    courses, 
    internships, 
    dualPrograms,
    settings, 
    addStudent,
    openInvoice
  } = useAcademy();

  const allPrograms = [...courses, ...internships, ...(dualPrograms || [])];

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    address: 'Vilayil Veedu, Ellukala , Puthuppally P.O, Kottayam',
    enrollmentDate: getTodayIsoDate(),
    programId: allPrograms[0]?.id || '',
    paymentMode: 'installment', // 'full' or 'installment'
    initialPaymentMade: false,
    paymentMethod: 'UPI / QR Instant Pay'
  });

  const [customTotalFee, setCustomTotalFee] = useState('');
  const [feeDiscount, setFeeDiscount] = useState('');
  const [discountReason, setDiscountReason] = useState('Merit Scholarship');
  const [customInstallmentMonths, setCustomInstallmentMonths] = useState(3);
  const [editableInstallments, setEditableInstallments] = useState([]);
  const [hasCustomInstallments, setHasCustomInstallments] = useState(false);

  const buildDefaultInstallments = (count, totalAmt, baseAmt, gstPct, startDate, curr = '₹') => {
    const safeCount = Math.max(1, Number(count) || 1);
    const perMonth = Math.round(totalAmt / safeCount);
    const basePerMonth = Math.round(baseAmt / safeCount);
    return Array.from({ length: safeCount }, (_, i) => {
      const isLast = i === safeCount - 1;
      const allocated = isLast ? Math.max(0, totalAmt - perMonth * (safeCount - 1)) : perMonth;
      return {
        month: i + 1,
        title: `Month ${i + 1} Installment (Base ${curr}${basePerMonth.toLocaleString()} + ${gstPct}% GST)`,
        amount: allocated,
        dueDate: addDaysToIsoDate(startDate, i * 30)
      };
    });
  };

  // Reset form with clean state every time modal opens
  useEffect(() => {
    if (isAdmissionModalOpen) {
      const firstProg = allPrograms[0];
      const firstBase = firstProg?.baseFee || firstProg?.feeStructure?.baseFee || 15000;
      const firstGstPct = firstProg?.gstPercent || firstProg?.feeStructure?.gstPercent || 18;
      const firstGstAmt = firstProg?.gstAmount || Math.round(firstBase * (firstGstPct / 100));
      const firstFull = firstProg?.fullAmount || firstProg?.feeStructure?.fullAmount || (firstBase + firstGstAmt);
      const firstMonths = firstProg?.installmentMonths || firstProg?.feeStructure?.installmentMonths || 3;
      const todayDate = getTodayIsoDate();

      setFormData({
        name: '',
        email: '',
        phone: '',
        address: 'Vilayil Veedu, Ellukala , Puthuppally P.O, Kottayam',
        enrollmentDate: todayDate,
        programId: firstProg?.id || '',
        paymentMode: 'installment',
        initialPaymentMade: false,
        paymentMethod: 'UPI / QR Instant Pay'
      });
      setCustomTotalFee(firstProg ? String(firstFull) : '');
      setFeeDiscount('');
      setDiscountReason('Merit Scholarship');
      setCustomInstallmentMonths(firstMonths);
      setHasCustomInstallments(false);
      setEditableInstallments(
        buildDefaultInstallments(firstMonths, firstFull, firstBase, firstGstPct, todayDate, settings?.currency || '₹')
      );
    }
  }, [isAdmissionModalOpen, allPrograms.length]);

  if (!isAdmissionModalOpen) return null;

  // Empty state guard
  if (allPrograms.length === 0) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fadeIn">
        <div className="glass-card rounded-2xl max-w-md w-full p-6 border shadow-2xl bg-white text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No Programs Available</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            All sample courses and internships have been cleared (clean zero data). Please create a course or internship first from the <strong>Curriculum & Programs</strong> tab or <strong>Admin Panel</strong> before admitting candidates.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              onClick={() => setIsAdmissionModalOpen(false)}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-700 text-white shadow-xs cursor-pointer"
            >
              Understand & Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Selected program details
  const selectedProgram = allPrograms.find((p) => p.id === formData.programId) || allPrograms[0];
  const isCourse = selectedProgram.type === 'course';

  const baseFee = selectedProgram.baseFee || selectedProgram.feeStructure?.baseFee || 15000;
  const gstPercent = selectedProgram.gstPercent || selectedProgram.feeStructure?.gstPercent || 18;
  const gstAmount = selectedProgram.gstAmount || Math.round(baseFee * (gstPercent / 100));
  const fullAmount = selectedProgram.fullAmount || selectedProgram.feeStructure?.fullAmount || (baseFee + gstAmount); // 17,700
  const months = Math.max(1, Number(customInstallmentMonths) || selectedProgram.installmentMonths || selectedProgram.feeStructure?.installmentMonths || 3);

  // Customizable Fees & Concession Calculation
  const currency = settings?.currency || '₹';
  const editablePackageFee = customTotalFee !== '' ? Math.max(0, Number(customTotalFee) || 0) : fullAmount;
  const isCustomFeeModified = customTotalFee !== '' && Number(customTotalFee) !== fullAmount;
  const numDiscount = Math.min(editablePackageFee, Math.max(0, Number(feeDiscount) || 0));
  const computedNetTotal = Math.max(0, editablePackageFee - numDiscount);
  const finalTotalFee = (formData.paymentMode === 'installment' && hasCustomInstallments && editableInstallments.length > 0)
    ? editableInstallments.reduce((acc, item) => acc + (Number(item.amount) || 0), 0)
    : computedNetTotal;
  const finalBaseFee = Math.round(finalTotalFee / (1 + gstPercent / 100));
  const finalGstAmount = finalTotalFee - finalBaseFee;
  const finalMonthlyAmt = Math.round(finalTotalFee / months);

  const installmentsSchedule = (hasCustomInstallments && editableInstallments.length === months)
    ? editableInstallments
    : buildDefaultInstallments(months, computedNetTotal, Math.round(computedNetTotal / (1 + gstPercent / 100)), gstPercent, formData.enrollmentDate, currency);

  const handleProgramChange = (newProgramId) => {
    setFormData((prev) => ({ ...prev, programId: newProgramId }));
    const nextProg = allPrograms.find((p) => p.id === newProgramId);
    if (nextProg) {
      const nextBase = nextProg.baseFee || nextProg.feeStructure?.baseFee || 15000;
      const nextGstPct = nextProg.gstPercent || nextProg.feeStructure?.gstPercent || 18;
      const nextGstAmt = nextProg.gstAmount || Math.round(nextBase * (nextGstPct / 100));
      const nextFull = nextProg.fullAmount || nextProg.feeStructure?.fullAmount || (nextBase + nextGstAmt);
      const nextMonths = nextProg.installmentMonths || nextProg.feeStructure?.installmentMonths || 3;
      setCustomTotalFee(String(nextFull));
      setCustomInstallmentMonths(nextMonths);
      setHasCustomInstallments(false);
      setEditableInstallments(
        buildDefaultInstallments(nextMonths, nextFull, nextBase, nextGstPct, formData.enrollmentDate, currency)
      );
    }
  };

  const handleInstallmentCountChange = (nextCount) => {
    const safeCount = Math.max(1, Math.min(12, Number(nextCount) || 1));
    setCustomInstallmentMonths(safeCount);
    setHasCustomInstallments(false);
    setEditableInstallments(
      buildDefaultInstallments(safeCount, computedNetTotal, Math.round(computedNetTotal / (1 + gstPercent / 100)), gstPercent, formData.enrollmentDate, currency)
    );
  };

  const handleEditInstallmentField = (idx, field, val) => {
    const baseList = hasCustomInstallments && editableInstallments.length === months
      ? editableInstallments
      : installmentsSchedule;
    const nextList = baseList.map((row, i) => {
      if (i !== idx) return row;
      return {
        ...row,
        [field]: field === 'amount' ? Math.max(0, Number(val) || 0) : val
      };
    });
    setHasCustomInstallments(true);
    setEditableInstallments(nextList);
  };

  const handleAutoSplitInstallments = () => {
    setHasCustomInstallments(false);
    setEditableInstallments(
      buildDefaultInstallments(months, computedNetTotal, Math.round(computedNetTotal / (1 + gstPercent / 100)), gstPercent, formData.enrollmentDate, currency)
    );
  };

  const handleSubmit = async (e, openInvoiceAfter = false) => {
    if (e && e.preventDefault) e.preventDefault();

    let installments = [];
    let paidAmount = 0;
    const admissionDate = formData.enrollmentDate || getTodayIsoDate();

    if (formData.paymentMode === 'full') {
      paidAmount = finalTotalFee;
      installments = [
        {
          id: `inst-${Date.now()}-1`,
          month: 1,
          title: `Full Tuition (Base ${currency}${finalBaseFee.toLocaleString()} + ${gstPercent}% GST)`,
          amount: finalTotalFee,
          dueDate: admissionDate,
          status: 'paid',
          paidDate: admissionDate,
          transactionRef: `TXN-${Math.floor(10000 + Math.random() * 90000)}`,
          method: formData.paymentMethod
        }
      ];
    } else {
      const firstAmt = installmentsSchedule[0]?.amount || finalMonthlyAmt;
      if (formData.initialPaymentMade) {
        paidAmount = firstAmt;
      }

      installments = installmentsSchedule.map((sched, idx) => {
        const dueStr = sched.dueDate || addDaysToIsoDate(admissionDate, idx * 30);
        const isFirstPaid = idx === 0 && formData.initialPaymentMade;

        return {
          id: `inst-${Date.now()}-${sched.month}`,
          month: sched.month,
          title: sched.title,
          amount: sched.amount,
          dueDate: dueStr,
          status: isFirstPaid ? 'paid' : 'pending',
          paidDate: isFirstPaid ? admissionDate : null,
          transactionRef: isFirstPaid ? `TXN-${Math.floor(10000 + Math.random() * 90000)}` : null,
          method: isFirstPaid ? formData.paymentMethod : null
        };
      });
    }

    const remainingDue = Math.max(0, finalTotalFee - paidAmount);
    const feeDiffFromStandard = fullAmount - finalTotalFee;

    const adjustmentRecord = feeDiffFromStandard !== 0 ? {
      id: `adj-adm-${Date.now()}`,
      date: admissionDate,
      type: feeDiffFromStandard > 0 ? 'discount' : 'custom_fee',
      amount: Math.abs(feeDiffFromStandard),
      reason: numDiscount > 0
        ? (discountReason || 'Admission Fee Concession')
        : 'Custom Admission Fee Amount',
      previousTotal: fullAmount,
      newTotal: finalTotalFee,
      previousDue: fullAmount,
      newDue: remainingDue,
      adjustedBy: 'Admin'
    } : null;

    const admittedStudent = await addStudent({
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      address: formData.address || 'Vilayil Veedu, Ellukala , Puthuppally P.O, Kottayam',
      enrollmentDate: admissionDate,
      programId: selectedProgram.id,
      programTitle: selectedProgram.title,
      programType: selectedProgram.type,
      paymentMode: formData.paymentMode,
      baseFee: finalBaseFee,
      gstPercent,
      gstAmount: finalGstAmount,
      totalFee: finalTotalFee,
      paidAmount,
      remainingBalance: remainingDue,
      feeAdjustment: adjustmentRecord,
      adjustmentHistory: adjustmentRecord ? [adjustmentRecord] : [],
      installments
    });

    setIsAdmissionModalOpen(false);

    if (openInvoiceAfter && admittedStudent) {
      setTimeout(() => {
        openInvoice(admittedStudent, admittedStudent.programType === 'internship' ? 'retainer' : 'tax');
      }, 150);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="glass-card rounded-2xl max-w-xl w-full p-6 sm:p-7 border shadow-2xl bg-white space-y-4 max-h-[90vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-cyan-600 text-white shadow-xs">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">New Candidate Admission</h2>
              <p className="text-xs text-slate-500">Convosis Technologies Private Limited • Official Enrollment</p>
            </div>
          </div>

          <button
            onClick={() => setIsAdmissionModalOpen(false)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="font-bold text-slate-700 block mb-1">Full Candidate Name *</label>
              <input
                type="text"
                placeholder="e.g. Ramesh Chandra"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg glass-input font-medium"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Email Address *</label>
              <input
                type="email"
                placeholder="ramesh@convosis.com"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg glass-input font-medium"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Contact Phone *</label>
              <input
                type="tel"
                placeholder="+91 98765 43210"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg glass-input font-medium"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Admission Date *</label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-cyan-600 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  required
                  value={formData.enrollmentDate}
                  onChange={(e) => setFormData({ ...formData, enrollmentDate: e.target.value })}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg glass-input font-semibold cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Residential Address (for Retainer Invoice)</label>
              <input
                type="text"
                placeholder="e.g. Vilayil Veedu, Ellukala, Puthuppally P.O, Kottayam"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg glass-input font-medium"
              />
            </div>
          </div>

          {/* Program Select */}
          <div>
            <label className="font-bold text-slate-700 block mb-1">Enrolled Program (Course, Internship, or Dual Track)</label>
            <select
              value={formData.programId || selectedProgram.id}
              onChange={(e) => handleProgramChange(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg glass-input font-bold cursor-pointer"
            >
              {courses.length > 0 && (
                <optgroup label="Academic Courses (₹15,000 + 18% GST)">
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Course: {c.title} (₹{(c.baseFee || 15000).toLocaleString()} + {c.gstPercent || 18}% GST = ₹{(c.fullAmount || 17700).toLocaleString()})
                    </option>
                  ))}
                </optgroup>
              )}
              {internships.length > 0 && (
                <optgroup label="Live Industry Internships (₹15,000 + 18% GST)">
                  {internships.map((i) => (
                    <option key={i.id} value={i.id}>
                      Internship: {i.title} (₹{(i.baseFee || 15000).toLocaleString()} + {i.gstPercent || 18}% GST = ₹{(i.fullAmount || 17700).toLocaleString()})
                    </option>
                  ))}
                </optgroup>
              )}
              {dualPrograms && dualPrograms.length > 0 && (
                <optgroup label="Course + Internship (Dual Track - ₹30,000 + 18% GST)">
                  {dualPrograms.map((d) => (
                    <option key={d.id} value={d.id}>
                      Dual Track: {d.title} (₹{(d.baseFee || 30000).toLocaleString()} + {d.gstPercent || 18}% GST = ₹{(d.fullAmount || 35400).toLocaleString()})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          {/* Fee & GST Breakdown Preview Card with Customizable Fee Amount & Optional Concession */}
          <div className="p-3.5 rounded-xl bg-cyan-50/70 border border-cyan-200 text-xs space-y-2.5">
            <div className="flex justify-between items-center text-slate-600">
              <span>Standard Package Fee (Base + {gstPercent}% GST):</span>
              <span className="font-bold text-slate-800">{currency}{fullAmount.toLocaleString()}</span>
            </div>

            {/* Editable Custom Total Fees Amount */}
            <div className="pt-2 border-t border-cyan-200/80">
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700">
                  Custom Fees Amount (Incl. {gstPercent}% GST) *
                </label>
                {isCustomFeeModified && (
                  <button
                    type="button"
                    onClick={() => setCustomTotalFee(String(fullAmount))}
                    className="text-[10px] font-bold text-cyan-700 hover:text-cyan-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Reset ({currency}{fullAmount.toLocaleString()})</span>
                  </button>
                )}
              </div>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-bold text-slate-600">{currency}</span>
                <input
                  type="number"
                  required
                  min="0"
                  step="100"
                  value={customTotalFee}
                  onChange={(e) => setCustomTotalFee(e.target.value)}
                  placeholder={String(fullAmount)}
                  className="w-full pl-7 pr-3 py-1.5 rounded-lg bg-white border border-cyan-300 font-extrabold text-slate-900 text-xs outline-hidden focus:border-cyan-600"
                />
              </div>
            </div>

            {/* Optional Fee Adjustment / Scholarship Input */}
            <div className="pt-2 border-t border-cyan-200/80">
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700 flex items-center gap-1">
                  <span>Fee Adjustment / Scholarship Concession (Optional)</span>
                </label>
                {numDiscount > 0 && (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded">
                    -{currency}{numDiscount.toLocaleString()} Concession
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-bold text-slate-500">{currency}</span>
                  <input
                    type="number"
                    min="0"
                    max={editablePackageFee}
                    step="500"
                    placeholder="Concession amount (e.g. 5400)"
                    value={feeDiscount}
                    onChange={(e) => setFeeDiscount(e.target.value)}
                    className="w-full pl-6 pr-3 py-1.5 rounded-lg bg-white border border-slate-300 font-bold text-xs outline-hidden"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Reason (e.g. Merit Scholarship)"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs outline-hidden"
                />
              </div>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-cyan-200 font-extrabold text-cyan-900 text-sm">
              <span>Net Admission Fee:</span>
              <span className="text-base text-cyan-900">{currency}{finalTotalFee.toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center text-[10px] text-slate-500">
              <span>Base: {currency}{finalBaseFee.toLocaleString()} + {gstPercent}% GST: {currency}{finalGstAmount.toLocaleString()}</span>
              <span className="font-semibold text-emerald-700">Admission Date: {formData.enrollmentDate}</span>
            </div>
          </div>

          {/* Payment Plan Selection */}
          <div>
            <label className="font-bold text-slate-700 block mb-1.5">Tuition Payment Structure</label>
            <div className="grid grid-cols-2 gap-2.5">
              <div
                onClick={() => setFormData({ ...formData, paymentMode: 'full' })}
                className={`p-3 rounded-xl border transition-all cursor-pointer ${
                  formData.paymentMode === 'full'
                    ? 'border-cyan-600 bg-cyan-50/70 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-xs text-slate-800">Full Payment</div>
                <div className="text-[10px] text-slate-500 mt-0.5">100% upfront settlement</div>
                <div className="text-sm font-extrabold text-cyan-800 mt-1.5">
                  ₹{finalTotalFee.toLocaleString()}
                </div>
              </div>

              <div
                onClick={() => setFormData({ ...formData, paymentMode: 'installment' })}
                className={`p-3 rounded-xl border transition-all cursor-pointer ${
                  formData.paymentMode === 'installment'
                    ? 'border-cyan-600 bg-cyan-50/70 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-xs text-slate-800">{months}-Month Installment</div>
                <div className="text-[10px] text-slate-500 mt-0.5">{months} monthly milestone payments</div>
                <div className="text-sm font-extrabold text-emerald-700 mt-1.5">
                  {months}x ₹{finalMonthlyAmt.toLocaleString()} / mo
                </div>
              </div>
            </div>
          </div>

          {/* Editable Installment Schedule */}
          {formData.paymentMode === 'installment' && (
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[10px] text-slate-600 uppercase tracking-wider">
                  Editable {months}-Installment Breakdown
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[10px] font-semibold text-slate-600 flex items-center gap-1">
                    <span>Count:</span>
                    <select
                      value={months}
                      onChange={(e) => handleInstallmentCountChange(e.target.value)}
                      className="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-[10px] font-bold cursor-pointer"
                    >
                      {[1, 2, 3, 4, 5, 6, 8, 9, 10, 12].map((n) => (
                        <option key={n} value={n}>{n}x</option>
                      ))}
                    </select>
                  </label>
                  {hasCustomInstallments && (
                    <button
                      type="button"
                      onClick={handleAutoSplitInstallments}
                      className="text-[10px] font-bold text-cyan-700 hover:underline cursor-pointer"
                    >
                      Auto-Split
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {installmentsSchedule.map((sched, idx) => (
                  <div
                    key={sched.month}
                    className="p-2 rounded-lg border border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center"
                  >
                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        value={sched.title}
                        onChange={(e) => handleEditInstallmentField(idx, 'title', e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-700 outline-hidden"
                      />
                    </div>
                    <div className="sm:col-span-3 relative">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">{currency}</span>
                      <input
                        type="number"
                        min="0"
                        value={sched.amount}
                        onChange={(e) => handleEditInstallmentField(idx, 'amount', e.target.value)}
                        className="w-full pl-5 pr-1.5 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-900 outline-hidden"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="date"
                        value={sched.dueDate}
                        onChange={(e) => handleEditInstallmentField(idx, 'dueDate', e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[10px] font-medium text-slate-700 outline-hidden"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="m1Paid"
                  checked={formData.initialPaymentMade}
                  onChange={(e) => setFormData({ ...formData, initialPaymentMade: e.target.checked })}
                  className="rounded cursor-pointer text-cyan-600"
                />
                <label htmlFor="m1Paid" className="cursor-pointer font-semibold text-slate-700">
                  Collect Month 1 Installment ({currency}{(installmentsSchedule[0]?.amount ?? finalMonthlyAmt).toLocaleString()}) immediately upon admission
                </label>
              </div>
            </div>
          )}

          {/* Payment Method selector */}
          {(formData.paymentMode === 'full' || formData.initialPaymentMade) && (
            <div>
              <label className="font-bold text-slate-700 block mb-1">Payment Method</label>
              <select
                value={formData.paymentMethod}
                onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg glass-input cursor-pointer"
              >
                <option value="UPI / QR Instant Pay">UPI / QR Instant Pay (UPI(ID:628943139310))</option>
                <option value="Direct Bank Transfer (NEFT/RTGS)">Direct Bank Transfer (NEFT/RTGS)</option>
                <option value="Credit / Debit Card">Credit / Debit Card</option>
                <option value="Cash Counter">Cash Counter</option>
              </select>
            </div>
          )}

          {/* Modal Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAdmissionModalOpen(false)}
              className="w-full sm:w-auto px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer text-xs"
            >
              Cancel
            </button>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={(e) => handleSubmit(e, true)}
                className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg bg-[#0a2f5c] hover:bg-[#072447] text-white font-semibold shadow-xs transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 text-xs"
                title="Admit candidate and immediately view official Convosis Retainer Invoice"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Admit & Open Retainer</span>
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-none px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-semibold shadow-xs transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 text-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Complete Admission</span>
              </button>
            </div>
          </div>

        </form>

      </div>
    </div>
  );
}
