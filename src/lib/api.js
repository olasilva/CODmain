// src/lib/api.js
import { API_URL } from "./config";

const STORAGE_KEY = "cod-academy-store";
const NEWS_ENGAGEMENT_KEY = "cod-news-engagement";

// ============ STORAGE HELPERS ============

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {
      users: [],
      applications: [],
      payments: [],
      messages: [],
      subscribers: [],
    };
  } catch {
    return {
      users: [],
      applications: [],
      payments: [],
      messages: [],
      subscribers: [],
    };
  }
}

function writeStore(store) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function readNewsEngagement() {
  try {
    return JSON.parse(localStorage.getItem(NEWS_ENGAGEMENT_KEY)) || {};
  } catch {
    return {};
  }
}

function writeNewsEngagement(engagement) {
  localStorage.setItem(NEWS_ENGAGEMENT_KEY, JSON.stringify(engagement));
}

// ============ ROLE HELPERS ============

const ROLES = ["admin", "staff", "student"];

function inferRoleFromUrl() {
  if (typeof window === "undefined") return "student";
  const path = window.location.pathname;
  if (path.startsWith("/admin")) return "admin";
  if (path.startsWith("/staff")) return "staff";
  if (path.startsWith("/student")) return "student";
  return localStorage.getItem("cod-active-role") || "student";
}

function inferRoleFromPath(path) {
  if (!path) return null;
  if (path.startsWith("/admin")) return "admin";
  if (path.startsWith("/auth/staff")) return "admin";
  if (path.startsWith("/staff")) return "staff";
  if (path.startsWith("/student")) return "student";
  return null;
}

export function getActiveRole() {
  return localStorage.getItem("cod-active-role") || "student";
}

export function setActiveRole(role) {
  if (ROLES.includes(role)) {
    localStorage.setItem("cod-active-role", role);
  }
}

function pickToken(role) {
  if (role) return localStorage.getItem(`cod-${role}-token`);
  const order = [getActiveRole(), ...ROLES];
  for (const r of order) {
    const t = localStorage.getItem(`cod-${r}-token`);
    if (t) return t;
  }
  return null;
}

// ============ TOKEN MANAGEMENT ============

export function getToken(role) {
  const r = role || inferRoleFromUrl();
  return localStorage.getItem(`cod-${r}-token`);
}

export function setToken(token, role) {
  const r = role || inferRoleFromUrl();
  if (token) {
    localStorage.setItem(`cod-${r}-token`, token);
  } else {
    localStorage.removeItem(`cod-${r}-token`);
  }
}

export function getSession(role) {
  const r = role || inferRoleFromUrl();
  try {
    return JSON.parse(localStorage.getItem(`cod-${r}-session`));
  } catch {
    return null;
  }
}

export function setSession(user, role) {
  if (!user) return;
  const r = role || user.role || inferRoleFromUrl();
  localStorage.setItem(`cod-${r}-session`, JSON.stringify(user));
  setActiveRole(r);
}

export function isLoggedIn(role) {
  const r = role || inferRoleFromUrl();
  return (
    !!localStorage.getItem(`cod-${r}-token`) &&
    !!localStorage.getItem(`cod-${r}-session`)
  );
}

export function logoutUser(role) {
  const r = role || inferRoleFromUrl();
  localStorage.removeItem(`cod-${r}-token`);
  localStorage.removeItem(`cod-${r}-session`);

  const anyLoggedIn = ROLES.some((x) =>
    localStorage.getItem(`cod-${x}-token`)
  );
  if (!anyLoggedIn) {
    localStorage.removeItem("cod-active-role");
  }
}

export function decodeJwt(token) {
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch {
    return null;
  }
}

// ============ API REQUEST HELPER ============

async function request(path, options = {}) {
  const role = inferRoleFromPath(path);
  const token = pickToken(role);

  const headers = {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  console.log(
    `🔵 API Request [${role || "any"}]: ${options.method || "GET"} ${API_URL}${path}`
  );

  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(data.error || data.message || "Request failed");
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (error) {
    console.error("❌ API Request failed:", error);
    throw error;
  }
}

// ============ ID GENERATOR ============

function id(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ============ AUTHENTICATION ============

export async function registerUser(user) {
  const data = await request("/auth/register", {
    method: "POST",
    body: JSON.stringify(user),
  });

  if (data?.token && data?.user) {
    const role = data.user.role || "student";
    localStorage.setItem(`cod-${role}-token`, data.token);
    localStorage.setItem(`cod-${role}-session`, JSON.stringify(data.user));
    localStorage.setItem("cod-active-role", role);
    console.log(
      `✅ Registered and logged in as ${role}:`,
      data.user.username || data.user.fullName || data.user.email
    );
  }

  return data;
}

export async function loginUser(credentials) {
  const data = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  if (data.token && data.user) {
    const role = data.user.role || "student";
    localStorage.setItem(`cod-${role}-token`, data.token);
    localStorage.setItem(`cod-${role}-session`, JSON.stringify(data.user));
    localStorage.setItem("cod-active-role", role);
    console.log(
      `✅ Logged in as ${role}:`,
      data.user.username || data.user.email
    );
  }

  return data;
}

export async function googleLogin({ token, role }) {
  const data = await request("/auth/google", {
    method: "POST",
    body: JSON.stringify({ token, role }),
  });

  if (data.token && data.user) {
    const r = data.user.role || "student";
    localStorage.setItem(`cod-${r}-token`, data.token);
    localStorage.setItem(`cod-${r}-session`, JSON.stringify(data.user));
    localStorage.setItem("cod-active-role", r);
  }

  return data;
}

export function setSessionFromToken(token) {
  const payload = decodeJwt(token);
  if (!payload) return null;
  const role = payload.role || "student";
  localStorage.setItem(`cod-${role}-token`, token);
  localStorage.setItem("cod-active-role", role);
  return payload;
}

export async function getCurrentUser() {
  return request("/auth/profile");
}

export async function updateProfile(data) {
  const result = await request("/auth/profile", {
    method: "PUT",
    body: JSON.stringify(data),
  });

  if (result.user) {
    const role = result.user.role || inferRoleFromUrl();
    const existing = getSession(role);
    if (existing) {
      setSession({ ...existing, ...result.user }, role);
    }
  }

  return result;
}

export async function changePassword(data) {
  return request("/auth/change-password", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function requestPasswordReset(email, redirectUrl) {
  return request("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email, redirectUrl }),
  });
}

export async function resetPassword({ token, password }) {
  return request("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
}

// ============ STUDENT PROFILE ============

export async function getStudentProfile() {
  return request("/student/profile");
}

export async function requestStudentIdCard() {
  return request("/student/id-card-requests", {
    method: "POST",
  });
}

export async function updateStudentProfile(data) {
  return request("/student/profile", {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

// ============ STUDENT — MY PROGRAMME & CLASSES ============

export async function getMyProgramme() {
  return request("/student/my-programme");
}

export async function getMyEnrolledClasses() {
  return request("/student/my-classes");
}

// ============ STUDENT COURSES (legacy) ============

export async function getStudentCourses() {
  return request("/student/courses");
}

export async function getCourseDetails(courseId) {
  return request(`/student/courses/${courseId}`);
}

export async function getEnrollments() {
  return request("/student/enrollments");
}

export async function getCourseMaterials(classId) {
  return request(`/materials/${classId}`);
}

export async function getCourseAssignments(courseId) {
  return request(`/student/courses/${courseId}/assignments`);
}

// ============ ADMISSIONS ============

export async function startAdmission(data) {
  return request("/admissions/start", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getAdmissionStatus() {
  return request("/admissions/status");
}

export async function submitDocuments(admissionId, documents) {
  return request(`/admissions/${admissionId}/documents`, {
    method: "POST",
    body: JSON.stringify({ documents }),
  });
}

export async function getApplications() {
  return request("/admissions");
}

export async function createApplication(application) {
  return startAdmission(application);
}

export async function getAdminAdmissions(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return request(`/admin/admissions${qs ? `?${qs}` : ""}`);
}

export async function updateAdminAdmissionStatus(admissionId, status, loginUrl) {
  return request(`/admin/admissions/${encodeURIComponent(admissionId)}/status`, {
    method: "PUT",
    body: JSON.stringify({ status, ...(loginUrl && { loginUrl }) }),
  });
}

// ============ PROGRAMMES ============

export async function getProgrammes() {
  return request("/admissions/programmes");
}

export async function getProgrammeById(programmeId) {
  return request(`/admissions/programmes/${programmeId}`);
}

// ============ PAYMENTS ============

export async function initializePayment(paymentData) {
  return request("/payments/initialize", {
    method: "POST",
    body: JSON.stringify(paymentData),
  });
}

export async function verifyPayment(reference) {
  return request(`/payments/verify?reference=${encodeURIComponent(reference)}`);
}

export async function getPaymentHistory() {
  return request("/payments/history");
}

export async function getInvoices() {
  return request("/payments/invoices");
}

export async function recordPayment(payment) {
  return initializePayment(payment);
}

// Bank transfer — student submits proof of payment
export async function submitBankTransfer(payload) {
  return request("/payments/bank-transfer", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Bank details for the school's manual transfer account
export async function getBankDetails() {
  return request("/payments/bank-details");
}

// ============ NEWS / BLOG (public) ============

export async function getNews() {
  return request("/news");
}

export async function getNewsPost(slug) {
  return request(`/news/${slug}`);
}

export function getNewsEngagement(slug, post = {}) {
  const allEngagement = readNewsEngagement();
  const saved = allEngagement[slug] || {};
  const comments = Array.isArray(saved.comments)
    ? saved.comments
    : Array.isArray(post.comments)
      ? post.comments
      : [];

  return {
    liked: saved.liked === true,
    likes: Number(saved.likes ?? post.like_count ?? post.likes ?? 0),
    shares: Number(saved.shares ?? post.share_count ?? post.shares ?? 0),
    comments,
  };
}

export function toggleNewsLike(slug, post = {}) {
  const allEngagement = readNewsEngagement();
  const current = getNewsEngagement(slug, post);
  const liked = !current.liked;
  const next = {
    ...current,
    liked,
    likes: Math.max(0, current.likes + (liked ? 1 : -1)),
  };

  allEngagement[slug] = next;
  writeNewsEngagement(allEngagement);
  return next;
}

export function addNewsComment(slug, comment, post = {}) {
  const name = String(comment?.name || "").trim();
  const text = String(comment?.text || "").trim();
  if (!name || !text) {
    throw new Error("Please provide your name and a comment.");
  }

  const allEngagement = readNewsEngagement();
  const current = getNewsEngagement(slug, post);
  const next = {
    ...current,
    comments: [
      ...current.comments,
      {
        id: id("comment"),
        name: name.slice(0, 80),
        text: text.slice(0, 1000),
        created_at: new Date().toISOString(),
      },
    ],
  };

  allEngagement[slug] = next;
  writeNewsEngagement(allEngagement);
  return next;
}

export function recordNewsShare(slug, post = {}) {
  const allEngagement = readNewsEngagement();
  const current = getNewsEngagement(slug, post);
  const next = { ...current, shares: current.shares + 1 };
  allEngagement[slug] = next;
  writeNewsEngagement(allEngagement);
  return next;
}

// ============ CONTACT & NEWSLETTER (public) ============

export async function submitContactMessage(message) {
  return request("/contact", {
    method: "POST",
    body: JSON.stringify(message),
  });
}

export async function subscribeToNewsletter(email) {
  return request("/newsletter", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

// ============ ADMIN — CONTACT INBOX ============

export async function getContactMessages(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return request(`/admin/contact-messages${qs ? "?" + qs : ""}`);
}

export async function markContactMessageRead(id) {
  return request(`/admin/contact-messages/${id}/read`, {
    method: "PUT",
  });
}

export async function replyToContactMessage(id, replyText) {
  return request(`/admin/contact-messages/${id}/reply`, {
    method: "POST",
    body: JSON.stringify({ replyText }),
  });
}

export async function deleteContactMessage(id) {
  return request(`/admin/contact-messages/${id}`, {
    method: "DELETE",
  });
}

// ============ ADMIN — DASHBOARD ============

export async function getAdminStats() {
  return request("/admin/stats");
}

// ============ ADMIN — STUDENTS ============

export async function getStudents(params = {}) {
  const query = new URLSearchParams(params).toString();
  return request(`/admin/students${query ? `?${query}` : ""}`);
}

export async function getAdminStudents(params = {}) {
  return getStudents(params);
}

export async function getStudentById(studentId) {
  return request(`/admin/students/${studentId}`);
}

export async function getAdminStudent(studentId) {
  return getStudentById(studentId);
}

export async function updateStudent(studentId, data) {
  return request(`/admin/students/${studentId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function updateStudentId(studentId, studentIdNumber) {
  return request(`/admin/students/${encodeURIComponent(studentId)}/student-id`, {
    method: "PUT",
    body: JSON.stringify({ studentId: studentIdNumber }),
  });
}

export async function getStudentIdCardRequests(studentId) {
  return request(
    `/admin/students/${encodeURIComponent(studentId)}/id-card-requests`
  );
}

export async function approveStudentIdCardRequest(studentId, requestId, studentType) {
  return request(
    `/admin/students/${encodeURIComponent(studentId)}/id-card-requests/${encodeURIComponent(requestId)}/approve`,
    {
      method: "POST",
      body: JSON.stringify({ studentType }),
    }
  );
}

export async function updateAdminStudent(studentId, data) {
  return updateStudent(studentId, data);
}

export async function deleteStudent(studentId) {
  return request(`/admin/students/${studentId}`, {
    method: "DELETE",
  });
}

export async function deleteAdminStudent(studentId) {
  return deleteStudent(studentId);
}

// ============ ADMIN — PROGRAMMES ============

export async function getAdminProgrammes() {
  return request("/admin/programmes");
}

export async function createAdminProgramme(data) {
  return request("/admin/programmes", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateAdminProgramme(id, data) {
  return request(`/admin/programmes/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteAdminProgramme(id) {
  return request(`/admin/programmes/${id}`, {
    method: "DELETE",
  });
}

// ============ ADMIN — CLASSES & TRACKS ============

export async function getAdminClasses() {
  return request("/admin/classes");
}

export async function getAdminTracks() {
  return request("/admin/tracks");
}

// ============ ADMIN — STAFF ============

export async function createStaffAccount(data) {
  return request("/auth/staff", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getAdminStaff(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return request(`/admin/staff${qs ? "?" + qs : ""}`);
}

export async function getStaffClasses(staffId) {
  return request(`/admin/staff/${staffId}/classes`);
}

export async function assignStaffToClasses(staffId, classIds) {
  return request(`/admin/staff/${staffId}/assign`, {
    method: "POST",
    body: JSON.stringify({ classIds }),
  });
}

// ============ ADMIN — STAFF DETAILS ============

export async function getStaffDetails(staffId) {
  return request(`/admin/staff/${staffId}`);
}

export async function updateStaffAccount(staffId, data) {
  return request(`/admin/staff/${staffId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteStaffAccount(staffId) {
  return request(`/admin/staff/${staffId}`, {
    method: "DELETE",
  });
}

export async function getStaffPassword(staffId) {
  return request(`/admin/staff/${staffId}/password`);
}

export async function resetStaffPassword(staffId, options = {}) {
  return request(`/admin/staff/${staffId}/reset-password`, {
    method: "POST",
    body: JSON.stringify(options),
  });
}

// ============ ADMIN — PAYMENTS ============

export async function getAdminPayments(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return request(`/admin/payments${qs ? "?" + qs : ""}`);
}

export async function approveBankTransfer(paymentId, approvalDetails = {}) {
  return request(`/admin/payments/${encodeURIComponent(paymentId)}/approve`, {
    method: "POST",
    body: JSON.stringify(approvalDetails),
  });
}

// ============ ADMIN — academy SESSIONS & TERMS ============

export async function getAdminSessions() {
  return request("/admin/sessions");
}

export async function createacademySession({ name, startDate, endDate, terms }) {
  return request("/admin/sessions", {
    method: "POST",
    body: JSON.stringify({ name, startDate, endDate, terms }),
  });
}

export async function setCurrentTerm(sessionId, termNumber) {
  return request("/admin/terms/current", {
    method: "POST",
    body: JSON.stringify({ sessionId, termNumber }),
  });
}

// ============ ADMIN — PROMOTION (Option A: cohort-wide) ============

export async function getPromotionPreview({ sessionId, term }) {
  const qs = new URLSearchParams({ sessionId, term: String(term) }).toString();
  return request(`/admin/promotions/preview?${qs}`);
}

export async function promoteCohort({ sessionId, term }) {
  return request(
    `/admin/sessions/${encodeURIComponent(sessionId)}/terms/${encodeURIComponent(term)}/promote`,
    { method: "POST" }
  );
}

// ============ ADMIN — REPORTS (session/term scoped) ============

export async function getAdminReports({ sessionId, term } = {}) {
  const params = new URLSearchParams();
  if (sessionId) params.set("sessionId", sessionId);
  if (term) params.set("term", String(term));
  const qs = params.toString();
  return request(`/admin/reports${qs ? `?${qs}` : ""}`);
}

// ============ ADMIN — REPORT CARDS ============

export async function getStudentReportCards(studentId) {
  return request(`/admin/students/${studentId}/report-cards`);
}

export async function getReportCard(studentId, session, term) {
  return request(
    `/admin/students/${studentId}/report-cards/${encodeURIComponent(session)}/${encodeURIComponent(term)}`
  );
}

export async function saveReportCard(studentId, data) {
  return request(`/admin/students/${studentId}/report-cards`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function publishReportCard(studentId, data) {
  return request(`/admin/students/${studentId}/report-cards/publish`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function unpublishReportCard(studentId, data) {
  return request(`/admin/students/${studentId}/report-cards/unpublish`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ============ ADMIN — NEWS / BLOG ============

export async function getAdminNews() {
  return request("/admin/news");
}

export async function createAdminNews(data) {
  return request("/admin/news", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateAdminNews(id, data) {
  return request(`/admin/news/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteAdminNews(id) {
  return request(`/admin/news/${id}`, {
    method: "DELETE",
  });
}

export async function uploadBlogCover(file) {
  const token = localStorage.getItem("cod-admin-token");
  const fd = new FormData();
  fd.append("file", file);

  const res = await fetch(`${API_URL}/upload/blog-cover`, {
    method: "POST",
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: fd,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || data.details || "Upload failed");
  }
  return data.url;
}

// ============ STAFF DASHBOARD ============

export async function getStaffMe() {
  return request("/staff/me");
}

export async function getStaffDashboardStats() {
  return request("/staff/stats");
}

export async function getStaffStudents(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return request(`/staff/students${qs ? "?" + qs : ""}`);
}

export async function getStaffStudentDetails(id) {
  return request(`/staff/students/${id}`);
}

export async function submitStudentScores(studentId, data) {
  return request(`/staff/students/${studentId}/scores`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function saveStaffReportCard(studentId, data) {
  return request(`/staff/students/${studentId}/report-cards`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function submitStudentResults(studentId, data) {
  return request(`/staff/students/${studentId}/submit-results`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getStaffAssignments() {
  return request("/staff/assignments");
}

export async function getStaffClassCourses(classId) {
  return request(`/staff/classes/${classId}/courses`);
}

export async function updateStaffClassCourses(classId, courses) {
  return request(`/staff/classes/${classId}/courses`, {
    method: "PUT",
    body: JSON.stringify({ courses, courseIds: courses }),
  });
}

export async function createStaffAssignment(data) {
  return request("/staff/assignments", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getStaffSubmissions(assignmentId) {
  return request(`/staff/submissions/${assignmentId}`);
}

export async function getStaffInbox() {
  return request("/staff/inbox");
}

export async function getStaffConversation(studentId) {
  return request(`/staff/messages/${studentId}`);
}

export async function sendStaffMessage(data) {
  return request("/staff/messages", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ============ STAFF — ATTENDANCE ============

export async function getAttendanceStudents(date) {
  const qs = date ? `?date=${date}` : "";
  return request(`/staff/attendance/students${qs}`);
}

export async function markStaffAttendance(date, records) {
  return request("/staff/attendance", {
    method: "POST",
    body: JSON.stringify({ date, records }),
  });
}

export async function getAttendanceHistory(days = 30) {
  return request(`/staff/attendance/history?days=${days}`);
}

// ============ ONLINE SESSIONS (STAFF, legacy) ============

export async function createOnlineSession(data) {
  return request("/staff/sessions", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getStaffOnlineSessions() {
  return request("/staff/sessions");
}

export async function updateOnlineSession(id, data) {
  return request(`/staff/sessions/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteOnlineSession(id) {
  return request(`/staff/sessions/${id}`, {
    method: "DELETE",
  });
}

// ============ ONLINE SESSIONS (STUDENT, legacy) ============

export async function getStudentOnlineSessions() {
  return request("/student/sessions");
}

// ============ NOTIFICATIONS ============

export async function getNotifications() {
  return request("/student/notifications");
}

export async function markNotificationRead(notificationId) {
  return request(`/student/notifications/${notificationId}/read`, {
    method: "PUT",
  });
}

export async function markAllNotificationsRead() {
  return request("/student/notifications/read-all", {
    method: "PUT",
  });
}

// ============ ASSIGNMENTS ============

export async function getAssignments() {
  return request("/student/assignments");
}

export async function getAssignmentDetails(assignmentId) {
  return request(`/student/assignments/${assignmentId}`);
}

export async function submitAssignment(assignmentId, data) {
  return request(`/student/assignments/${assignmentId}/submit`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ============ CLASSES ============

export async function getClasses() {
  return request("/student/classes");
}

export async function getClassDetails(classId) {
  return request(`/student/classes/${classId}`);
}

// ============ RESULTS ============

export async function getResults() {
  return request("/student/results");
}

export async function getResultDetails(resultId) {
  return request(`/student/results/${resultId}`);
}

// ============ STUDENT — FEES ============

export async function getMyFees() {
  return request("/student/fees");
}

// ============ STUDENT — ATTENDANCE ============

export async function getMyAttendance(days = 30) {
  return request(`/student/attendance?days=${days}`);
}

// ============ SETTINGS ============

export async function getSettings() {
  return request("/student/settings");
}

export async function updateSettings(data) {
  return request("/student/settings", {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

// ============ COURSE MATERIALS ============

export async function getMaterials(classId) {
  return request(`/materials/${classId}`);
}

export async function getMaterial(classId, materialId) {
  return request(`/materials/${classId}/${materialId}`);
}

// ============ MESSAGES ============

export async function getMessages() {
  return request("/student/messages");
}

export async function sendMessage(data) {
  return request("/student/messages", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function markMessageRead(messageId) {
  return request(`/student/messages/${messageId}/read`, {
    method: "PUT",
  });
}

export async function getUnreadMessageCount() {
  return request("/student/messages/unread-count");
}

// Student — submit own attendance
export async function submitMyAttendance(data) {
  return request("/student/attendance", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// Staff — view student submissions
export async function getAttendanceSubmissions(date) {
  const qs = date ? `?date=${date}` : "";
  return request(`/staff/attendance/submissions${qs}`);
}

// ============ STUDENT — TEACHERS / DIRECTORY / PAYMENT CONTEXT ============

export async function getMyTeachers() {
  return request("/student/teachers");
}

export async function getStaffDirectory(query = "") {
  const qs = query ? `?q=${encodeURIComponent(query)}` : "";
  return request(`/student/staff-directory${qs}`);
}

export async function getConversationWithTeacher(teacherUserId) {
  return request(`/student/messages/${teacherUserId}`);
}

export async function getPaymentContext() {
  return request("/student/payment-context");
}

export async function approveStaffAttendance(attendanceId, approval) {
  return request(`/staff/attendance/${attendanceId}/approve`, {
    method: "POST",
    body: JSON.stringify({ approval }),
  });
}

export async function bulkApproveStaffAttendance(ids, approval) {
  return request("/staff/attendance/bulk-approve", {
    method: "POST",
    body: JSON.stringify({ ids, approval }),
  });
}

export async function sendMessageToTeacher(teacherUserId, body) {
  return request("/student/messages", {
    method: "POST",
    body: JSON.stringify({ teacherUserId, body }),
  });
}

// ============ CLASS SESSIONS ============

export async function getStaffSessions() {
  return request("/staff/sessions");
}

export async function startStaffSession(data) {
  return request("/staff/sessions/start", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function endStaffSession(sessionId, data = {}) {
  return request(`/staff/sessions/${sessionId}/end`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getStudentSessions() {
  return request("/student/sessions");
}

// ============ EXPORT DEFAULTS ============

export default {
  // Auth
  registerUser,
  loginUser,
  googleLogin,
  logoutUser,
  getSession,
  getToken,
  setToken,
  setSession,
  setSessionFromToken,
  getActiveRole,
  setActiveRole,
  decodeJwt,
  isLoggedIn,
  getCurrentUser,
  updateProfile,
  changePassword,
  requestPasswordReset,
  resetPassword,

  // Student Profile
  getStudentProfile,
  requestStudentIdCard,
  updateStudentProfile,

  // Student — my programme & classes
  getMyProgramme,
  getMyEnrolledClasses,

  // Student Courses (legacy)
  getStudentCourses,
  getCourseDetails,
  getEnrollments,
  getCourseMaterials,
  getCourseAssignments,

  // Admissions
  startAdmission,
  getAdmissionStatus,
  submitDocuments,
  getApplications,
  createApplication,
  getAdminAdmissions,
  updateAdminAdmissionStatus,

  // Programmes
  getProgrammes,
  getProgrammeById,

  // Payments
  initializePayment,
  verifyPayment,
  getPaymentHistory,
  getInvoices,
  recordPayment,
  submitBankTransfer,
  getBankDetails,

  // News (public)
  getNews,
  getNewsPost,
  getNewsEngagement,
  toggleNewsLike,
  addNewsComment,
  recordNewsShare,

  // Contact & Newsletter (public)
  submitContactMessage,
  subscribeToNewsletter,

  // Admin — contact inbox
  getContactMessages,
  markContactMessageRead,
  replyToContactMessage,
  deleteContactMessage,

  // Admin — dashboard
  getAdminStats,

  // Admin — students
  getStudents,
  getAdminStudents,
  getStudentById,
  getAdminStudent,
  updateStudent,
  updateStudentId,
  getStudentIdCardRequests,
  approveStudentIdCardRequest,
  updateAdminStudent,
  deleteStudent,
  deleteAdminStudent,

  // Admin — programmes
  getAdminProgrammes,
  createAdminProgramme,
  updateAdminProgramme,
  deleteAdminProgramme,

  // Admin — classes & tracks
  getAdminClasses,
  getAdminTracks,

  // Admin — staff
  createStaffAccount,
  getAdminStaff,
  getStaffClasses,
  assignStaffToClasses,

  // Admin — staff details
  getStaffDetails,
  updateStaffAccount,
  deleteStaffAccount,
  getStaffPassword,
  resetStaffPassword,

  // Admin — payments
  getAdminPayments,
  approveBankTransfer,

  // Admin — academy sessions & terms
  getAdminSessions,
  createacademySession,
  setCurrentTerm,

  // Admin — promotion (Option A)
  getPromotionPreview,
  promoteCohort,

  // Admin — reports (session/term scoped)
  getAdminReports,

  // Admin — report cards
  getStudentReportCards,
  getReportCard,
  saveReportCard,
  publishReportCard,
  unpublishReportCard,

  // Admin — news / blog
  getAdminNews,
  createAdminNews,
  updateAdminNews,
  deleteAdminNews,
  uploadBlogCover,

  // Staff Dashboard
  getStaffMe,
  getStaffDashboardStats,
  getStaffStudents,
  getStaffStudentDetails,
  submitStudentScores,
  saveStaffReportCard,
  submitStudentResults,
  getStaffAssignments,
  getStaffClassCourses,
  updateStaffClassCourses,
  createStaffAssignment,
  getStaffSubmissions,
  getStaffInbox,
  getStaffConversation,
  sendStaffMessage,

  // Staff — Attendance
  getAttendanceStudents,
  markStaffAttendance,
  getAttendanceHistory,
  getAttendanceSubmissions,
  approveStaffAttendance,
  bulkApproveStaffAttendance,

  // Online Sessions (Staff) — legacy
  createOnlineSession,
  getStaffOnlineSessions,
  updateOnlineSession,
  deleteOnlineSession,

  // Online Sessions (Student) — legacy
  getStudentOnlineSessions,

  // Class sessions
  getStaffSessions,
  startStaffSession,
  endStaffSession,
  getStudentSessions,

  // Notifications
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,

  // Assignments
  getAssignments,
  getAssignmentDetails,
  submitAssignment,

  // Classes
  getClasses,
  getClassDetails,

  // Results
  getResults,
  getResultDetails,

  // Student — Fees
  getMyFees,

  // Student — Attendance
  getMyAttendance,
  submitMyAttendance,

  // Settings
  getSettings,
  updateSettings,

  // Materials
  getMaterials,
  getMaterial,

  // Messages
  getMessages,
  sendMessage,
  markMessageRead,
  getUnreadMessageCount,

  // Student — Teachers, Directory & Payment Context
  getMyTeachers,
  getStaffDirectory,
  getConversationWithTeacher,
  getPaymentContext,
  sendMessageToTeacher,
};