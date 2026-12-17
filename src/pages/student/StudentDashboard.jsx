// src/pages/student/StudentDashboard.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import ProgrammeCard from '../../components/ProgrammeCard';
import FeesCard from '../../components/FeesCard';
import AttendanceCard from '../../components/AttendanceCard';
import {
  getSession,
  isLoggedIn,
  getStudentProfile,
  getResults,
  requestStudentIdCard,
} from '../../lib/api';

export default function StudentDashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [idCardStatus, setIdCardStatus] = useState('none');
  const [idCardError, setIdCardError] = useState('');
  const [requestingIdCard, setRequestingIdCard] = useState(false);
  const [publishedResults, setPublishedResults] = useState([]);

  useEffect(() => {
    if (!isLoggedIn('student') || !getSession('student')) {
      navigate('/login');
      return;
    }

    const session = getSession('student');
    if (session) {
      setUser(session);
      setIdCardStatus(
        session.id_card_request?.status ||
          session.idCardRequest?.status ||
          session.id_card_request_status ||
          'none'
      );
    }

    (async () => {
      try {
        const [profileRes, resultsRes] = await Promise.allSettled([
          getStudentProfile(),
          getResults(),
        ]);

        if (profileRes.status === 'fulfilled' && profileRes.value) {
          const profile = profileRes.value;
          const profileData = profile.student || profile.profile || profile;
          setUser((prev) => ({ ...(prev || {}), ...profileData }));
          setIdCardStatus(
            profile.id_card_request?.status ||
              profile.idCardRequest?.status ||
              profile.id_card_request_status ||
              profileData.id_card_request?.status ||
              profileData.idCardRequest?.status ||
              profileData.id_card_request_status ||
              'none'
          );
        }

        if (resultsRes.status === 'fulfilled') {
          const list = Array.isArray(resultsRes.value?.results)
            ? resultsRes.value.results
            : [];
          setPublishedResults(list);
        }
      } catch (e) {
        console.warn('Could not load profile:', e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [navigate]);

  const handleRequestIdCard = async () => {
    setRequestingIdCard(true);
    setIdCardError('');
    try {
      const result = await requestStudentIdCard();
      setIdCardStatus(
        result?.request?.status || result?.status || 'pending'
      );
    } catch (requestError) {
      setIdCardError(requestError.message || 'Could not submit your ID-card request.');
    } finally {
      setRequestingIdCard(false);
    }
  };

  const studentIdNumber = user?.student_id || user?.student?.student_id;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1A73E8] mx-auto" />
          <p className="mt-4 text-black/50 font-ebrima">
            Loading your dashboard…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* ─── Welcome ─── */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 mb-4 animate-fadeUp">
        <h1 className="text-2xl sm:text-3xl lg:text-[36px] font-bold text-black font-ebrima leading-tight">
          Welcome back, {user?.fullName || user?.full_name || 'Student'}!
        </h1>
        <p className="text-sm sm:text-base text-black/60 font-ebrima pt-2">
          Here's an overview of your programme, fees, and attendance.
        </p>

        {error && (
          <div className="mt-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        )}
      </div>

      {/* ─── Programme + Fees ─── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <ProgrammeCard />
        <FeesCard />
      </div>

      <section className="mb-4 rounded-2xl border border-black/10 bg-white p-6 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FD] text-[#1A73E8]">
              <i className="bx bx-id-card text-2xl" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-black/45">Student identification</p>
              <h2 className="mt-1 text-lg font-bold text-black font-ebrima">Student ID</h2>
              <p className="mt-1 font-mono text-sm font-bold text-[#1A73E8]">
                {studentIdNumber || 'Not assigned yet'}
              </p>
              <p className="mt-2 text-sm text-black/55">
                {idCardStatus === 'pending'
                  ? 'Your ID-card request is waiting for admin review.'
                  : idCardStatus === 'approved'
                  ? 'Your ID-card request has been approved.'
                  : 'Submit a request to have your student ID card generated.'}
              </p>
            </div>
          </div>
          {idCardStatus !== 'pending' && idCardStatus !== 'approved' && (
            <button
              type="button"
              onClick={handleRequestIdCard}
              disabled={requestingIdCard}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 text-sm font-bold text-white transition hover:bg-[#0F4082] disabled:opacity-60"
            >
              <i className={`bx ${requestingIdCard ? 'bx-loader-alt animate-spin' : 'bx-send'} text-lg`} aria-hidden="true" />
              {requestingIdCard ? 'Submitting…' : 'Apply for ID card'}
            </button>
          )}
        </div>
        {idCardError && (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
            {idCardError}
          </p>
        )}
      </section>

      {/* ─── Term Results ─── */}
      <section className="mb-4 rounded-2xl border border-black/10 bg-white p-6 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF2FD] text-[#1A73E8]">
              <i className="bx bx-award text-2xl" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-black/45">
                Academic performance
              </p>
              <h2 className="mt-1 text-lg font-bold text-black font-ebrima">
                Term Results
              </h2>
              {publishedResults.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {publishedResults.map((card) => (
                    <button
                      key={card.id || `${card.session}-${card.term}`}
                      type="button"
                      onClick={() =>
                        navigate(
                          `/student/results?session=${encodeURIComponent(
                            card.session || ''
                          )}&term=${encodeURIComponent(card.term || '')}`
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-[#F5F9FF] px-3 py-1 text-xs font-bold text-[#1A73E8] hover:bg-blue-100 transition"
                    >
                      <span>
                        {card.term} ({card.session})
                      </span>
                      {card.overall_percentage != null && (
                        <span className="rounded-full bg-[#1A73E8] px-2 py-0.5 text-[10px] text-white">
                          {card.overall_percentage}% · {card.overall_grade || '—'}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-sm text-black/55">
                  Your term report cards will appear here once sent by the school administration.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/student/results')}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#1A73E8] px-5 text-sm font-bold text-[#1A73E8] transition hover:bg-blue-50"
          >
            View Results
            <i className="bx bx-right-arrow-alt text-lg" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* ─── Attendance + Learn More ─── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <AttendanceCard />

        <button
          onClick={() => navigate('/student/learn-more')}
          className="text-left bg-white rounded-2xl border border-black/10 p-6 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 flex flex-col"
        >
          <div className="flex items-center gap-3 mb-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#1A73E8] to-[#FF2E96] text-white shadow-md shrink-0">
              <i className="bx bx-book-reader text-2xl" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#FF2E96]">
                Self-learning
              </p>
              <h2 className="text-lg font-bold text-black font-ebrima leading-tight">
                Learn More
              </h2>
            </div>
          </div>

          <p className="text-sm text-black/55 leading-relaxed flex-1 mb-5">
            Free video lessons curated for your track — from trusted teachers
            on YouTube.
          </p>

          <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1A73E8]">
            Start learning
            <i className="bx bx-right-arrow-alt text-lg" aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* ─── Explore Programmes CTA ─── */}
      <div className="bg-gradient-to-r from-[#1A73E8] to-[#FF2E96] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-white font-ebrima mb-1.5">
            Explore Programmes
          </h2>
          <p className="text-white/85 text-sm font-ebrima">
            Browse our full catalogue of classes and instruments.
          </p>
        </div>
        <button
          onClick={() => navigate('/programmes')}
          className="self-start sm:self-auto shrink-0 px-6 py-2.5 bg-white rounded-full text-[#1A73E8] font-bold text-sm font-ebrima hover:shadow-lg transition-shadow"
        >
          View Programmes
        </button>
      </div>
    </div>
  );
}