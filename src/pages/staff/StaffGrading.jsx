// src/pages/staff/StaffGrading.jsx
import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  getStaffMe,
  getStaffStudents,
  getStaffStudentDetails,
  submitStudentScores,
  submitStudentResults,
} from '../../lib/api';
import useFetch from '../../lib/useFetch';
import { ACADEMIC_CLASS_NAMES, CLASS_SUBJECTS } from '../../data/subjects';

const CLASS_ALIASES = {
  'Pre Nursery': ['prenursery'],
  'Nursery 1': ['nurseryone'],
  'Nursery 2': ['nurserytwo'],
  'Basic 1': ['basicone'],
  'Basic 2': ['basictwo'],
  'Basic 3': ['basicthree'],
  'Basic 4': ['basicfour'],
  'Basic 5': ['basicfive'],
};

function getStudentAcademicClass(student) {
  if (!student) return '';
  const candidates = [
    student.regular_class,
    student.class_name,
    student.className,
    student.academic_class,
    student.grade_level,
    student.gradeLevel,
    student.current_class,
    student.class,
    student.admission?.regular_class,
    student.admission?.class_name,
    ...(Array.isArray(student.classes)
      ? student.classes.map((item) =>
          typeof item === 'string' ? item : item.title || item.subject || ''
        )
      : []),
  ].filter(Boolean);

  return (
    ACADEMIC_CLASS_NAMES.find((className) => {
      const normalizedClass = className.toLowerCase().replace(/[^a-z0-9]/g, '');
      const aliases = CLASS_ALIASES[className] || [];
      return candidates.some((candidate) =>
        [normalizedClass, ...aliases].some((classAlias) =>
          String(candidate)
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '')
            .startsWith(classAlias)
        )
      );
    }) || ''
  );
}

// ─── Category helpers ───

// Read a student's track from whatever fields the backend returns
function readStudentTrack(student) {
  if (!student) return '';
  const candidates = [
    student.trackName,
    student.track_name,
    student.track,
    student.course,
    student.programme,
    student.program,
    student.category,
    student.admission?.track_name,
    student.admission?.trackName,
  ].filter(Boolean);
  return candidates.join(' ').toLowerCase();
}

// Read the staff's own category from whatever shape getStaffMe returns
function readStaffCategory(me) {
  if (!me) return '';
  const candidates = [
    me.staff_category,
    me.staffCategory,
    me.user?.staff_category,
    me.user?.staffCategory,
    me.staff?.staff_category,
    me.staff?.staffCategory,
  ].filter(Boolean);
  return String(candidates[0] || '').toLowerCase().trim();
}

// Should this student appear for this staff member?
function studentMatchesStaffCategory(student, staffCat) {
  if (!staffCat) return true;
  if (
    staffCat === 'mixed' ||
    staffCat === 'all' ||
    staffCat === 'both' ||
    staffCat.includes('mixed') ||
    staffCat.includes('general')
  ) {
    return true;
  }

  const track = readStudentTrack(student);
  if (!track) return true; // no info → keep visible

  if (staffCat.includes('regular') || staffCat.includes('academ')) {
    // Regular staff → hide music-only students
    if (track.includes('music') && !track.includes('regular')) return false;
    return true;
  }

  if (staffCat.includes('music')) {
    // Music staff → hide regular-only students
    if (track.includes('regular') && !track.includes('music')) return false;
    return true;
  }

  // Unknown category → keep everyone
  return true;
}

export default function StaffGrading() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [studentId, setStudentId] = useState(searchParams.get('student') || '');
  const [className, setClassName] = useState('');
  const [session, setSession] = useState('2024/2025');
  const [term, setTerm] = useState('Third Term');
  const [staffCategory, setStaffCategory] = useState('');
  const [form, setForm] = useState({
    subject: '',
    ca1: '',
    ca2: '',
    exam: '',
    teacherRemark: '',
  });

  // Load the staff's own category
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getStaffMe();
        if (!cancelled) setStaffCategory(readStaffCategory(me));
      } catch {
        /* silent — fall back to showing everyone */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const { data: studentsData } = useFetch(getStaffStudents, [], {
    initialData: { students: [] },
  });
  const rawStudents = studentsData?.students || [];

  // Client-side category filter
  const students = useMemo(() => {
    if (!staffCategory) return rawStudents;
    return rawStudents.filter((s) =>
      studentMatchesStaffCategory(s, staffCategory)
    );
  }, [rawStudents, staffCategory]);

  const classStudents = useMemo(
    () =>
      className
        ? students.filter((student) => {
            const studentClass = getStudentAcademicClass(student);
            return !studentClass || studentClass === className;
          })
        : students,
    [students, className]
  );

  const classSubjects = className ? CLASS_SUBJECTS[className] || [] : [];

  useEffect(() => {
    if (!studentId || className) return;
    const selectedStudent = students.find(
      (student) => String(student.id) === studentId
    );
    const studentClass = getStudentAcademicClass(selectedStudent);
    if (studentClass) {
      setClassName(studentClass);
      setForm((current) => ({
        ...current,
        subject: CLASS_SUBJECTS[studentClass]?.[0] || '',
      }));
    }
  }, [studentId, students, className]);

  // If the selected student was filtered out, clear the selection
  useEffect(() => {
    if (!studentId) return;
    if (!students.some((s) => String(s.id) === studentId)) {
      setStudentId('');
      setSearchParams({});
    }
    // eslint-disable-next-line
  }, [students]);

  const { data: detail, loading, refetch } = useFetch(
    () => (studentId ? getStaffStudentDetails(studentId) : Promise.resolve(null)),
    [studentId],
    { initialData: null, skip: !studentId }
  );

  const activeCard =
    detail?.reportCards?.find(
      (r) => r.session === session && r.term === term
    ) || null;

  useEffect(() => {
    if (!activeCard) return;
    setForm((current) => ({
      ...current,
      teacherRemark: activeCard.teacher_remark || current.teacherRemark || '',
    }));
  }, [activeCard]);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const handleSelectStudent = (id) => {
    setStudentId(id);
    setSearchParams(id ? { student: id } : {});
    const selectedStudent = students.find(
      (student) => String(student.id) === id
    );
    const studentClass = getStudentAcademicClass(selectedStudent);
    if (studentClass) {
      setClassName(studentClass);
      setForm((current) => ({
        ...current,
        subject: CLASS_SUBJECTS[studentClass]?.[0] || '',
        ca1: '',
        ca2: '',
        exam: '',
      }));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!studentId || !className || !form.subject) return;
    setSaving(true);
    setSavedMsg('');
    try {
      await submitStudentScores(studentId, {
        session,
        term,
        subject: form.subject,
        ca1: Number(form.ca1) || 0,
        ca2: Number(form.ca2) || 0,
        exam: Number(form.exam) || 0,
      });
      setForm({
        subject: form.subject,
        ca1: '',
        ca2: '',
        exam: '',
        teacherRemark: form.teacherRemark,
      });
      setSavedMsg(`✅ ${form.subject} saved`);
      refetch();
      setTimeout(() => setSavedMsg(''), 2500);
    } catch (err) {
      setSavedMsg(`❌ ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitResults = async () => {
    if (!studentId) return;
    if (!window.confirm(`Submit ${session} · ${term} results to admin?`)) return;
    try {
      await submitStudentResults(studentId, {
        session,
        term,
        teacher_remark: form.teacherRemark,
      });
      alert('Results submitted to admin!');
      refetch();
    } catch (err) {
      alert(err.message);
    }
  };

  const subjects = activeCard?.subjects || [];
  const total =
    (Number(form.ca1) || 0) +
    (Number(form.ca2) || 0) +
    (Number(form.exam) || 0);

  const categoryLabel = staffCategory
    ? staffCategory.charAt(0).toUpperCase() + staffCategory.slice(1)
    : '';

  return (
    <div className="max-w-[1140px] mx-auto">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-[32px] font-bold text-black font-ebrima">
            Enter Results
          </h1>
          <p className="text-sm text-black/50 mt-1 font-ebrima">
            {categoryLabel
              ? `Showing ${categoryLabel.toLowerCase()} students in your category`
              : 'Showing all students you teach'}
          </p>
        </div>

        {categoryLabel && (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-[#F5F9FF] border border-[#1A73E8]/15 px-3 py-1.5 text-xs font-bold text-[#1A73E8]">
            <i
              className={`bx ${
                staffCategory.includes('regular')
                  ? 'bx-book'
                  : staffCategory.includes('music')
                  ? 'bx-music'
                  : 'bx-shuffle'
              }`}
              aria-hidden="true"
            />
            {categoryLabel} track
          </span>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-black/10 p-5 mb-6 grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
            Class
          </label>
          <select
            value={className}
            onChange={(e) => {
              const nextClass = e.target.value;
              setClassName(nextClass);
              setForm((current) => ({
                ...current,
                subject: CLASS_SUBJECTS[nextClass]?.[0] || '',
                ca1: '',
                ca2: '',
                exam: '',
              }));
                      const selectedStudent = students.find(
                        (student) => String(student.id) === studentId
              );
              const studentClass = getStudentAcademicClass(selectedStudent);
              if (studentClass && studentClass !== nextClass) {
                setStudentId('');
                setSearchParams({});
              }
            }}
            className="w-full h-11 px-3 border border-black/15 rounded-xl text-sm"
          >
            <option value="">Select class…</option>
            {ACADEMIC_CLASS_NAMES.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
            Student
          </label>
          <select
            value={studentId}
            onChange={(e) => handleSelectStudent(e.target.value)}
            className="w-full h-11 px-3 border border-black/15 rounded-xl text-sm"
          >
            <option value="">Select student…</option>
            {classStudents.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.student_id})
              </option>
            ))}
          </select>
          {rawStudents.length > students.length && (
            <p className="text-[11px] text-black/40 mt-1.5">
              {students.length} of {rawStudents.length} students match your
              category
            </p>
          )}
          {classStudents.length === 0 && rawStudents.length === 0 && (
            <p className="text-[11px] text-black/40 mt-1.5">
              No students assigned yet.
            </p>
          )}
          {classStudents.length === 0 && rawStudents.length > 0 && (
            <p className="text-[11px] text-amber-600 mt-1.5">
              No students found for this class and category.
            </p>
          )}
        </div>
        <div>
          <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
            Session
          </label>
          <input
            value={session}
            onChange={(e) => setSession(e.target.value)}
            className="w-full h-11 px-3 border border-black/15 rounded-xl text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
            Term
          </label>
          <select
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className="w-full h-11 px-3 border border-black/15 rounded-xl text-sm"
          >
            <option>First Term</option>
            <option>Second Term</option>
            <option>Third Term</option>
          </select>
        </div>
      </div>

      {!studentId && (
        <div className="bg-white rounded-2xl border border-black/10 p-12 text-center text-black/50">
          Select a student to begin entering scores.
        </div>
      )}

      {studentId && (
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6">
          {/* Entry form */}
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-black/10 p-5 space-y-3"
          >
            <h2 className="text-lg font-bold text-black mb-2">
              Add / Update Score
            </h2>

            <div>
              <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
                Subject
              </label>
              <select
                value={form.subject}
                disabled={!className}
                onChange={(e) =>
                  setForm((f) => ({ ...f, subject: e.target.value }))
                }
                className="w-full h-11 px-3 border border-black/15 rounded-xl text-sm"
              >
                {!className && <option value="">Select a class first…</option>}
                {classSubjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
                  1st CA
                </label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={form.ca1}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, ca1: e.target.value }))
                  }
                  className="w-full h-11 px-3 border border-black/15 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
                  2nd CA
                </label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={form.ca2}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, ca2: e.target.value }))
                  }
                  className="w-full h-11 px-3 border border-black/15 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
                  Exam
                </label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  value={form.exam}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, exam: e.target.value }))
                  }
                  className="w-full h-11 px-3 border border-black/15 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-sm">
              <div className="flex justify-between">
                <span>Total</span>
                <span className="font-bold text-[#1A73E8]">{total} / 100</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving || !className || !form.subject}
              className="w-full h-11 bg-[#1A73E8] text-white rounded-xl font-bold text-sm disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Score'}
            </button>

            {savedMsg && (
              <div className="text-sm text-center">{savedMsg}</div>
            )}

            <div>
              <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
                Teacher's Remark
              </label>
              <textarea
                value={form.teacherRemark}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    teacherRemark: e.target.value,
                  }))
                }
                rows={3}
                placeholder="Enter the student's term remark"
                className="w-full px-3 py-2 border border-black/15 rounded-xl text-sm"
              />
            </div>

            {subjects.length > 0 && (
              <button
                type="button"
                onClick={handleSubmitResults}
                className="w-full h-11 border-2 border-green-500 text-green-600 rounded-xl font-bold text-sm hover:bg-green-50"
              >
                Submit All to Admin
              </button>
            )}
          </form>

          {/* Current scores */}
          <div className="bg-white rounded-2xl border border-black/10 p-5">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-black">
                {session} · {term}
              </h2>
              {activeCard?.status && (
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    activeCard.status === 'submitted'
                      ? 'bg-green-100 text-green-700'
                      : 'bg-yellow-100 text-yellow-700'
                  }`}
                >
                  {activeCard.status === 'submitted' ? 'Submitted' : 'Draft'}
                </span>
              )}
            </div>

            {loading && (
              <div className="text-center text-black/40 py-6">Loading…</div>
            )}

            {!loading && subjects.length === 0 && (
              <div className="text-center text-black/40 py-12">
                No scores entered yet for this term.
              </div>
            )}

            {!loading && subjects.length > 0 && (
              <>
                <table className="w-full text-sm">
                  <thead className="border-b border-black/10">
                    <tr className="text-xs font-bold text-black/55 uppercase">
                      <th className="text-left py-2">Subject</th>
                      <th className="text-center py-2">CA1</th>
                      <th className="text-center py-2">CA2</th>
                      <th className="text-center py-2">Exam</th>
                      <th className="text-center py-2">Total</th>
                      <th className="text-center py-2">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((s, i) => (
                      <tr
                        key={i}
                        className={i % 2 === 0 ? 'bg-white' : 'bg-[#FAFAFA]'}
                      >
                        <td className="py-2 font-bold">{s.subject}</td>
                        <td className="py-2 text-center">{s.ca1}</td>
                        <td className="py-2 text-center">{s.ca2}</td>
                        <td className="py-2 text-center">{s.exam}</td>
                        <td className="py-2 text-center font-bold">
                          {s.total}
                        </td>
                        <td className="py-2 text-center">
                          <span className="px-2 py-0.5 bg-blue-100 text-[#1A73E8] rounded text-xs font-bold">
                            {s.grade}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="mt-4 p-3 bg-[#F8FAFC] rounded-xl flex items-center justify-between text-sm">
                  <span className="text-black/60">
                    Overall: {activeCard?.overall_total} /{' '}
                    {activeCard?.total_obtainable}
                  </span>
                  <span className="font-bold text-[#1A73E8]">
                    {activeCard?.overall_percentage}% ·{' '}
                    {activeCard?.overall_grade}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}