// src/pages/admin/AdminStudentResults.jsx
import { useState, useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  getStudentById,
  getStudentReportCards,
  getStudents,
  publishReportCard,
  saveReportCard,
  unpublishReportCard,
} from '../../lib/api';
import ResultSheet from './components/ResultSheet';

const STUDENTS_PER_PAGE = 20;

function getClassName(student, reportCard) {
  const classes = [
    student?.regular_class,
    student?.class_name,
    student?.className,
    student?.academic_class,
    student?.grade_level,
    student?.gradeLevel,
    student?.current_class,
    student?.class,
    student?.level,
    student?.admission?.regular_class,
    student?.admission?.class_name,
    reportCard?.class_name,
    reportCard?.class,
  ].filter(Boolean);

  return classes[0] || '';
}

function getStudentClasses(student) {
  return [
    student?.regular_class,
    student?.class_name,
    student?.className,
    student?.academic_class,
    student?.grade_level,
    student?.gradeLevel,
    student?.current_class,
    student?.class,
    student?.level,
    student?.admission?.regular_class,
    student?.admission?.class_name,
    ...(Array.isArray(student?.classes)
      ? student.classes.map((item) =>
          typeof item === 'string'
            ? item
            : item.title || item.class_name || item.name || ''
        )
      : []),
  ]
    .filter(Boolean)
    .map((value) =>
      String(value)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
    );
}

async function getClassPupilCount(className) {
  const normalize = (value) =>
    String(value).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const targetClass = normalize(className);
  const firstPage = await getStudents({
    page: 1,
    limit: STUDENTS_PER_PAGE,
  });
  const students = firstPage?.students || [];
  const pagination = firstPage?.pagination || {};
  const total = Number(pagination.total);
  const pageCount = Number(
    pagination.pages ||
      pagination.totalPages ||
      (Number.isFinite(total) ? Math.ceil(total / STUDENTS_PER_PAGE) : 0)
  );

  if (!pageCount && students.length >= STUDENTS_PER_PAGE) {
    throw new Error('Student list pagination details are unavailable.');
  }

  for (let page = 2; page <= pageCount; page += 1) {
    const result = await getStudents({ page, limit: STUDENTS_PER_PAGE });
    students.push(...(result?.students || []));
  }

  return students.filter((pupil) =>
    getStudentClasses(pupil).includes(targetClass)
  ).length;
}

export default function AdminStudentResults() {
  const { studentId: routeStudentId } = useParams();
  const [searchParams] = useSearchParams();
  const studentId = routeStudentId || '';

  const [student, setStudent] = useState(null);
  const [reportCards, setReportCards] = useState([]);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState('report');
  const [editingDetails, setEditingDetails] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [detailsMessage, setDetailsMessage] = useState('');
  const [detailsSaveError, setDetailsSaveError] = useState(false);
  const [details, setDetails] = useState({});
  const [classPupilCount, setClassPupilCount] = useState(null);
  const [classCountError, setClassCountError] = useState('');
  const [loadingClassCount, setLoadingClassCount] = useState(false);

  useEffect(() => {
    if (!studentId) {
      setError('No student selected');
      setLoading(false);
      return;
    }

    let cancelled = false;

    (async () => {
      setLoading(true);
      setError('');
      try {
        const [studentRes, cardsRes] = await Promise.all([
          getStudentById(studentId),
          getStudentReportCards(studentId),
        ]);
        if (cancelled) return;

        setStudent(studentRes?.student || null);
        const list = cardsRes?.reportCards || [];
        setReportCards(list);

        const sessionFromUrl = searchParams.get('session');
        const termFromUrl = searchParams.get('term');
        const match =
          list.find((r) => r.session === sessionFromUrl && r.term === termFromUrl) ||
          list[0];
        setSelectedCardId(match?.id || null);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to load results');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const activeCard = reportCards.find((r) => r.id === selectedCardId) || null;
  const subjects = activeCard?.subjects || [];
  const studentClass = getClassName(student, activeCard);
  const currentClassPupilCount =
    classPupilCount?.className === studentClass ? classPupilCount.count : null;

  useEffect(() => {
    if (!activeCard || !studentClass) {
      setClassPupilCount(null);
      setClassCountError('');
      setLoadingClassCount(false);
      return;
    }

    let cancelled = false;
    setClassCountError('');
    setLoadingClassCount(true);

    getClassPupilCount(studentClass)
      .then((count) => {
        if (!cancelled) setClassPupilCount({ className: studentClass, count });
      })
      .catch((countError) => {
        if (!cancelled) {
          setClassCountError(
            countError.message || 'Could not calculate class pupil count.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingClassCount(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCard, studentClass]);
  const hasScores = subjects.some((subject) =>
    ['total', 'ca1', 'ca2', 'exam'].some(
      (field) => subject[field] != null && subject[field] !== ''
    )
  );
  const calculatedTotal = hasScores
    ? subjects.reduce((total, subject) => {
        const subjectTotal =
          subject.total ??
          Number(subject.ca1 || 0) +
            Number(subject.ca2 || 0) +
            Number(subject.exam || 0);
        return total + Number(subjectTotal || 0);
      }, 0)
    : null;
  const calculatedObtainable = hasScores ? subjects.length * 100 : null;
  const summaryTotal = activeCard?.overall_total ?? calculatedTotal;
  const summaryObtainable =
    activeCard?.total_obtainable ?? calculatedObtainable;
  const calculatedPercentage =
    summaryTotal == null || !summaryObtainable
      ? null
      : Math.round((summaryTotal / summaryObtainable) * 100);
  const overallPercentage =
    activeCard?.overall_percentage ?? calculatedPercentage;
  const overallGrade =
    activeCard?.overall_grade ||
    (overallPercentage == null
      ? null
      : overallPercentage >= 80
      ? 'A'
      : overallPercentage >= 70
      ? 'B1'
      : overallPercentage >= 60
      ? 'B2'
      : overallPercentage >= 50
      ? 'C'
      : overallPercentage >= 40
      ? 'D'
      : 'F');

  useEffect(() => {
    if (!activeCard) return;
    setDetails({
      resumption_date: activeCard.resumption_date || '',
      age: activeCard.age ?? student?.age ?? '',
      total_in_class:
        activeCard.total_in_class ?? '',
      position_in_class: activeCard.position_in_class ?? '',
      overall_total: activeCard.overall_total ?? '',
      total_obtainable: activeCard.total_obtainable ?? '',
      attendance_total: activeCard.attendance_total ?? '',
      attendance_present: activeCard.attendance_present ?? '',
      attendance_absent: activeCard.attendance_absent ?? '',
      teacher_remark: activeCard.teacher_remark || '',
      head_teacher_remark: activeCard.head_teacher_remark || '',
      class_teacher: activeCard.class_teacher || '',
      head_teacher: activeCard.head_teacher || '',
      term_ending: activeCard.term_ending || '',
      psychomotor: activeCard.psychomotor || {},
      submission_date:
        activeCard.submission_date ||
        activeCard.submitted_at ||
        activeCard.date_on_submission ||
        '',
    });
  }, [activeCard, student]);

  useEffect(() => {
    if (currentClassPupilCount == null) return;
    setDetails((current) => ({
      ...current,
      total_in_class: currentClassPupilCount,
    }));
  }, [activeCard, currentClassPupilCount]);

  const sheetData = activeCard
    ? {
        ...activeCard,
        overall_total: activeCard.overall_total ?? calculatedTotal,
        total_obtainable:
          activeCard.total_obtainable ?? calculatedObtainable,
        overall_percentage: overallPercentage,
        overall_grade: overallGrade,
        total_in_class:
          currentClassPupilCount ?? activeCard.total_in_class,
        age: activeCard.age ?? student?.age,
        position_in_class: activeCard.position_in_class ?? activeCard.position,
        student: {
          ...(activeCard.student || {}),
          ...(student || {}),
        },
      }
    : null;

  const updateDetail = (field) => (event) => {
    setDetails((current) => ({ ...current, [field]: event.target.value }));
  };

  const updatePsychomotor = (field, value) => {
    setDetails((current) => ({
      ...current,
      psychomotor: {
        ...(current.psychomotor || {}),
        [field]: Number(value),
      },
    }));
  };

  const buildReportPayload = () => {
    const { student: _ignoredStudent, ...cardFields } = activeCard;
    const savedTotal =
      details.overall_total === '' || details.overall_total == null
        ? activeCard.overall_total ?? calculatedTotal
        : Number(details.overall_total);
    const savedObtainable =
      details.total_obtainable === '' || details.total_obtainable == null
        ? activeCard.total_obtainable ?? calculatedObtainable
        : Number(details.total_obtainable);

    return {
      ...cardFields,
      ...details,
      overall_total: savedTotal,
      total_obtainable: savedObtainable,
      overall_percentage: overallPercentage,
      overall_grade: overallGrade,
      total_in_class:
        currentClassPupilCount ??
        (details.total_in_class === '' || details.total_in_class == null
          ? activeCard.total_in_class
          : Number(details.total_in_class)),
      submitted_at: details.submission_date || activeCard.submitted_at || null,
      date_on_submission: details.submission_date || activeCard.date_on_submission || null,
      age:
        details.age === '' || details.age == null
          ? null
          : Number(details.age),
      position_in_class: details.position_in_class === '' ? null : Number(details.position_in_class),
      attendance_total: details.attendance_total === '' ? null : Number(details.attendance_total),
      attendance_present: details.attendance_present === '' ? null : Number(details.attendance_present),
      attendance_absent: details.attendance_absent === '' ? null : Number(details.attendance_absent),
    };
  };

  const refreshReportCards = async (targetSession, targetTerm) => {
    const cardsRes = await getStudentReportCards(student.id);
    const list = cardsRes?.reportCards || [];
    setReportCards(list);
    setSelectedCardId(
      list.find((r) => r.session === targetSession && r.term === targetTerm)?.id ||
        selectedCardId
    );
  };

  const persistResult = async () => {
    if (!activeCard || !student) return;

    setSavingDetails(true);
    setDetailsMessage('');
    setDetailsSaveError(false);
    try {
      await saveReportCard(student.id, buildReportPayload());
      setDetailsMessage('Result details saved successfully.');
      setDetailsSaveError(false);
      setEditingDetails(false);
      await refreshReportCards(activeCard.session, activeCard.term);
    } catch (saveError) {
      setDetailsMessage(saveError.message || 'Could not save result details.');
      setDetailsSaveError(true);
    } finally {
      setSavingDetails(false);
    }
  };

  const handleSendToStudent = async () => {
    if (!activeCard || !student) return;
    const isAlreadySent = activeCard.status === 'published';
    const promptText = isAlreadySent
      ? `Update and resend ${activeCard.session} · ${activeCard.term} result to ${student.full_name}'s dashboard?`
      : `Send ${activeCard.session} · ${activeCard.term} result to ${student.full_name}'s dashboard? The student will be notified and can view it immediately.`;
    if (!window.confirm(promptText)) return;

    setPublishing(true);
    setDetailsMessage('');
    setDetailsSaveError(false);
    try {
      await publishReportCard(student.id, buildReportPayload());
      setDetailsMessage(
        `${activeCard.term} (${activeCard.session}) result sent to ${student.full_name}'s dashboard.`
      );
      setDetailsSaveError(false);
      setEditingDetails(false);
      await refreshReportCards(activeCard.session, activeCard.term);
    } catch (publishError) {
      setDetailsMessage(
        publishError.message || 'Could not send result to student dashboard.'
      );
      setDetailsSaveError(true);
    } finally {
      setPublishing(false);
    }
  };

  const handleRecallFromStudent = async () => {
    if (!activeCard || !student) return;
    if (
      !window.confirm(
        `Recall ${activeCard.session} · ${activeCard.term} result from ${student.full_name}'s dashboard? It will be hidden from the student until sent again.`
      )
    ) {
      return;
    }

    setPublishing(true);
    setDetailsMessage('');
    setDetailsSaveError(false);
    try {
      await unpublishReportCard(student.id, {
        session: activeCard.session,
        term: activeCard.term,
      });
      setDetailsMessage(
        `${activeCard.term} (${activeCard.session}) result recalled from student dashboard.`
      );
      setDetailsSaveError(false);
      await refreshReportCards(activeCard.session, activeCard.term);
    } catch (recallError) {
      setDetailsMessage(recallError.message || 'Could not recall result.');
      setDetailsSaveError(true);
    } finally {
      setPublishing(false);
    }
  };

  const saveDetails = async (event) => {
    event.preventDefault();
    await persistResult();
  };

  return (
    <div className="max-w-[1140px] mx-auto">
      <Link
        to="/admin/students"
        className="inline-flex items-center gap-2 text-[#1A73E8] font-bold mb-6 text-sm print:hidden"
      >
        ← Back to Students
      </Link>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm print:hidden">
          {error}
        </div>
      )}

      {loading && (
        <div className="bg-white rounded-2xl border border-black/10 p-12 text-center text-black/50">
          Loading results…
        </div>
      )}

      {!loading && student && (
        <>
          {/* Header */}
          <div className="bg-white rounded-2xl border border-black/10 p-6 flex items-center gap-6 mb-6 print:hidden">
            <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center text-2xl font-bold text-[#1A73E8]">
              {(student.full_name || '?').charAt(0).toUpperCase()}
            </div>
            <div className="flex-1">
              <h1 className="text-xl font-bold text-black font-ebrima">
                {student.full_name}
              </h1>
              <div className="flex items-center gap-3 mt-1 text-sm">
                <span className="text-[#1A73E8] font-bold font-mono">
                  {student.student_id}
                </span>
                <span className="text-black/40">•</span>
                <span className="text-black/60">{student.user?.email}</span>
              </div>
            </div>
          </div>

          {reportCards.length === 0 && (
            <div className="bg-white rounded-2xl border border-black/10 p-12 text-center">
              <p className="text-lg font-bold text-black/70 mb-1">
                No report cards yet
              </p>
              <p className="text-sm text-black/50">
                Once a report card is uploaded for this student, it will appear here.
              </p>
            </div>
          )}

          {reportCards.length > 0 && (
            <>
              <div className="bg-white rounded-2xl border border-black/10 p-4 mb-6 flex flex-wrap items-center gap-3 print:hidden">
                <label className="text-sm font-bold text-black/60">Term:</label>
                <select
                  value={selectedCardId || ''}
                  onChange={(e) => setSelectedCardId(e.target.value)}
                  className="px-4 py-2.5 bg-white border border-black/15 rounded-xl text-sm font-bold text-black focus:outline-none focus:border-[#1A73E8]"
                >
                  {reportCards.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.session} · {r.term} (
                      {r.status === 'published'
                        ? 'Sent'
                        : r.status === 'submitted'
                        ? 'Submitted'
                        : 'Draft'}
                      )
                    </option>
                  ))}
                </select>

                {activeCard && (
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      activeCard.status === 'published'
                        ? 'bg-green-100 text-green-700'
                        : activeCard.status === 'submitted'
                        ? 'bg-blue-100 text-[#1A73E8]'
                        : 'bg-yellow-100 text-yellow-700'
                    }`}
                  >
                    {activeCard.status === 'published'
                      ? '✓ Sent to Student'
                      : activeCard.status === 'submitted'
                      ? 'Submitted by Staff'
                      : 'Draft'}
                  </span>
                )}

                {activeCard && (
                  <div className="flex items-center gap-4 ml-auto text-right">
                    <div>
                      <p className="text-xs text-black/50">Overall %</p>
                      <p className="text-lg font-bold text-[#1A73E8]">
                        {overallPercentage != null
                          ? `${overallPercentage}%`
                          : '—'}
                      </p>
                    </div>
                    <div className="w-px h-8 bg-black/10" />
                    <div>
                      <p className="text-xs text-black/50">Grade</p>
                      <p className="text-lg font-bold text-black">
                        {overallGrade || '—'}
                      </p>
                    </div>
                    <div className="w-px h-8 bg-black/10" />
                    <div>
                      <p className="text-xs text-black/50">Subjects</p>
                      <p className="text-lg font-bold text-black">
                        {subjects.length}
                      </p>
                    </div>
                    <div className="w-px h-8 bg-black/10" />
                    <div>
                      <p className="text-xs text-black/50">Pupils in Class</p>
                      <p className="text-lg font-bold text-black">
                        {loadingClassCount
                          ? '…'
                          : currentClassPupilCount ??
                            activeCard.total_in_class ??
                            '—'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center bg-[#F3F4F6] rounded-xl p-1">
                  <button
                    onClick={() => setView('report')}
                    className={`px-4 py-2 text-xs font-bold rounded-lg transition ${
                      view === 'report'
                        ? 'bg-white text-[#1A73E8] shadow-sm'
                        : 'text-black/50'
                    }`}
                  >
                    Report Card
                  </button>
                  <button
                    onClick={() => setView('table')}
                    className={`px-4 py-2 text-xs font-bold rounded-lg transition ${
                      view === 'table'
                        ? 'bg-white text-[#1A73E8] shadow-sm'
                        : 'text-black/50'
                    }`}
                  >
                    Table
                  </button>
                </div>

                <button
                  onClick={() => window.print()}
                  className="px-5 py-2.5 bg-[#1A73E8] text-white text-sm font-bold rounded-xl hover:bg-blue-700"
                >
                  Download / Print PDF
                </button>
                <button
                  type="button"
                  onClick={persistResult}
                  disabled={savingDetails || publishing || loadingClassCount}
                  className="px-5 py-2.5 bg-green-600 text-white text-sm font-bold rounded-xl hover:bg-green-700 disabled:opacity-50"
                >
                  {savingDetails
                    ? 'Saving…'
                    : loadingClassCount
                    ? 'Counting Pupils…'
                    : 'Save Result'}
                </button>
                <button
                  type="button"
                  onClick={handleSendToStudent}
                  disabled={publishing || savingDetails || loadingClassCount || !subjects.length}
                  className="px-5 py-2.5 bg-indigo-600 text-white text-sm font-bold rounded-xl hover:bg-indigo-700 disabled:opacity-50"
                >
                  {publishing
                    ? 'Sending…'
                    : activeCard?.status === 'published'
                    ? 'Resend to Student'
                    : 'Send to Student'}
                </button>
                {activeCard?.status === 'published' && (
                  <button
                    type="button"
                    onClick={handleRecallFromStudent}
                    disabled={publishing || savingDetails}
                    className="px-4 py-2.5 border border-amber-500 text-amber-700 text-sm font-bold rounded-xl hover:bg-amber-50 disabled:opacity-50"
                  >
                    Recall
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingDetails((open) => !open)}
                  className="px-5 py-2.5 border border-[#1A73E8] text-[#1A73E8] text-sm font-bold rounded-xl hover:bg-blue-50"
                >
                  {editingDetails ? 'Close Details' : 'Edit Result Details'}
                </button>
                {detailsMessage && (
                  <p
                    className={`w-full text-sm ${
                      detailsSaveError ? 'text-red-600' : 'text-green-700'
                    }`}
                    role={detailsSaveError ? 'alert' : 'status'}
                  >
                    {detailsMessage}
                  </p>
                )}
                {classCountError && (
                  <p className="w-full text-sm text-red-600" role="alert">
                    {classCountError}
                  </p>
                )}
              </div>

              {editingDetails && (
                <form
                  onSubmit={saveDetails}
                  className="bg-white rounded-2xl border border-black/10 p-5 mb-6 print:hidden"
                >
                  <h2 className="text-base font-bold text-black mb-4">Student and Report Details</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      ['Age', 'age', 'number'],
                      ['Resumption Date', 'resumption_date', 'date'],
                      ['Position in Class', 'position_in_class', 'number'],
                      ['Total in Class', 'total_in_class', 'number'],
                      ['Expected/Obtained Total', 'overall_total', 'number'],
                      ['Total Obtainable', 'total_obtainable', 'number'],
                      ['Days School Opened', 'attendance_total', 'number'],
                      ['Times Present', 'attendance_present', 'number'],
                      ['Times Absent', 'attendance_absent', 'number'],
                      ['Class Teacher', 'class_teacher', 'text'],
                      ['Head Teacher', 'head_teacher', 'text'],
                      ['Submission Date', 'submission_date', 'date'],
                      ['Term Ending Date', 'term_ending', 'date'],
                    ].map(([label, field, type]) => (
                      <label key={field} className="text-xs font-bold text-black/60">
                        {label}
                        <input
                          type={type}
                          value={details[field] || ''}
                          readOnly={field === 'total_in_class'}
                          onChange={updateDetail(field)}
                          className={`mt-1.5 w-full h-10 px-3 border border-black/15 rounded-xl text-sm font-normal text-black ${
                            field === 'total_in_class' ? 'bg-gray-50' : ''
                          }`}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                    <label className="text-xs font-bold text-black/60">
                      Teacher's Remark
                      <textarea
                        value={details.teacher_remark || ''}
                        onChange={updateDetail('teacher_remark')}
                        rows={3}
                        className="mt-1.5 w-full px-3 py-2 border border-black/15 rounded-xl text-sm font-normal text-black"
                      />
                    </label>
                    <label className="text-xs font-bold text-black/60">
                      Head Teacher's Remark
                      <textarea
                        value={details.head_teacher_remark || ''}
                        onChange={updateDetail('head_teacher_remark')}
                        rows={3}
                        className="mt-1.5 w-full px-3 py-2 border border-black/15 rounded-xl text-sm font-normal text-black"
                      />
                    </label>
                  </div>
                  <div className="mt-4">
                    <h3 className="text-xs font-bold text-black/60 uppercase mb-2">
                      Assessment Rubric (1–5)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {[
                        ['attendance', 'Attendance'],
                        ['handwriting', 'Handwriting'],
                        ['appearance', 'Appearance'],
                        ['sport', 'Sport'],
                        ['drawing', 'Drawing'],
                        ['music_art', 'Music and Art'],
                        ['punctuality', 'Punctuality'],
                        ['neatness', 'Neatness'],
                        ['politeness', 'Politeness'],
                        ['sociability', 'Sociability'],
                        ['health_habit', 'Health Habit'],
                        ['emotional', 'Emotional Stability'],
                        ['attentiveness', 'Attentiveness'],
                        ['group_work', 'Group Work'],
                      ].map(([field, label]) => (
                        <label key={field} className="flex items-center justify-between gap-3 px-3 py-2 border border-black/10 rounded-xl text-xs font-bold text-black/60">
                          <span>{label}</span>
                          <select
                            value={details.psychomotor?.[field] || ''}
                            onChange={(event) => updatePsychomotor(field, event.target.value)}
                            className="w-16 h-8 border border-black/15 rounded-lg text-center text-black"
                          >
                            <option value="">—</option>
                            {[1, 2, 3, 4, 5].map((value) => (
                              <option key={value} value={value}>{value}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  </div>
                  {detailsMessage && (
                    <p
                      className={`mt-3 text-sm ${
                        detailsSaveError ? 'text-red-600' : 'text-green-700'
                      }`}
                      role={detailsSaveError ? 'alert' : 'status'}
                    >
                      {detailsMessage}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={savingDetails}
                    className="mt-4 px-5 py-2.5 bg-green-600 text-white text-sm font-bold rounded-xl disabled:opacity-50"
                  >
                    {savingDetails ? 'Saving…' : 'Save Result Details'}
                  </button>
                </form>
              )}

              {view === 'report' && activeCard && (
                <div className="bg-white rounded-2xl border border-black/10 p-6 print:border-0 print:p-0">
                  <ResultSheet data={sheetData} />
                </div>
              )}

              {view === 'table' && activeCard && (
                <div className="bg-white rounded-2xl border border-black/10 overflow-hidden print:hidden">
                  <table className="w-full">
                    <thead className="bg-[#F8F9FA] border-b border-black/10">
                      <tr>
                        <th className="text-left py-3 px-5 text-xs font-bold text-black/55 uppercase">Subject</th>
                        <th className="text-center py-3 px-3 text-xs font-bold text-black/55 uppercase">1st CA</th>
                        <th className="text-center py-3 px-3 text-xs font-bold text-black/55 uppercase">2nd CA</th>
                        <th className="text-center py-3 px-3 text-xs font-bold text-black/55 uppercase">Exam</th>
                        <th className="text-center py-3 px-3 text-xs font-bold text-black/55 uppercase">Total</th>
                        <th className="text-center py-3 px-3 text-xs font-bold text-black/55 uppercase">Position</th>
                        <th className="text-center py-3 px-3 text-xs font-bold text-black/55 uppercase">In Class</th>
                        <th className="text-center py-3 px-3 text-xs font-bold text-black/55 uppercase">Grade</th>
                        <th className="text-left py-3 px-5 text-xs font-bold text-black/55 uppercase">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subjects.map((s, i) => (
                        <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-[#FAFAFA]'}>
                          <td className="py-3 px-5 font-bold text-black text-sm">{s.subject}</td>
                          <td className="py-3 px-3 text-center text-black/70 text-sm">{s.ca1 ?? '—'}</td>
                          <td className="py-3 px-3 text-center text-black/70 text-sm">{s.ca2 ?? '—'}</td>
                          <td className="py-3 px-3 text-center text-black/70 text-sm">{s.exam ?? '—'}</td>
                          <td className="py-3 px-3 text-center font-bold text-black text-sm">{s.total ?? '—'}</td>
                          <td className="py-3 px-3 text-center text-black/70 text-sm">{s.position ?? '—'}</td>
                          <td className="py-3 px-3 text-center text-black/70 text-sm">{s.in_class ?? '—'}</td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                s.grade === 'A'
                                  ? 'bg-green-100 text-green-600'
                                  : s.grade?.startsWith('B')
                                  ? 'bg-blue-100 text-[#1A73E8]'
                                  : 'bg-yellow-100 text-yellow-700'
                              }`}
                            >
                              {s.grade || '—'}
                            </span>
                          </td>
                          <td className="py-3 px-5 text-black/60 italic text-sm">{s.remark || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}

      <style>{`
        @media print {
          body * { visibility: hidden; }
          .print\\:hidden { display: none !important; }
          main, main * { visibility: visible; }
          main {
            position: absolute !important;
            left: 0; top: 0;
            width: 100%;
            padding: 0 !important;
          }
        }
      `}</style>
    </div>
  );
}