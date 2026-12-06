// src/pages/staff/StaffCourses.jsx
import { useEffect, useMemo, useState } from 'react';
import {
  getStaffMe,
  getStaffAssignments,
  updateStaffClassCourses,
} from '../../lib/api';
import { ACADEMIC_CLASS_NAMES, CLASS_SUBJECTS } from '../../data/subjects';

const MUSIC_KEYWORDS = [
  'music', 'piano', 'keyboard', 'guitar', 'bass', 'violin', 'cello',
  'flute', 'sax', 'trumpet', 'drum', 'percussion', 'vocal', 'voice',
  'band', 'instrument', 'choir',
];
const REGULAR_KEYWORDS = [
  'math', 'english', 'science', 'social', 'civic', 'read', 'writing',
  'phonics', 'history', 'geography', 'physics', 'chemistry', 'biology',
  'computer', 'ict', 'coding',
];

function classifyCourse(cls) {
  const hay = `${cls.title || ''} ${cls.subject || ''}`.toLowerCase();
  if (MUSIC_KEYWORDS.some((k) => hay.includes(k))) return 'music';
  if (REGULAR_KEYWORDS.some((k) => hay.includes(k))) return 'regular';
  return 'unknown';
}

export default function StaffCourses() {
  const [me, setMe] = useState(null);
  const [courses, setCourses] = useState([]);
  const [selectedByClass, setSelectedByClass] = useState({});
  const [savingClassId, setSavingClassId] = useState(null);
  const [savedClassId, setSavedClassId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [meRes, coursesRes] = await Promise.allSettled([
          getStaffMe(),
          getStaffAssignments(),
        ]);
        if (meRes.status === 'fulfilled') {
          setMe(meRes.value?.user || null);
          if (Array.isArray(meRes.value?.classes) && meRes.value.classes.length) {
            setCourses(meRes.value.classes.filter((item) => item.id));
          }
        }
        if (coursesRes.status === 'fulfilled') {
          const list =
            coursesRes.value?.classes ||
            coursesRes.value?.assignments ||
            [];
          const classList = list
            .map((item) =>
              coursesRes.value?.classes ? item : item.class
            )
            .filter(
              (item, index, all) =>
                item?.id &&
                all.findIndex((candidate) => candidate?.id === item.id) === index
            );
          setCourses(classList);
        }
      } catch (err) {
        setError(err.message || 'Failed to load courses');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!courses.length) return;
    const staffId =
      me?.id ||
      me?.staff_id ||
      'current';
    let localSelections = {};
    try {
      localSelections =
        JSON.parse(
          localStorage.getItem(`cod-staff-class-courses-${staffId}`)
        ) || {};
    } catch {
      localSelections = {};
    }

    const selections = {};
    courses.forEach((classItem) => {
      const classId = String(classItem.id);
      const serverCourses =
        classItem.courses ||
        classItem.course_names ||
        classItem.subjects ||
        classItem.courseIds ||
        [];
      const savedCourses =
        localSelections[classId] ||
        (Array.isArray(serverCourses)
          ? serverCourses
              .map((item) =>
                typeof item === 'string'
                  ? item
                  : item.title || item.name || item.subject
              )
              .filter(Boolean)
          : []);
      selections[classId] = savedCourses;
    });
    setSelectedByClass(selections);
  }, [courses, me]);

  const staffCategory = (me?.staff_category || '').toLowerCase();

  const visible = useMemo(() => {
    if (!staffCategory || staffCategory === 'mixed') return courses;
    if (staffCategory.includes('regular')) {
      return courses.filter((c) => classifyCourse(c) !== 'music');
    }
    if (staffCategory.includes('music')) {
      return courses.filter((c) => classifyCourse(c) !== 'regular');
    }
    return courses;
  }, [courses, staffCategory]);

  const trackLabel = staffCategory
    ? staffCategory.charAt(0).toUpperCase() + staffCategory.slice(1)
    : '';

  const getCourseOptions = (classItem) => {
    const className =
      classItem.title ||
      classItem.subject ||
      classItem.name ||
      classItem.regular_class ||
      '';

    let subjects = [];
    const exactClass = ACADEMIC_CLASS_NAMES.find(
      (name) => className.toLowerCase().includes(name.toLowerCase())
    );
    if (exactClass) subjects = CLASS_SUBJECTS[exactClass] || [];

    const musicCourses = [
      'Piano',
      'Guitars',
      'Ukulele',
      'Violin',
      'Viola',
      'Cello',
      'Flute',
      'Saxophone',
      'Trumpet',
      'Drums',
      'Vocals',
    ];

    if (staffCategory.includes('music')) return musicCourses;
    if (staffCategory.includes('mixed')) {
      return [...new Set([...subjects, ...musicCourses])];
    }
    return subjects.length ? subjects : musicCourses;
  };

  const toggleCourse = (classId, courseName) => {
    setSavedClassId(null);
    setSelectedByClass((current) => {
      const selected = current[classId] || [];
      return {
        ...current,
        [classId]: selected.includes(courseName)
          ? selected.filter((name) => name !== courseName)
          : [...selected, courseName],
      };
    });
  };

  const saveClassCourses = async (classItem) => {
    const classId = String(classItem.id);
    const selected = selectedByClass[classId] || [];
    const staffId = me?.id || me?.staff_id || 'current';
    setSavingClassId(classId);
    setSavedClassId(null);
    setError('');

    let localSelections = {};
    try {
      localSelections =
        JSON.parse(
          localStorage.getItem(`cod-staff-class-courses-${staffId}`)
        ) || {};
    } catch {
      localSelections = {};
    }
    localSelections[classId] = selected;
    localStorage.setItem(
      `cod-staff-class-courses-${staffId}`,
      JSON.stringify(localSelections)
    );

    try {
      await updateStaffClassCourses(classItem.id, selected);
    } catch (err) {
      if (err.status !== 404) {
        setError(
          err.message ||
            'Courses were saved locally but could not be synced to the server.'
        );
      }
    } finally {
      setSavingClassId(null);
      setSavedClassId(classId);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#1A73E8]" />
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl lg:text-[36px] font-bold text-black font-ebrima">
            My Courses
          </h1>
          <p className="text-sm text-black/50 mt-1 font-ebrima">
            {trackLabel
              ? `Showing ${trackLabel.toLowerCase()} courses`
              : 'Courses you teach'}
          </p>
        </div>

        {trackLabel && (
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
            {trackLabel} track
          </span>
        )}
      </div>

      {error && (
        <div className="mb-5 p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
          {error}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="bg-white rounded-2xl border border-black/10 p-12 text-center">
          <i
            className="bx bx-book-open text-5xl text-black/15"
            aria-hidden="true"
          />
          <p className="mt-3 text-black/60 font-ebrima font-bold">
            No courses assigned yet
          </p>
          <p className="text-sm text-black/40 mt-1">
            Ask the admin to assign you to classes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {visible.map((c) => {
            const kind = classifyCourse(c);
            const classId = String(c.id);
            const selected = selectedByClass[classId] || [];
            const options = getCourseOptions(c);
            return (
              <div
                key={c.id}
                className="bg-white rounded-2xl border border-black/10 p-5 sm:p-6 flex flex-col"
              >
                <div className="flex items-start gap-3 mb-4">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      kind === 'music'
                        ? 'bg-purple-100 text-purple-700'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    <i
                      className={`bx ${
                        kind === 'music' ? 'bx-music' : 'bx-book'
                      } text-xl`}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-bold text-black font-ebrima text-lg leading-tight">
                      {c.title || c.subject || c.name || 'Class'}
                    </h3>
                    <p className="text-xs text-black/50 mt-1">
                      Select the courses you teach in this class
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 mb-5">
                  {options.map((courseName) => {
                    const checked = selected.includes(courseName);
                    return (
                      <label
                        key={courseName}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm cursor-pointer transition ${
                          checked
                            ? 'border-[#1A73E8] bg-[#F5F9FF] text-[#1A73E8] font-bold'
                            : 'border-black/10 bg-white text-black/65 hover:border-black/25'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCourse(classId, courseName)}
                          className="h-4 w-4 accent-[#1A73E8]"
                        />
                        <span>{courseName}</span>
                      </label>
                    );
                  })}
                </div>

                {selected.length > 0 && (
                  <p className="text-xs text-black/45 mb-3">
                    {selected.length} course{selected.length === 1 ? '' : 's'} selected
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => saveClassCourses(c)}
                  disabled={savingClassId === classId}
                  className="mt-auto h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1A73E8] text-white text-sm font-bold disabled:opacity-60"
                >
                  {savingClassId === classId ? (
                    <>
                      <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                      Saving…
                    </>
                  ) : savedClassId === classId ? (
                    <>
                      <i className="bx bx-check text-lg" aria-hidden="true" />
                      Saved
                    </>
                  ) : (
                    <>
                      <i className="bx bx-save text-lg" aria-hidden="true" />
                      Save courses
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}