/** Process-memory notifications and student-college message threads. */
export const engagementFixtures = {
  notifications: [{id: 'notice-1', text: 'Complete your academic details to improve recommendations.', read: false, created_at: '2026-09-23T00:00:00Z'}],
  chats: [{id: 'chat-1', college_id: 'college-1', college_name: 'Aarvethu Institute of Technology', messages: [{id: 'message-1', chat_id: 'chat-1', text: 'Welcome. How can admissions help?', sender: 'college', created_at: '2026-09-23T00:00:00Z'}]}] as Array<{id: string; college_id: string; college_name: string; messages: Array<Record<string, string>>}>,
};
