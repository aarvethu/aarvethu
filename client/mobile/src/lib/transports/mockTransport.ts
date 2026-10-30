import {state} from '@mobile/data';
import {courseDisplayName} from '@mobile/lib/course-taxonomy';
import type {RequestOptions, Transport} from '../request';
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const body = (options?: RequestOptions): Record<string, unknown> => typeof options?.body === 'string' && options.body ? JSON.parse(options.body) as Record<string, unknown> : {};
/** Minimal path/query parser. React Native's built-in `URL` does not implement
 * `pathname`/`searchParams` (accessing them throws "not implemented"), so the
 * sandbox parses the mock path itself instead of the global URL. */
const parsePath = (path: string): {p: string; param: (key: string) => string | null} => {
  const q = path.indexOf('?');
  const p = q === -1 ? path : path.slice(0, q);
  const query = q === -1 ? '' : path.slice(q + 1);
  const map = new Map<string, string>();
  if (query) {for (const pair of query.split('&')) {if (!pair) continue; const eq = pair.indexOf('='); const k = eq === -1 ? pair : pair.slice(0, eq); const v = eq === -1 ? '' : pair.slice(eq + 1); map.set(decodeURIComponent(k), decodeURIComponent(v));}}
  return {p, param: (key: string) => (map.has(key) ? map.get(key) as string : null)};
};
export const mockTransport: Transport = async <T>(path: string, options?: RequestOptions) => { await pause(path.includes('/payments') || path.includes('/topup') ? 900 : 450); const method = (options?.method || 'GET').toUpperCase(); const {p, param} = parsePath(path);
  if (state.expireOnce && !p.startsWith('/auth/')) {state.expireOnce = false; throw Object.assign(new Error('Session expired'), {status: 401});}
  if (p === '/auth/email/otp/request' && method === 'POST') {const input = body(options); if (!/^[^@]+@[^@]+\.[^@]+$/.test(String(input.email || ''))) {throw Object.assign(new Error('Enter a valid email address'), {status: 400});} return {status: 'sent'} as T;}
  if (p === '/auth/email/otp/verify' && method === 'POST') {const input = body(options); if (input.otp !== '123456') {throw Object.assign(new Error('Invalid OTP'), {status: 401});} const email = String(input.email || 'student@aarvethu.local'); state.user = {id: state.user?.id || 'student-1', name: state.user?.name || 'Aarvethu Student', mobile: state.user?.mobile || '', email, role: 'student', suspended: false, created_at: new Date().toISOString(), needs_mobile_verification: !state.user?.mobile}; return {user: state.user, access_token: 'mock-access-token', refresh_token: 'mock-refresh-token'} as T;}
  if (p === '/auth/google/mint' && method === 'POST') {const input = body(options); if (!String(input.idToken || '')) {throw Object.assign(new Error('missing Google credential'), {status: 400});} const email = String(input.email || 'student@aarvethu.local'); state.user = {id: state.user?.id || 'student-1', name: state.user?.name || 'Aarvethu Student', mobile: state.user?.mobile || '', email, role: 'student', suspended: false, created_at: new Date().toISOString(), needs_mobile_verification: !state.user?.mobile}; return {user: state.user, access_token: 'mock-access-token', refresh_token: 'mock-refresh-token'} as T;}
  if (p === '/auth/student/mobile/request' && method === 'POST') {const input = body(options); if (!/^[6-9]\d{9}$/.test(String(input.mobile || ''))) {throw Object.assign(new Error('Enter a valid 10-digit mobile number'), {status: 400});} return {status: 'sent'} as T;}
  if (p === '/auth/student/mobile/verify' && method === 'POST') {const input = body(options); if (!/^[6-9]\d{9}$/.test(String(input.mobile || ''))) {throw Object.assign(new Error('Enter a valid 10-digit mobile number'), {status: 400});} if (input.otp !== '123456') {throw Object.assign(new Error('Invalid OTP'), {status: 401});} if (!state.user) {throw Object.assign(new Error('Unauthorized'), {status: 401});} state.user = {...state.user, mobile: String(input.mobile), needs_mobile_verification: false}; return {user: state.user, access_token: 'mock-access-token', refresh_token: 'mock-refresh-token'} as T;}
  if (p === '/auth/otp/request' && method === 'POST') {const input = body(options); if (!/^\d{10}$/.test(String(input.mobile || ''))) {throw Object.assign(new Error('Enter a valid 10-digit mobile number'), {status: 400});} return {status: 'sent'} as T;}
  if ((p === '/auth/otp/verify' || p === '/auth/register') && method === 'POST') { const input = body(options); if (input.otp !== '123456') {throw Object.assign(new Error('Invalid OTP'), {status: 401});} if (!/^\d{10}$/.test(String(input.mobile || ''))) {throw Object.assign(new Error('Invalid mobile number'), {status: 400});} state.user = {id: 'student-1', name: String(input.name || 'Aarvethu Student'), mobile: String(input.mobile), email: 'student@aarvethu.local', role: 'student', suspended: false, created_at: new Date().toISOString()}; return {user: state.user, access_token: 'mock-access-token', refresh_token: 'mock-refresh-token'} as T; }
  if (p === '/auth/me') { if (!state.user) {throw Object.assign(new Error('Unauthorized'), {status: 401});} return {user: state.user} as T; }
  if (p === '/auth/refresh') {if (!state.user) {throw Object.assign(new Error('Unauthorized'), {status: 401});} return {user: state.user, access_token: 'mock-access-token'} as T;}
  if (p === '/auth/email/check' && method === 'POST') {return {registered: false} as T;}
  if (p === '/auth/logout') {state.user = null; return undefined as T;}
  if (p === '/student/profile') {return state.profile as T;}
  if (p.startsWith('/student/profile/') && method === 'PATCH') {const section = p.split('/').pop()!; const profile = state.profile.profile as any; Object.assign(profile[section] || {}, body(options)); return {status: 'ok'} as T;}
  if (p === '/student/kyc' && method === 'GET') {return {documents: state.kyc, has_current: state.kyc.some(d => d.is_current)} as T;}
  if (p === '/student/kyc' && method === 'POST') {
    const documentType = param('document_type') || '';
    if (!['aadhaar', 'passport', 'tenth_marksheet', 'twelfth_marksheet'].includes(documentType)) {throw Object.assign(new Error('choose a valid KYC document type'), {status: 400});}
    state.kyc.forEach(d => {d.is_current = false;});
    const document = {id: `kyc-${Date.now()}`, document_type: documentType, file_name: 'upload.pdf', content_type: 'application/pdf', file_size: 12345, is_current: true, is_verified: false, created_at: new Date().toISOString(), url: 'https://mock.local/doc.pdf'};
    state.kyc.unshift(document);
    return {document, message: 'KYC document saved.'} as T;
  }
  if (p === '/colleges' && method === 'GET') {
    let colleges = [...state.colleges];
    const q = param('query')?.toLowerCase();
    const text = (key: string) => param(key)?.toLowerCase();
    const number = (key: string) => Number(param(key) || 0);
    const bool = (key: string) => ['1', 'true'].includes(param(key) || '');
    if (q) {colleges = colleges.filter(c => `${c.name} ${c.city} ${c.state}`.toLowerCase().includes(q));}
    if (text('state')) {colleges = colleges.filter(c => c.state.toLowerCase() === text('state'));}
    if (text('ownership')) {colleges = colleges.filter(c => c.ownership.toLowerCase() === text('ownership'));}
    if (text('institutionType')) {colleges = colleges.filter(c => c.institution_type.toLowerCase() === text('institutionType'));}
    if (text('category')) {colleges = colleges.filter(c => c.institution_type.toLowerCase() === text('category'));}
    if (text('courseLevel')) {colleges = colleges.filter(c => c.course_level.toLowerCase() === text('courseLevel'));}
    // Exact degree/branch (migration 086): the taxonomy identity, never free text.
    if (text('degree')) {colleges = colleges.filter(c => c.degree.toLowerCase() === text('degree'));}
    if (text('branch')) {colleges = colleges.filter(c => c.branch.toLowerCase() === text('branch'));}
    if (number('minFee')) {colleges = colleges.filter(c => c.min_tuition >= number('minFee'));}
    if (number('maxFee')) {colleges = colleges.filter(c => c.min_tuition <= number('maxFee'));}
    if (bool('hostel')) {colleges = colleges.filter(c => c.has_hostel);}
    if (bool('openOnly')) {colleges = colleges.filter(c => c.has_open_drive);}
    if (bool('availOnly')) {colleges = colleges.filter(c => c.seats_available);}
    if (text('sort') === 'fee') {colleges.sort((a, b) => a.min_tuition - b.min_tuition);}
    if (text('sort') === 'rating') {colleges.sort((a, b) => b.rating - a.rating);}
    if (text('sort') === 'score') {colleges.sort((a, b) => b.score - a.score);}
    const count = colleges.length;
    const limit = number('limit');
    if (limit > 0) {colleges = colleges.slice(0, limit);}
    return {colleges, count} as T;
  }
  if (p === '/colleges/cutoffs') {return {cutoffs: state.colleges.map(c => ({college_id: c.id, name: c.name, city: c.city, state: c.state, entrance_exam: 'KCET', cutoff: 'Published cutoff information is being verified.'})), count: state.colleges.length} as T;}
  if (p === '/colleges/facets') {
    const counts = (key: string) => {const map = new Map<string, number>(); for (const item of state.colleges) {const value = String((item as any)[key]); map.set(value, (map.get(value) || 0) + 1);} return [...map.entries()].map(([value, count]) => ({value, count})).sort((a, b) => a.value.localeCompare(b.value));};
    const levelCounts = new Map<string, number>();
    for (const item of state.colleges) {levelCounts.set(item.course_level.toLowerCase(), (levelCounts.get(item.course_level.toLowerCase()) || 0) + 1);}
    const degreeCounts = new Map<string, number>();
    for (const item of state.colleges) {degreeCounts.set(item.degree, (degreeCounts.get(item.degree) || 0) + 1);}
    const branchCounts = new Map<string, number>();
    for (const item of state.colleges) {branchCounts.set(item.branch, (branchCounts.get(item.branch) || 0) + 1);}
    const asCounts = (map: Map<string, number>) => [...map.entries()].map(([value, count]) => ({value, count})).sort((a, b) => a.value.localeCompare(b.value));
    return {facets: {ownership: counts('ownership'), course_level: asCounts(levelCounts), degree: asCounts(degreeCounts), branch: asCounts(branchCounts), states: counts('state')}} as T;
  }
  if (p === '/colleges/categories') {return {categories: [...new Set(state.colleges.map(c => c.institution_type))].map(category => ({category, count: state.colleges.filter(c => c.institution_type === category).length}))} as T;}
  if (p === '/course-definitions') {return {definitions: state.courseDefinitions, levels: state.courseLevels, level_order: state.courseLevelOrder} as T;}
  if (/^\/colleges\/(facets|categories|cutoffs)/.test(p)) {throw Object.assign(new Error(`No mock route for ${method} ${p}`), {status: 404});}
  if (p.startsWith('/colleges/')) {const college = state.colleges.find(c => c.id === p.split('/')[2]); if (!college) {throw Object.assign(new Error('College not found'), {status: 404});} const definition = state.courseDefinitions.find(d => d.active && d.degree === college.degree && d.branch === college.branch) || state.courseDefinitions.find(d => d.active && d.degree === college.degree); return {college: {...college, description: 'A student-first institution with verified admissions information.', legal: {naac: college.naac}, placement: {percentage: college.id === 'college-1' ? 92 : 78, avg_package: college.id === 'college-1' ? '₹6.5 LPA' : '₹4.2 LPA', highest_package: college.id === 'college-1' ? '₹28 LPA' : '₹18 LPA'}, infra: {hostel_boys: college.has_hostel, hostel_girls: college.has_hostel}, established_year: college.id === 'college-1' ? 2008 : 2012, admission: {eligibility: 'Pass Class 12 with the published course requirements.', entrance_exam: 'KCET', cutoff: 'See published cutoff information.', application_fee: 200}, courses: definition ? [{id: definition.id, name: courseDisplayName(definition), degree: definition.degree, branch: definition.branch, shortform: definition.shortform, duration: definition.duration, seats_remaining: 42, admission_open: true, fees: {tuition: college.min_tuition}}] : [{id: 'course-general', name: 'Bachelor of Technology', degree: 'B.Tech', duration: '4 years', seats_remaining: 42, admission_open: true, fees: {tuition: college.min_tuition}}], reviews: [{id: 'review-1', rating_value: 4.5, text: 'Good campus experience and transparent admissions information.', date: '2026-09-01'}]}} as T;}
  if (p === '/student/saved-colleges' && method === 'POST') {const id = String(body(options).college_id); if (!state.profile.saved_colleges.includes(id)) {state.profile.saved_colleges.push(id);} return {status: 'saved'} as T;}
  if (p.startsWith('/student/saved-colleges/') && method === 'DELETE') {state.profile.saved_colleges = state.profile.saved_colleges.filter(id => id !== p.split('/').pop()); return undefined as T;}
  if (p === '/student/compare-list' && method === 'POST') {const id = String(body(options).college_id); if (!state.profile.compare_list.includes(id) && state.profile.compare_list.length < 5) {state.profile.compare_list.push(id);} return {status: 'added'} as T;}
  if (p.startsWith('/student/compare-list/') && method === 'DELETE') {state.profile.compare_list = state.profile.compare_list.filter(id => id !== p.split('/').pop()); return undefined as T;}
  if (p === '/applications' && method === 'POST') {const input = body(options); const college = state.colleges.find(item => item.id === input.college_id); if (!college) {throw Object.assign(new Error('College not found'), {status: 404});} const app = {id: `app-${Date.now()}`, app_number: `AAR-${Date.now()}`, college_id: input.college_id, college_name: college.name, course_id: input.course_id, course_name: 'Bachelor of Technology', status: 'submitted', created_at: new Date().toISOString()}; state.applications.unshift(app); state.timelines[app.id] = [{id: `timeline-${Date.now()}`, status: 'submitted', note: 'Application submitted', created_at: app.created_at}]; return app as T;}
  if (p === '/applications') {return {applications: state.applications, count: state.applications.length} as T;}
  if (p === '/applications/drafts') {return {drafts: state.drafts, count: state.drafts.length} as T;}
  if (p === '/applications/draft' && method === 'GET') {const draft = state.drafts.find(item => item.college_id === param('college_id') && item.course_id === param('course_id')); if (!draft) {throw Object.assign(new Error('Draft not found'), {status: 404});} return draft as T;}
  if (p === '/applications/draft' && method === 'POST') {const input = body(options); const draft = {...input, id: `draft-${Date.now()}`, form_data: input.data, updated_at: new Date().toISOString()}; state.drafts = [draft]; return draft as T;}
  if (p === '/applications/draft' && method === 'DELETE') {state.drafts = []; return undefined as T;}
  if (p === '/applications/eligibility-check' && method === 'POST') {const input = body(options); if (!input.college_id || !input.course_id) {throw Object.assign(new Error('Choose a college and course'), {status: 400});} return {eligible: true, reasons: [], notes: ['Your profile meets the published requirement.']} as T;}
  if (/^\/applications\/[^/]+\/timeline$/.test(p)) {const id = p.split('/')[2]; const timeline = state.timelines[id] || []; return {application_id: id, timeline, count: timeline.length} as T;}
  if (/^\/applications\/[^/]+\/(accept-offer|withdraw|cancel-admission)$/.test(p) && method === 'POST') {const [, , id, action] = p.split('/'); const application = state.applications.find(item => item.id === id); if (!application) {throw Object.assign(new Error('Application not found'), {status: 404});} if (action === 'accept-offer') {if (application.status !== 'offer') {throw Object.assign(new Error('Offer required'), {status: 422});} application.offer_accepted_at = new Date().toISOString(); return {accepted: true} as T;} if (action === 'cancel-admission' && application.status !== 'confirmed') {throw Object.assign(new Error('Confirmed admission required'), {status: 422});} const status = action === 'withdraw' ? 'withdrawn' : 'cancelled'; application.status = status; const entry = {id: `timeline-${Date.now()}`, status, note: action.replace('-', ' '), created_at: new Date().toISOString()}; (state.timelines[id] ||= []).push(entry); if (action === 'cancel-admission') {state.refunds.push({id: `refund-${Date.now()}`, application_id: id, status: 'requested', amount: 0});} return {application, refund_request: action === 'cancel-admission' ? state.refunds[state.refunds.length - 1] : undefined} as T;}
  if (/^\/applications\/[^/]+\/cancel-admission$/.test(p) && method === 'GET') {const [, , id] = p.split('/'); const application = state.applications.find(item => item.id === id); if (!application) {throw Object.assign(new Error('Application not found'), {status: 404});} const hasRefund = state.refunds.some(item => item.application_id === id); if (application.status !== 'confirmed') {return {eligible: false, reason: 'application is not confirmed'} as T;} if (hasRefund) {return {eligible: false, reason: 'a cancellation request already exists'} as T;} return {eligible: true, cancellation_days: 7} as T;}
  if (/^\/applications\/[^/]+\/payments$/.test(p) && method === 'GET') {const id = p.split('/')[2]; const payments = state.payments.filter(item => item.application_id === id); return {application_id: id, payments, count: payments.length} as T;}
  if (p === '/payments' && method === 'POST') {const input = body(options); const app = state.applications.find(item => item.id === input.application_id); if (!app) {throw Object.assign(new Error('Application not found'), {status: 404});} if (input.consent !== true) {throw Object.assign(new Error('Consent required'), {status: 400});} const college = state.colleges.find(item => item.id === app.college_id); const amount = Math.round((college?.min_tuition || 0) * 0.005) + 300; if (input.type === 'admission_fee' && (app.status !== 'offer' || !app.offer_accepted_at)) {throw Object.assign(new Error('Accepted offer required'), {status: 422});} const payment = {id: `payment-${Date.now()}`, application_id: app.id, type: input.type, amount, method: 'mock', status: 'paid', txn_id: `MOCK_TXN_${Date.now()}`, created_at: new Date().toISOString()}; state.payments.push(payment); if (input.type === 'admission_fee') {app.status = 'confirmed'; (state.timelines[app.id] ||= []).push({id: `timeline-${Date.now()}`, status: 'confirmed', note: 'Admission fee paid through mock gateway', created_at: new Date().toISOString()});} return payment as T;}
  if (p === '/refunds') {return {refund_requests: state.refunds, count: state.refunds.length} as T;}
  if (p === '/notifications') {return {notifications: state.notifications, count: state.notifications.length} as T;}
  if (p === '/notifications/unread') {return {unread: state.notifications.filter(n => !n.read).length} as T;}
  if (p === '/notifications/read-all') {state.notifications.forEach(n => n.read = true); return {status: 'ok'} as T;}
  if (p === '/chats' && method === 'GET') {return {chats: state.chats.map(chat => ({id: chat.id, college_id: chat.college_id, college_name: chat.college_name, updated_at: chat.messages[chat.messages.length - 1]?.created_at})), count: state.chats.length} as T;}
  if (p === '/chats' && method === 'POST') {const input = body(options); const college = state.colleges.find(item => item.id === input.college_id); if (!college || !String(input.text || '').trim()) {throw Object.assign(new Error('Choose a college and write a message'), {status: 400});} let chat = state.chats.find(item => item.college_id === college.id); if (!chat) {chat = {id: `chat-${Date.now()}`, college_id: college.id, college_name: college.name, messages: []}; state.chats.unshift(chat);} const message = {id: `message-${Date.now()}`, chat_id: chat.id, text: String(input.text), sender: 'student', created_at: new Date().toISOString()}; chat.messages.push(message); return message as T;}
  if (/^\/chats\/[^/]+\/messages$/.test(p) && method === 'GET') {const chat = state.chats.find(x => x.id === p.split('/')[2]); if (!chat) {throw Object.assign(new Error('Chat not found'), {status: 404});} return {chat_id: chat.id, messages: chat.messages, count: chat.messages.length} as T;}
  if (/^\/chats\/[^/]+\/messages$/.test(p) && method === 'POST') {const chat = state.chats.find(x => x.id === p.split('/')[2]); if (!chat) {throw Object.assign(new Error('Chat not found'), {status: 404});} const input = body(options); if (!String(input.text || '').trim()) {throw Object.assign(new Error('Message required'), {status: 400});} const message = {id: `message-${Date.now()}`, chat_id: chat.id, text: String(input.text), sender: 'student', created_at: new Date().toISOString()}; chat.messages.push(message); return message as T;}
  if (p === '/student/important-dates') {return {important_dates: state.importantDates, count: state.importantDates.length} as T;}
  if (p.startsWith('/legal/')) {const type = p.split('/')[2]; const versions: Record<string, string> = {terms: 'v1', refund_policy: 'v1', privacy: 'v1', fee_schedule: 'v1', service_levels: 'v1'}; return {type, title: type === 'privacy' ? 'Privacy Policy' : type === 'refund_policy' ? 'Refund Policy' : type === 'fee_schedule' ? 'Fee Schedule' : type === 'service_levels' ? 'Service Levels' : 'Terms and Guidelines', version: versions[type] || 'v1', content: 'This document is served from the current legal-document endpoint. Please read it before using AARVETHU services.', updated_at: '2026-09-23T00:00:00Z'} as T;}
  if (p === '/guides') {return {guides: state.guides, count: state.guides.length} as T;}
  if (/^\/guides\/[^/]+$/.test(p)) {const guide = state.guides.find(x => x.user_id === p.split('/')[2]); if (!guide) {throw Object.assign(new Error('Guide not found'), {status: 404});} return {guide} as T;}
  if (p === '/guide/leads/events' && method === 'POST') {const input = body(options); if (!state.colleges.some(item => item.id === input.college_id)) {throw Object.assign(new Error('College not found'), {status: 404});} const college = state.colleges.find(item => item.id === input.college_id)!; return {id: `lead-${Date.now()}`, college_id: college.id, college_name: college.name, source: String(input.source || 'college_card'), status: 'announced', announced_at: new Date().toISOString()} as T;}
  if (p === '/student/guide-requests' && method === 'POST') {
    // Broadcasting lead (user-directed 2026-09-24): one guide-agnostic request,
    // 100 credits escrow-held. The first consultant to acquire it is assigned;
    // cancel refunds the hold. Mirrors web features/guide/hooks.ts's
    // useCreateGuidanceRequest (REQUEST_FEE = 100).
    const fee = 100;
    if (state.wallet.balance < fee) {throw Object.assign(new Error('Insufficient AARVETHU Credits'), {status: 422});}
    const input = body(options);
    const college = input.college_id ? state.colleges.find(item => item.id === input.college_id) : undefined;
    state.wallet.balance -= fee;
    state.wallet.txns.push({id: `txn-${Date.now()}`, kind: 'guidance_hold', amount: -fee, balance_after: state.wallet.balance, created_at: new Date().toISOString()});
    const request = {id: `guide-request-${Date.now()}`, student_note: String(input.student_note || ''), college_id: input.college_id || '', college_name: college?.name || '', fee_credits: fee, status: 'requested', created_at: new Date().toISOString()};
    state.guideRequests.unshift(request);
    state.wallet.holds.push({id: `hold-${Date.now()}`, request_id: request.id, amount: fee, status: 'held'});
    return request as T;
  }
  if (p === '/student/guide-requests') {return {requests: state.guideRequests, count: state.guideRequests.length} as T;}
  if (p === '/student/guide') {return {enrollment: null, requests: state.guideRequests} as T;}
  if (/^\/student\/guide\/requests\/[^/]+\/cancel$/.test(p) && method === 'POST') {const id = p.split('/')[4]; const guideRequest = state.guideRequests.find(x => x.id === id); if (!guideRequest) {throw Object.assign(new Error('Guide request not found'), {status: 404});} if (guideRequest.status === 'requested') {guideRequest.status = 'cancelled'; state.wallet.balance += Number(guideRequest.fee_credits || 0); state.wallet.txns.push({id: `txn-${Date.now()}`, kind: 'guidance_refund', amount: Number(guideRequest.fee_credits || 0), balance_after: state.wallet.balance, created_at: new Date().toISOString()}); const hold = state.wallet.holds.find(item => item.request_id === id); if (hold) {hold.status = 'refunded';}} return {status: guideRequest.status, refunded: guideRequest.fee_credits} as T;}
  if (/^\/student\/guides\/[^/]+\/access$/.test(p) && method === 'POST') {state.guideAccess[p.split('/')[3]] = Boolean(body(options).grant); return {status: 'ok'} as T;}
  if (/^\/student\/guides\/[^/]+\/review$/.test(p) && method === 'POST') {const input = body(options); const linked = state.guideRequests.find(item => item.id === input.request_id && item.guide_id === p.split('/')[3]); if (!linked || linked.status !== 'completed') {throw Object.assign(new Error('Completed guidance request required'), {status: 422});} const review = {...input, id: `guide-review-${Date.now()}`, guide_id: p.split('/')[3]}; state.guideReviews.push(review); return review as T;}
  if (p === '/student/guide/wallet') {return state.wallet as T;}
  if (p === '/student/guide/wallet/topup' && method === 'POST') {const credits = Number(body(options).credits || 0); if (!Number.isInteger(credits) || credits <= 0) {throw Object.assign(new Error('Credits must be positive'), {status: 400});} state.wallet.balance += credits; const txn_id = `MOCK_TXN_${Date.now()}`; state.wallet.txns.push({id: txn_id, kind: 'topup', amount: credits, balance_after: state.wallet.balance, created_at: new Date().toISOString()}); return {txn_id, balance: state.wallet.balance} as T;}
  throw Object.assign(new Error(`No mock route for ${method} ${p}`), {status: 404});
};

/** One refresh and replay, matching the browser client path for sandbox testing. */
export const mockWithRefresh: Transport = async <T>(path: string, options?: RequestOptions) => {
  try {return await mockTransport<T>(path, options);}
  catch (error) {
    if ((error as {status?: number}).status !== 401 || path.startsWith('/auth/')) throw error;
    await mockTransport('/auth/refresh', {method: 'POST'});
    return mockTransport<T>(path, options);
  }
};
