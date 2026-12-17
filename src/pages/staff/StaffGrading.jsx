// src/pages/staff/StaffGrading.jsx
import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  getStaffMe,
  getStaffStudents,
  getStaffStudentDetails,
  submitStudentScores,
  saveStaffReportCard,
  submitStudentResults,
} from '../../lib/api';
import useFetch from '../../lib/useFetch';
import { academy_SESSION } from '../../lib/config';
import { ACADEMIC_CLASS_NAMES, CLASS_SUBJECTS } from '../../data/subjects';

const MUSIC_SUBJECTS = [
  'Piano',
  'Guitar',
  'Vocals',
  'Drums',
  'Violin',
  'Viola',
  'Cello',
  'Flute',
  'Saxophone',
  'Trumpet',
  'Ukulele',
  'Music Theory',
  'Practical Performance',
  'Sight Reading',
  'Ear Training',
];
const MUSIC_CLASS_OPTION = 'Music / Vocational';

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

const PSYCHOMOTOR_FIELDS = [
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
];

const EMPTY_REPORT_DATA = {
  resumption_date: '',
  age: '',
  position_in_class: '',
  attendance_total: '',
  attendance_present: '',
  attendance_absent: '',
  total_in_class: '',
  class_teacher: '',
  submission_date: '',
  term_ending: '',
  teacher_remark: '',
  psychomotor: Object.fromEntries(PSYCHOMOTOR_FIELDS.map(([field]) => [field, ''])),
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
  const [session, setSession] = useState(academy_SESSION);
  const [term, setTerm] = useState('Third Term');
  const [staffCategory, setStaffCategory] = useState('');
  const [form, setForm] = useState({
    subject: '',
    ca1: '',
    ca2: '',
    exam: '',
    position: '',
    remark: '',
  });
  const [reportData, setReportData] = useState(EMPTY_REPORT_DATA);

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

  const selectedStudent = useMemo(
    () => students.find((student) => String(student.id) === studentId) || null,
    [students, studentId]
  );

  const classStudents = useMemo(
    () =>
      className && className !== MUSIC_CLASS_OPTION
        ? students.filter((student) => {
            const studentClass = getStudentAcademicClass(student);
            return !studentClass || studentClass === className;
          })
        : className === MUSIC_CLASS_OPTION
        ? students.filter((student) => !getStudentAcademicClass(student))
        : students,
    [students, className]
  );

  const classSubjects = useMemo(() => {
    if (!className) return [];
    if (className === MUSIC_CLASS_OPTION) {
      const studentSpecific = [
        selectedStudent?.instrument,
        ...(Array.isArray(selectedStudent?.classes)
          ? selectedStudent.classes.map((c) => c.title || c.subject)
          : []),
      ].filter(Boolean);
      return [...new Set([...studentSpecific, ...MUSIC_SUBJECTS])];
    }
    return CLASS_SUBJECTS[className] || [];
  }, [className, selectedStudent]);

  const inferStudentClassOption = (student) => {
    if (!student) return '';
    const academic = getStudentAcademicClass(student);
    if (academic) return academic;
    const track = readStudentTrack(student);
    if (
      student.instrument ||
      track.includes('music') ||
      track.includes('vocational') ||
      track.includes('adult')
    ) {
      return MUSIC_CLASS_OPTION;
    }
    return '';
  };

  useEffect(() => {
    if (!studentId || className) return;
    const inferred = inferStudentClassOption(selectedStudent);
    if (inferred) {
      setClassName(inferred);
      const firstSub =
        inferred === MUSIC_CLASS_OPTION
          ? selectedStudent?.instrument || MUSIC_SUBJECTS[0]
          : CLASS_SUBJECTS[inferred]?.[0] || '';
      setForm((current) => ({
        ...current,
        subject: firstSub,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, selectedStudent, className]);

  // If the selected student was filtered out, clear the selection
  useEffect(() => {
    if (!studentId) return;
    if (students.length > 0 && !students.some((s) => String(s.id) === studentId)) {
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
    if (!activeCard) {
      setReportData({
        ...EMPTY_REPORT_DATA,
        age: detail?.student?.age ?? '',
        total_in_class: classStudents.length || 1,
      });
      return;
    }
    setReportData({
      ...EMPTY_REPORT_DATA,
      resumption_date: activeCard.resumption_date || '',
      age: activeCard.age ?? detail?.student?.age ?? '',
      position_in_class: activeCard.position_in_class ?? activeCard.position ?? '',
      total_in_class:
        activeCard.total_in_class ?? (classStudents.length || 1),
      attendance_total: activeCard.attendance_total ?? '',
      attendance_present: activeCard.attendance_present ?? '',
      attendance_absent: activeCard.attendance_absent ?? '',
      class_teacher: activeCard.class_teacher || '',
      submission_date:
        activeCard.submission_date ||
        activeCard.submitted_at?.slice?.(0, 10) ||
        activeCard.date_on_submission ||
        '',
      term_ending: activeCard.term_ending || '',
      teacher_remark: activeCard.teacher_remark || '',
      psychomotor: {
        ...EMPTY_REPORT_DATA.psychomotor,
        ...(activeCard.psychomotor || {}),
      },
    });
  }, [activeCard, detail, classStudents.length]);

  useEffect(() => {
    if (!form.subject) return;
    const savedSubject = activeCard?.subjects?.find(
      (subject) => subject.subject === form.subject
    );
    setForm((current) => ({
      ...current,
      ca1: savedSubject?.ca1 ?? '',
      ca2: savedSubject?.ca2 ?? '',
      exam: savedSubject?.exam ?? '',
      position: savedSubject?.position ?? '',
      remark: savedSubject?.remark ?? '',
    }));
  }, [activeCard, form.subject]);

  useEffect(() => {
    if (!className || !classStudents.length) return;
    setReportData((current) => ({
      ...current,
      total_in_class: classStudents.length,
    }));
  }, [className, classStudents.length]);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [submitMsg, setSubmitMsg] = useState('');

  const handleSelectStudent = (id) => {
    setStudentId(id);
    setSearchParams(id ? { student: id } : {});
    setSavedMsg('');
    setSubmitMsg('');
    const nextStudent = students.find((student) => String(student.id) === id);
    const inferred = inferStudentClassOption(nextStudent);
    setClassName(inferred);
    const firstSub =
      inferred === MUSIC_CLASS_OPTION
        ? nextStudent?.instrument || MUSIC_SUBJECTS[0]
        : inferred
        ? CLASS_SUBJECTS[inferred]?.[0] || ''
        : '';
    setForm({
      subject: firstSub,
      ca1: '',
      ca2: '',
      exam: '',
      position: '',
      remark: '',
    });
    setReportData({
      ...EMPTY_REPORT_DATA,
      total_in_class: classStudents.length || 1,
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (
      !studentId ||
      !className ||
      !form.subject ||
      form.ca1 === '' ||
      form.ca2 === '' ||
      form.exam === '' ||
      form.position === '' ||
      !form.remark.trim()
    ) {
      setSavedMsg('Complete all score, position, and remark fields before saving.');
      return;
    }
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
        position: Number(form.position),
        in_class: Number(reportData.total_in_class) || classStudents.length,
        remark: form.remark.trim(),
      });
      setSavedMsg(`✅ ${form.subject} saved`);
      await refetch();
      setTimeout(() => setSavedMsg(''), 2500);
    } catch (err) {
      setSavedMsg(`❌ ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const buildSubmissionPayload = () => {
    const cleanNumberOrNull = (v) => (v === '' || v == null ? null : Number(v));
    const totalInClass =
      cleanNumberOrNull(reportData.total_in_class) || classStudents.length || 1;
    const attTotal = cleanNumberOrNull(reportData.attendance_total);
    const attPresent = cleanNumberOrNull(reportData.attendance_present);
    const attAbsent =
      attTotal != null && attPresent != null
        ? Math.max(0, attTotal - attPresent)
        : cleanNumberOrNull(reportData.attendance_absent);

    const overallTotal = subjects.reduce(
      (sum, subject) => sum + Number(subject.total || 0),
      0
    );
    const totalObtainable = subjects.length * 100;
    const overallPct =
      subjects.length > 0
        ? Number((overallTotal / subjects.length).toFixed(2))
        : 0;
    const overallGrade =
      subjects.length > 0
        ? overallPct >= 80
          ? 'A'
          : overallPct >= 70
          ? 'B1'
          : overallPct >= 60
          ? 'B2'
          : overallPct >= 50
          ? 'C'
          : overallPct >= 40
          ? 'D'
          : 'F'
        : '';

    const cleanPsychomotor = Object.fromEntries(
      Object.entries(reportData.psychomotor || {})
        .filter(([, value]) => value !== '' && value != null)
        .map(([field, value]) => [field, Number(value)])
    );

    return {
      session,
      term,
      subjects: subjects.map((subject) => ({
        ...subject,
        position:
          subject.position === '' || subject.position == null
            ? null
            : Number(subject.position),
        in_class: Number(subject.in_class) || totalInClass,
        remark: (subject.remark || '').trim(),
      })),
      resumption_date: reportData.resumption_date || null,
      age: cleanNumberOrNull(reportData.age),
      position_in_class: cleanNumberOrNull(reportData.position_in_class),
      total_in_class: totalInClass,
      overall_total: overallTotal,
      total_obtainable: totalObtainable,
      overall_percentage: overallPct,
      overall_grade: overallGrade,
      attendance_total: attTotal,
      attendance_present: attPresent,
      attendance_absent: attAbsent,
      class_teacher: reportData.class_teacher.trim(),
      submission_date: reportData.submission_date || null,
      term_ending: reportData.term_ending || null,
      teacher_remark: reportData.teacher_remark.trim(),
      psychomotor: cleanPsychomotor,
    };
  };

  const handleSaveDraft = async () => {
    if (!studentId) return;
    if (!subjects.length) {
      setSubmitMsg('Could not save draft: enter at least one subject score first.');
      return;
    }
    setSaving(true);
    setSubmitMsg('');
    try {
      await saveStaffReportCard(studentId, buildSubmissionPayload());
      setSubmitMsg('Draft saved successfully.');
      await refetch();
    } catch (err) {
      setSubmitMsg(`Could not save draft: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitResults = async () => {
    if (!studentId) return;

    const missing = [];
    if (!subjects.length) missing.push('at least one subject score');
    if (
      subjects.some(
        (subject) =>
          subject.position == null ||
          subject.position === '' ||
          !subject.remark?.trim()
      )
    ) {
      missing.push('subject positions & remarks');
    }
    if (!reportData.resumption_date) missing.push('Resumption Date');
    if (reportData.age === '') missing.push('Age');
    if (reportData.position_in_class === '') missing.push('Position in Class');
    if (reportData.attendance_total === '') missing.push('Days School Opened');
    if (reportData.attendance_present === '') missing.push('Times Present');
    if (reportData.total_in_class === '') missing.push('Students in Class');
    if (reportData.class_teacher.trim() === '') missing.push('Class Teacher');
    if (!reportData.submission_date) missing.push('Submission Date');
    if (!reportData.term_ending) missing.push('Term Ending Date');
    if (!reportData.teacher_remark.trim()) missing.push("Teacher's Remark");

    const missingRubricCount = PSYCHOMOTOR_FIELDS.filter(
      ([field]) => !reportData.psychomotor[field]
    ).length;
    if (missingRubricCount > 0) {
      missing.push(`${missingRubricCount} Assessment Rubric item${missingRubricCount > 1 ? 's' : ''}`);
    }

    if (missing.length > 0) {
      setSubmitMsg(`Complete the following before sending to Admin: ${missing.join(', ')}.`);
      return;
    }

    if (!window.confirm(`Send ${session} · ${term} results to Admin?`)) return;
    setSaving(true);
    setSubmitMsg('');
    try {
      await submitStudentResults(studentId, buildSubmissionPayload());
      setSubmitMsg('Results saved and sent to Admin successfully.');
      await refetch();
    } catch (err) {
      setSubmitMsg(`Could not send results: ${err.message}`);
    } finally {
      setSaving(false);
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
                position: '',
                remark: '',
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
            <option value={MUSIC_CLASS_OPTION}>{MUSIC_CLASS_OPTION}</option>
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
                onChange={(e) => {
                  const subject = e.target.value;
                  const savedSubject = subjects.find(
                    (item) => item.subject === subject
                  );
                  setForm({
                    subject,
                    ca1: savedSubject?.ca1 ?? '',
                    ca2: savedSubject?.ca2 ?? '',
                    exam: savedSubject?.exam ?? '',
                    position: savedSubject?.position ?? '',
                    remark: savedSubject?.remark ?? '',
                  });
                }}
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
                  required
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
                  required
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
                  required
                  value={form.exam}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, exam: e.target.value }))
                  }
                  className="w-full h-11 px-3 border border-black/15 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-bold text-black/60 uppercase">
                Subject Position
                <input
                  type="number"
                  min="1"
                  max={Number(reportData.total_in_class) || undefined}
                  required
                  value={form.position}
                  onChange={(e) =>
                    setForm((current) => ({
                      ...current,
                      position: e.target.value,
                    }))
                  }
                  className="mt-1.5 w-full h-11 px-3 border border-black/15 rounded-xl text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-black/60 uppercase">
                Students in Class
                <input
                  type="number"
                  readOnly
                  value={reportData.total_in_class}
                  className="mt-1.5 w-full h-11 px-3 border border-black/15 rounded-xl text-sm font-normal bg-gray-50"
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-bold text-black/60 uppercase mb-1.5">
                Subject Remark
              </label>
              <textarea
                required
                value={form.remark}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    remark: e.target.value,
                  }))
                }
                rows={2}
                className="w-full px-3 py-2 border border-black/15 rounded-xl text-sm"
              />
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
                    activeCard.status === 'published'
                      ? 'bg-green-100 text-green-700'
                      : activeCard.status === 'submitted'
                      ? 'bg-blue-100 text-[#1A73E8]'
                      : 'bg-yellow-100 text-yellow-700'
                  }`}
                >
                  {activeCard.status === 'published'
                    ? 'Sent to Student'
                    : activeCard.status === 'submitted'
                    ? 'Sent to Admin'
                    : 'Draft'}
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
                <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-black/10">
                    <tr className="text-xs font-bold text-black/55 uppercase">
                      <th className="text-left py-2">Subject</th>
                      <th className="text-center py-2">CA1</th>
                      <th className="text-center py-2">CA2</th>
                      <th className="text-center py-2">Exam</th>
                      <th className="text-center py-2">Total</th>
                      <th className="text-center py-2">Position</th>
                      <th className="text-center py-2">Grade</th>
                      <th className="text-left py-2">Remark</th>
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
                        <td className="py-2 text-center">{s.position ?? '—'}</td>
                        <td className="py-2 text-center">
                          <span className="px-2 py-0.5 bg-blue-100 text-[#1A73E8] rounded text-xs font-bold">
                            {s.grade}
                          </span>
                        </td>
                        <td className="py-2">{s.remark || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>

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

          <section className="lg:col-span-2 bg-white rounded-2xl border border-black/10 p-5 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-black">Student Report Details</h2>
              <p className="text-xs text-black/50 mt-1">
                Complete teacher fields before saving the term report. Head-teacher fields are managed by administration.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Age', 'age', 'number'],
                ['Resumption Date', 'resumption_date', 'date'],
                ['Position in Class', 'position_in_class', 'number'],
                ['Students in Class', 'total_in_class', 'number'],
                ['Days School Opened', 'attendance_total', 'number'],
                ['Times Present', 'attendance_present', 'number'],
                ['Times Absent', 'attendance_absent', 'number'],
                ['Class Teacher', 'class_teacher', 'text'],
                ['Submission Date', 'submission_date', 'date'],
                ['Term Ending Date', 'term_ending', 'date'],
              ].map(([label, field, type]) => (
                <label key={field} className="text-xs font-bold text-black/60">
                  {label}
                  <input
                    type={type}
                    min={type === 'number' ? '0' : undefined}
                    max={
                      field === 'position_in_class'
                        ? Number(reportData.total_in_class) || undefined
                        : field === 'attendance_present'
                        ? Number(reportData.attendance_total) || undefined
                        : undefined
                    }
                    required
                    readOnly={
                      (field === 'total_in_class' && classStudents.length > 0) ||
                      field === 'attendance_absent'
                    }
                    value={
                      field === 'attendance_absent' &&
                      reportData.attendance_total !== '' &&
                      reportData.attendance_present !== ''
                        ? Math.max(
                            0,
                            Number(reportData.attendance_total) -
                              Number(reportData.attendance_present)
                          )
                        : reportData[field] ?? ''
                    }
                    onChange={(event) =>
                      setReportData((current) => ({
                        ...current,
                        [field]: event.target.value,
                      }))
                    }
                    className={`mt-1.5 w-full h-10 px-3 border border-black/15 rounded-xl text-sm font-normal text-black ${
                      (field === 'total_in_class' && classStudents.length > 0) ||
                      field === 'attendance_absent'
                        ? 'bg-gray-50'
                        : ''
                    }`}
                  />
                </label>
              ))}
            </div>

            <label className="block text-xs font-bold text-black/60">
              Teacher's Remark
              <textarea
                required
                value={reportData.teacher_remark}
                onChange={(event) =>
                  setReportData((current) => ({
                    ...current,
                    teacher_remark: event.target.value,
                  }))
                }
                rows={3}
                className="mt-1.5 w-full px-3 py-2 border border-black/15 rounded-xl text-sm font-normal text-black"
              />
            </label>

            <div>
              <h3 className="text-xs font-bold text-black/60 uppercase mb-2">
                Assessment Rubric (1–5)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {PSYCHOMOTOR_FIELDS.map(([field, label]) => (
                  <label
                    key={field}
                    className="flex items-center justify-between gap-3 px-3 py-2 border border-black/10 rounded-xl text-xs font-bold text-black/60"
                  >
                    <span>{label}</span>
                    <select
                      required
                      value={reportData.psychomotor[field] || ''}
                      onChange={(event) =>
                        setReportData((current) => ({
                          ...current,
                          psychomotor: {
                            ...current.psychomotor,
                            [field]: event.target.value,
                          },
                        }))
                      }
                      className="w-16 h-8 border border-black/15 rounded-lg text-center text-black"
                    >
                      <option value="">Select</option>
                      {[1, 2, 3, 4, 5].map((value) => (
                        <option key={value} value={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>

            {submitMsg && (
              <p
                role={submitMsg.startsWith('Could not') || submitMsg.startsWith('Complete') ? 'alert' : 'status'}
                className={`text-sm font-medium ${
                  submitMsg.startsWith('Could not') || submitMsg.startsWith('Complete')
                    ? 'text-red-600'
                    : 'text-green-700'
                }`}
              >
                {submitMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={saving || !subjects.length}
                className="w-full sm:w-auto h-11 px-5 border border-black/20 text-black/75 rounded-xl font-bold text-sm hover:bg-gray-50 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save Draft'}
              </button>
              <button
                type="button"
                onClick={handleSubmitResults}
                disabled={saving || !subjects.length}
                className="w-full sm:w-auto h-11 px-6 bg-green-600 text-white rounded-xl font-bold text-sm hover:bg-green-700 disabled:opacity-50"
              >
                {saving ? 'Sending…' : 'Save & Send to Admin'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}