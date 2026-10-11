import {mockTransport} from '../src/lib/transports/mockTransport';
import {state} from '../src/data';
import {request} from '../src/lib/request';

describe('mobile mock transport', () => {
  beforeEach(() => { state.profile.saved_colleges = []; state.profile.compare_list = []; });

  it('persists save and compare mutations in the UI sandbox', async () => {
    await mockTransport('/student/saved-colleges', {method: 'POST', body: JSON.stringify({college_id: 'college-1'})});
    await mockTransport('/student/compare-list', {method: 'POST', body: JSON.stringify({college_id: 'college-1'})});
    expect(state.profile.saved_colleges).toEqual(['college-1']);
    expect(state.profile.compare_list).toEqual(['college-1']);
  });

  it('accepts only the documented development OTP', async () => {
    await expect(mockTransport('/auth/email/otp/verify', {method: 'POST', body: JSON.stringify({email: 'student@aarvethu.local', otp: '123456'})})).resolves.toMatchObject({user: {role: 'student'}});
  });

  it('filters catalog results by the same query parameters used by search', async () => {
    const result = await mockTransport<{colleges: Array<{id: string}>}>('/colleges?openOnly=1&state=Karnataka');
    expect(result.colleges.map(college => college.id)).toEqual(['college-1']);
  });

  it('holds guide credits and refunds the hold on cancellation', async () => {
    const before = state.wallet.balance;
    const created = await mockTransport<{id: string}>('/guides/guide-1/requests', {method: 'POST', body: JSON.stringify({note: 'Help me decide'})});
    expect(state.wallet.balance).toBe(before - 200);
    await mockTransport(`/student/guide/requests/${created.id}/cancel`, {method: 'POST'});
    expect(state.wallet.balance).toBe(before);
  });

  it('appends an application timeline for lifecycle transitions', async () => {
    const application = await mockTransport<{id: string}>('/applications', {method: 'POST', body: JSON.stringify({college_id: 'college-1', course_id: 'course-general'})});
    await mockTransport(`/applications/${application.id}/withdraw`, {method: 'POST'});
    const timeline = await mockTransport<{timeline: Array<{status: string}>}>(`/applications/${application.id}/timeline`);
    expect(timeline.timeline.map(entry => entry.status)).toEqual(['submitted', 'withdrawn']);
  });

  it('creates an application before the mock payment and records the transaction', async () => {
    const app = await mockTransport<{id: string}>('/applications', {method: 'POST', body: JSON.stringify({college_id: 'college-1', course_id: 'course-general'})});
    const payment = await mockTransport<{status: string; txn_id: string}>('/payments', {method: 'POST', body: JSON.stringify({application_id: app.id, type: 'application_fee', method: 'UPI', outcome: 'success', consent: true})});
    expect(payment.status).toBe('paid');
    expect(payment.txn_id).toMatch(/^MOCK_TXN_/);
    const ledger = await mockTransport<{payments: Array<{txn_id: string}>}>(`/applications/${app.id}/payments`);
    expect(ledger.payments[0].txn_id).toBe(payment.txn_id);
    await expect(mockTransport('/payments', {method: 'POST', body: JSON.stringify({application_id: 'missing', consent: true})})).rejects.toMatchObject({status: 404});
  });

  it('uses the real chat text DTO and rejects unknown mock routes', async () => {
    const sent = await mockTransport<{chat_id: string; text: string}>('/chats', {method: 'POST', body: JSON.stringify({college_id: 'college-1', text: 'Are admissions open?'})});
    expect(sent.text).toBe('Are admissions open?');
    const thread = await mockTransport<{messages: Array<{text: string}>}>(`/chats/${sent.chat_id}/messages`);
    expect(thread.messages.some(message => message.text === sent.text)).toBe(true);
    await expect(mockTransport('/route-that-does-not-exist')).rejects.toMatchObject({status: 404});
  });

  it('applies every boolean catalog filter and keeps the full matching count', async () => {
    const result = await mockTransport<{count: number; colleges: Array<{id: string}>}>('/colleges?hostel=1&availOnly=1&courseLevel=UG&limit=1');
    expect(result.count).toBe(1);
    expect(result.colleges.map(college => college.id)).toEqual(['college-1']);
  });

  it('refreshes a mock session once after a simulated 401', async () => {
    await mockTransport('/auth/email/otp/verify', {method: 'POST', body: JSON.stringify({email: 'student@aarvethu.local', otp: '123456'})});
    state.expireOnce = true;
    const result = await request<{profile: {user_id: string}}>('/student/profile');
    expect(result.profile.user_id).toBe('student-1');
    expect(state.expireOnce).toBe(false);
  });
});
