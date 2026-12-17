// src/pages/student/StudentResults.jsx
import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getResults, getStudentProfile, getSession, isLoggedIn } from '../../lib/api';
import { academy_SESSION } from '../../lib/config';
import ResultSheet from '../admin/components/ResultSheet';

const TERMS = ['First Term', 'Second Term', 'Third Term'];

function normalizeTerm(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (raw.includes('first') || raw === '1' || raw === 'term 1' || raw === '1st term') {
    return 'First Term';
  }
  if (raw.includes('second') || raw === '2' || raw === 'term 2' || raw === '2nd term') {
    return 'Second Term';
  }
  if (raw.includes('third') || raw === '3' || raw === 'term 3' || raw === '3rd term') {
    return 'Third Term';
  }
  return value || 'First Term';
}

function getScoreColor(score) {
  if (score >= 80) return '#1A73E8';
  if (score >= 60) return '#34A853';
  if (score >= 50) return '#FBBC05';
  return '#EA4335';
}

function computeGradeFromPct(pct) {
  if (pct == null) return '—';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B1';
  if (pct >= 60) return 'B2';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
}

function getPerformanceLabel(pct) {
  if (pct == null) return '—';
  if (pct >= 80) return 'Distinction';
  if (pct >= 70) return 'Excellent';
  if (pct >= 60) return 'Very Good';
  if (pct >= 50) return 'Good';
  if (pct >= 40) return 'Fair';
  return 'Needs Improvement';
}

export default function StudentResults() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [reportCards, setReportCards] = useState([]);
  const [studentProfile, setStudentProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeSession, setActiveSession] = useState('');
  const [activeTerm, setActiveTerm] = useState('First Term');
  const [view, setView] = useState('breakdown'); // breakdown | report
  const [expandedSubjects, setExpandedSubjects] = useState({});

  useEffect(() => {
    if (!isLoggedIn('student')) {
      navigate('/login');
      return;
    }

    const sessionUser = getSession('student');
    if (sessionUser) {
      setStudentProfile(sessionUser);
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const [resultsRes, profileRes] = await Promise.allSettled([
          getResults(),
          getStudentProfile(),
        ]);
        if (cancelled) return;

        if (profileRes.status === 'fulfilled' && profileRes.value) {
          const p = profileRes.value.student || profileRes.value.profile || profileRes.value;
          setStudentProfile((prev) => ({ ...(prev || {}), ...p }));
        }

        if (resultsRes.status === 'rejected') {
          throw resultsRes.reason;
        }

        const rawList = Array.isArray(resultsRes.value?.results)
          ? resultsRes.value.results
          : [];

        // Support both report_cards rows and legacy flat subject rows
        const cards = rawList.length > 0 && !Array.isArray(rawList[0]?.subjects)
          ? [
              {
                id: 'legacy-term-1',
                session: academy_SESSION,
                term: 'First Term',
                subjects: rawList.map((r) => ({
                  subject: r.subject || r.name || 'Subject',
                  code: r.code || '',
                  ca1: r.ca1 ?? 0,
                  ca2: r.ca2 ?? 0,
                  exam: r.exam ?? 0,
                  total: r.score ?? r.total ?? 0,
                  grade: r.grade || '',
                  remark: r.remark || '',
                })),
              },
            ]
          : rawList;

        setReportCards(cards);

        const requestedSession = searchParams.get('session');
        const requestedTerm = searchParams.get('term');

        const availableSessions = [...new Set(cards.map((c) => c.session).filter(Boolean))];
        const initialSession =
          requestedSession && availableSessions.includes(requestedSession)
            ? requestedSession
            : availableSessions[0] || academy_SESSION;
        setActiveSession(initialSession);

        if (requestedTerm) {
          setActiveTerm(normalizeTerm(requestedTerm));
        } else {
          const sessionCards = cards.filter((c) => c.session === initialSession);
          const preferredTerm =
            [...TERMS].reverse().find((t) =>
              sessionCards.some((c) => normalizeTerm(c.term) === t)
            ) || 'First Term';
          setActiveTerm(preferredTerm);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Failed to load results');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  const sessions = useMemo(() => {
    const list = [...new Set(reportCards.map((c) => c.session).filter(Boolean))];
    return list.length > 0 ? list : [academy_SESSION];
  }, [reportCards]);

  const activeCard = useMemo(
    () =>
      reportCards.find(
        (c) => c.session === activeSession && normalizeTerm(c.term) === activeTerm
      ) || null,
    [reportCards, activeSession, activeTerm]
  );

  const subjects = activeCard?.subjects || [];

  const hasScores = subjects.some((subject) =>
    ['total', 'ca1', 'ca2', 'exam'].some(
      (field) => subject[field] != null && subject[field] !== ''
    )
  );

  const calculatedTotal = hasScores
    ? subjects.reduce((sum, subject) => {
        const subjectTotal =
          subject.total ??
          Number(subject.ca1 || 0) +
            Number(subject.ca2 || 0) +
            Number(subject.exam || 0);
        return sum + Number(subjectTotal || 0);
      }, 0)
    : null;

  const calculatedObtainable = hasScores ? subjects.length * 100 : null;
  const summaryTotal = activeCard?.overall_total ?? calculatedTotal;
  const summaryObtainable = activeCard?.total_obtainable ?? calculatedObtainable;
  const calculatedPercentage =
    summaryTotal == null || !summaryObtainable
      ? null
      : Math.round((summaryTotal / summaryObtainable) * 100);
  const overallPercentage = activeCard?.overall_percentage ?? calculatedPercentage;
  const overallGrade =
    activeCard?.overall_grade || computeGradeFromPct(overallPercentage);
  const performanceLabel = getPerformanceLabel(overallPercentage);

  const gradeDistribution = useMemo(() => {
    const buckets = { A: 0, B: 0, C: 0, DF: 0 };
    subjects.forEach((s) => {
      const g = String(s.grade || '').toUpperCase();
      if (g.startsWith('A')) buckets.A += 1;
      else if (g.startsWith('B')) buckets.B += 1;
      else if (g.startsWith('C')) buckets.C += 1;
      else if (g) buckets.DF += 1;
    });
    return buckets;
  }, [subjects]);

  const bestSubject = useMemo(() => {
    if (!subjects.length) return null;
    return subjects.reduce((best, item) =>
      Number(item.total ?? item.score ?? 0) > Number(best.total ?? best.score ?? 0)
        ? item
        : best
    );
  }, [subjects]);

  const lowestSubject = useMemo(() => {
    if (!subjects.length) return null;
    return subjects.reduce((low, item) =>
      Number(item.total ?? item.score ?? 0) < Number(low.total ?? low.score ?? 0)
        ? item
        : low
    );
  }, [subjects]);

  const sheetData = activeCard
    ? {
        ...activeCard,
        overall_total: summaryTotal,
        total_obtainable: summaryObtainable,
        overall_percentage: overallPercentage,
        overall_grade: overallGrade,
        student: {
          ...(studentProfile || {}),
          ...(activeCard.student || {}),
        },
      }
    : null;

  const studentName =
    activeCard?.student?.full_name ||
    studentProfile?.full_name ||
    studentProfile?.fullName ||
    'Student';
  const studentClass =
    activeCard?.student?.regular_class ||
    activeCard?.student?.academic_year ||
    activeCard?.class_name ||
    studentProfile?.regular_class ||
    studentProfile?.class ||
    'Student';

  const selectTerm = (term) => {
    setActiveTerm(term);
    setExpandedSubjects({});
    setSearchParams({ session: activeSession, term });
  };

  const selectSession = (nextSession) => {
    setActiveSession(nextSession);
    setExpandedSubjects({});
    const sessionCards = reportCards.filter((c) => c.session === nextSession);
    const hasCurrentTerm = sessionCards.some(
      (c) => normalizeTerm(c.term) === activeTerm
    );
    const nextTerm = hasCurrentTerm
      ? activeTerm
      : [...TERMS].reverse().find((t) =>
          sessionCards.some((c) => normalizeTerm(c.term) === t)
        ) || activeTerm;
    setActiveTerm(nextTerm);
    setSearchParams({ session: nextSession, term: nextTerm });
  };

  const toggleExpand = (key) => {
    setExpandedSubjects((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1A73E8] mx-auto" />
          <p className="mt-4 text-black/50 font-ebrima">Loading results…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-black/10 print:hidden">
        {/* Header */}
        <div className="flex justify-between items-start flex-wrap gap-4">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-black font-ebrima leading-tight">
              Academic Results
            </h1>
            <p className="text-sm text-black/55 font-ebrima pt-1">
              {studentName} • {studentClass} • Session {activeSession}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {activeCard && (
              <div className="flex items-center bg-[#F3F4F6] rounded-full p-1">
                <button
                  type="button"
                  onClick={() => setView('breakdown')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-full transition ${
                    view === 'breakdown'
                      ? 'bg-white text-[#1A73E8] shadow-sm'
                      : 'text-black/55'
                  }`}
                >
                  Summary
                </button>
                <button
                  type="button"
                  onClick={() => setView('report')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-full transition ${
                    view === 'report'
                      ? 'bg-white text-[#1A73E8] shadow-sm'
                      : 'text-black/55'
                  }`}
                >
                  Report Card
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handlePrint}
              disabled={!activeCard}
              className="px-4 py-2 bg-[#1A73E8] text-white rounded-full text-sm font-bold flex items-center gap-2 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download / Print Report
            </button>
          </div>
        </div>

        {/* Session + Term Tabs */}
        <div className="flex items-center justify-between gap-3 pt-5 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {TERMS.map((term) => {
              const hasResult = reportCards.some(
                (c) => c.session === activeSession && normalizeTerm(c.term) === term
              );
              const isSelected = activeTerm === term;
              return (
                <button
                  key={term}
                  type="button"
                  onClick={() => selectTerm(term)}
                  className={`px-4 py-2 rounded-full text-sm font-bold transition flex items-center gap-2 ${
                    isSelected
                      ? 'bg-[#1A73E8] text-white'
                      : 'bg-white text-black/65 border border-black/15 hover:bg-gray-50'
                  }`}
                >
                  <span>{term}</span>
                  {hasResult && (
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isSelected ? 'bg-white' : 'bg-green-500'
                      }`}
                      title="Result published"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="student-result-session" className="text-xs font-bold text-black/50">
              Session:
            </label>
            <select
              id="student-result-session"
              value={activeSession}
              onChange={(e) => selectSession(e.target.value)}
              className="px-3 py-2 bg-white border border-black/15 rounded-xl text-sm font-bold text-black focus:outline-none focus:border-[#1A73E8]"
            >
              {sessions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm">
            {error}
          </div>
        )}

        {!activeCard ? (
          <div className="mt-6 rounded-2xl border border-dashed border-black/15 bg-[#FAFAFA] px-6 py-14 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-[#1A73E8]">
              <i className="bx bx-file text-2xl" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-black/80 font-ebrima">
              No result available for {activeTerm} ({activeSession})
            </h2>
            <p className="mt-1 text-sm text-black/50 max-w-md mx-auto">
              Results appear here once the school administration reviews and sends your term report card to your dashboard.
            </p>
          </div>
        ) : view === 'report' ? (
          <div className="mt-6 overflow-x-auto">
            <ResultSheet data={sheetData} />
          </div>
        ) : (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-5">
              <div className="bg-gradient-to-br from-[#1A73E8] to-[#0F4082] rounded-2xl p-5 sm:p-6">
                <p className="text-3xl sm:text-4xl font-bold text-white font-ebrima">
                  {overallPercentage != null ? `${overallPercentage}%` : '—'}
                </p>
                <p className="text-white/80 text-sm font-ebrima pt-1">Term Average</p>
              </div>
              <div className="bg-white border border-black/10 rounded-2xl p-5 sm:p-6">
                <p className="text-3xl sm:text-4xl font-bold text-black font-ebrima">
                  {overallGrade}
                </p>
                <p className="text-black/55 text-sm font-ebrima pt-1">Overall Grade</p>
              </div>
              <div className="bg-white border border-black/10 rounded-2xl p-5 sm:p-6">
                <p className="text-3xl sm:text-4xl font-bold text-black font-ebrima">
                  {subjects.length}
                </p>
                <p className="text-black/55 text-sm font-ebrima pt-1">Subjects Offered</p>
              </div>
              <div className="bg-white border border-black/10 rounded-2xl p-5 sm:p-6">
                <p className="text-2xl sm:text-3xl font-bold text-black font-ebrima">
                  {activeCard.position_in_class != null
                    ? `${activeCard.position_in_class}${
                        activeCard.total_in_class ? ` / ${activeCard.total_in_class}` : ''
                      }`
                    : performanceLabel}
                </p>
                <p className="text-black/55 text-sm font-ebrima pt-1">
                  {activeCard.position_in_class != null ? 'Class Position' : 'Performance'}
                </p>
              </div>
            </div>

            {/* Subject Results + Sidebar */}
            <div className="flex flex-col lg:flex-row gap-5 pt-6">
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-bold text-black font-ebrima">
                    Subject Results — {activeTerm}
                  </h2>
                  <p className="text-xs text-black/40 font-ebrima">
                    Click to expand score breakdown
                  </p>
                </div>

                {subjects.length === 0 ? (
                  <div className="text-center py-8 text-gray-500 border border-black/10 rounded-2xl">
                    No subject scores recorded on this report card yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {subjects.map((subject, idx) => {
                      const key = `${subject.subject || subject.name || idx}-${idx}`;
                      const score = Number(
                        subject.total ??
                          subject.score ??
                          Number(subject.ca1 || 0) +
                            Number(subject.ca2 || 0) +
                            Number(subject.exam || 0)
                      );
                      const color = getScoreColor(score);
                      const isExpanded = !!expandedSubjects[key];

                      return (
                        <div
                          key={key}
                          className="bg-white border border-black/10 rounded-2xl overflow-hidden"
                        >
                          <div
                            className="p-4 flex items-center gap-4 cursor-pointer hover:bg-gray-50 transition"
                            onClick={() => toggleExpand(key)}
                          >
                            <div
                              className="w-11 h-11 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
                              style={{ backgroundColor: color }}
                            >
                              {subject.grade || computeGradeFromPct(score)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-center flex-wrap gap-2">
                                <span className="font-bold text-black font-ebrima">
                                  {subject.subject || subject.name}
                                </span>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-lg font-bold text-black font-ebrima">
                                    {score}/100
                                  </span>
                                  {subject.remark && (
                                    <span className="px-2.5 py-0.5 bg-blue-50 text-[#1A73E8] rounded-full text-xs font-bold border border-blue-200">
                                      {subject.remark}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 pt-1.5">
                                {subject.position != null && (
                                  <>
                                    <span className="text-xs text-black/50 font-ebrima">
                                      Pos: {subject.position}
                                      {subject.in_class ? `/${subject.in_class}` : ''}
                                    </span>
                                    <span className="text-xs text-black/20">•</span>
                                  </>
                                )}
                                <div className="flex-1 h-2 bg-black/10 rounded-full overflow-hidden">
                                  <div
                                    className="h-2 rounded-full transition-all duration-500"
                                    style={{
                                      width: `${Math.min(100, Math.max(0, score))}%`,
                                      backgroundColor: color,
                                    }}
                                  />
                                </div>
                                <span className="text-xs text-black/50 font-ebrima min-w-[34px] text-right">
                                  {score}%
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className={`px-3 py-1.5 border border-blue-300 rounded-full text-xs font-bold text-[#1A73E8] flex items-center gap-1 hover:bg-blue-50 transition shrink-0 ${
                                isExpanded ? 'bg-blue-50' : ''
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(key);
                              }}
                            >
                              {isExpanded ? 'Hide' : 'Details'}
                              <svg
                                className={`w-3 h-3 transition-transform duration-300 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                              >
                                <polyline points="6 9 12 15 18 9" />
                              </svg>
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="p-4 bg-gray-50 border-t border-black/10">
                              <p className="text-xs font-bold text-black/50 font-ebrima uppercase tracking-wider mb-3">
                                Score Breakdown
                              </p>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                <div className="bg-white p-3 rounded-xl border border-black/10">
                                  <p className="text-xs text-black/50 font-ebrima">1st C.A.</p>
                                  <p className="text-2xl font-bold text-black font-ebrima mt-1">
                                    {subject.ca1 ?? 0}
                                    <span className="text-sm text-black/35 font-normal">/20</span>
                                  </p>
                                </div>
                                <div className="bg-white p-3 rounded-xl border border-black/10">
                                  <p className="text-xs text-black/50 font-ebrima">2nd C.A.</p>
                                  <p className="text-2xl font-bold text-black font-ebrima mt-1">
                                    {subject.ca2 ?? 0}
                                    <span className="text-sm text-black/35 font-normal">/20</span>
                                  </p>
                                </div>
                                <div className="bg-white p-3 rounded-xl border border-black/10">
                                  <p className="text-xs text-black/50 font-ebrima">Examination</p>
                                  <p className="text-2xl font-bold text-black font-ebrima mt-1">
                                    {subject.exam ?? 0}
                                    <span className="text-sm text-black/35 font-normal">/60</span>
                                  </p>
                                </div>
                                <div
                                  className="p-3 rounded-xl border"
                                  style={{
                                    backgroundColor: `${color}15`,
                                    borderColor: `${color}30`,
                                  }}
                                >
                                  <p className="text-xs text-black/50 font-ebrima">Total Score</p>
                                  <p
                                    className="text-2xl font-bold font-ebrima mt-1"
                                    style={{ color }}
                                  >
                                    {score}
                                    <span className="text-sm text-black/35 font-normal">/100</span>
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Sidebar */}
              <div className="w-full lg:w-[300px] lg:min-w-[300px] space-y-3">
                <div className="bg-white border border-black/10 rounded-2xl p-5">
                  <h3 className="font-bold text-black font-ebrima">Term Performance</h3>
                  <div className="flex items-end gap-2 pt-3">
                    <span className="text-4xl font-bold text-[#1A73E8] font-ebrima">
                      {overallPercentage != null ? `${overallPercentage}%` : '—'}
                    </span>
                    <span className="text-sm text-black/50 font-ebrima pb-1">
                      {summaryTotal != null && summaryObtainable
                        ? `${summaryTotal}/${summaryObtainable}`
                        : 'Term Average'}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-black/10 rounded-full mt-3 overflow-hidden">
                    <div
                      className="h-2 bg-[#1A73E8] rounded-full"
                      style={{ width: `${overallPercentage ?? 0}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs pt-2">
                    <span className="text-[#1A73E8] font-ebrima font-bold">
                      {overallGrade} — {performanceLabel}
                    </span>
                    <span className="text-black/40 font-ebrima">
                      {subjects.length} subjects
                    </span>
                  </div>
                </div>

                <div className="bg-white border border-black/10 rounded-2xl p-5">
                  <h3 className="font-bold text-black font-ebrima">Grade Distribution</h3>
                  <div className="space-y-2 pt-3">
                    {[
                      { label: 'Distinction (A)', count: gradeDistribution.A, color: '#1A73E8' },
                      { label: 'Credit (B1/B2)', count: gradeDistribution.B, color: '#34A853' },
                      { label: 'Pass (C)', count: gradeDistribution.C, color: '#FBBC05' },
                      { label: 'Fair / Fail (D/F)', count: gradeDistribution.DF, color: '#EA4335' },
                    ].map((item) => {
                      const percent = subjects.length > 0 ? (item.count / subjects.length) * 100 : 0;
                      return (
                        <div key={item.label} className="flex items-center gap-2">
                          <span className="text-xs text-black/60 font-ebrima w-[115px]">
                            {item.label}
                          </span>
                          <div className="flex-1 h-1.5 bg-black/10 rounded-full overflow-hidden">
                            <div
                              className="h-1.5 rounded-full transition-all duration-500"
                              style={{
                                width: `${percent}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                          <span
                            className="text-xs font-bold w-4 text-right"
                            style={{ color: item.color }}
                          >
                            {item.count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {bestSubject && lowestSubject && (
                  <div className="bg-white border border-black/10 rounded-2xl p-5">
                    <h3 className="font-bold text-black font-ebrima">Highlights</h3>
                    <div className="pt-3 space-y-2">
                      <div className="p-3 bg-green-50 border border-green-200 rounded-xl">
                        <p className="text-xs text-green-700 font-ebrima">Best Subject</p>
                        <div className="flex justify-between items-center pt-1 gap-2">
                          <span className="font-bold text-black font-ebrima text-sm truncate">
                            {bestSubject.subject || bestSubject.name}
                          </span>
                          <span className="text-green-700 font-bold font-ebrima text-sm shrink-0">
                            {bestSubject.total ?? bestSubject.score ?? 0}%
                          </span>
                        </div>
                      </div>
                      <div className="p-3 bg-orange-50 border border-orange-200 rounded-xl">
                        <p className="text-xs text-orange-700 font-ebrima">Needs Attention</p>
                        <div className="flex justify-between items-center pt-1 gap-2">
                          <span className="font-bold text-black font-ebrima text-sm truncate">
                            {lowestSubject.subject || lowestSubject.name}
                          </span>
                          <span className="text-orange-700 font-bold font-ebrima text-sm shrink-0">
                            {lowestSubject.total ?? lowestSubject.score ?? 0}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {(activeCard.teacher_remark || activeCard.head_teacher_remark) && (
                  <div className="bg-[#F5F9FF] border border-blue-200 rounded-2xl p-5 space-y-3">
                    {activeCard.teacher_remark && (
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-[#1A73E8]">
                          Class Teacher&apos;s Remark
                        </p>
                        <p className="text-sm text-black/80 mt-1">
                          {activeCard.teacher_remark}
                        </p>
                        {activeCard.class_teacher && (
                          <p className="text-xs text-black/45 mt-1">
                            — {activeCard.class_teacher}
                          </p>
                        )}
                      </div>
                    )}
                    {activeCard.head_teacher_remark && (
                      <div className="pt-2 border-t border-blue-200/70">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#1A73E8]">
                          Head Teacher&apos;s Remark
                        </p>
                        <p className="text-sm text-black/80 mt-1">
                          {activeCard.head_teacher_remark}
                        </p>
                        {activeCard.head_teacher && (
                          <p className="text-xs text-black/45 mt-1">
                            — {activeCard.head_teacher}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Print-only official report card */}
      {sheetData && (
        <div id="student-printable-report" className="hidden print:block bg-white">
          <ResultSheet data={sheetData} />
        </div>
      )}

      <style>{`
        @media print {
          body * { visibility: hidden; }
          .print\\:hidden { display: none !important; }
          #student-printable-report,
          #student-printable-report * {
            visibility: visible !important;
          }
          #student-printable-report {
            display: block !important;
            position: absolute !important;
            left: 0;
            top: 0;
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
}
