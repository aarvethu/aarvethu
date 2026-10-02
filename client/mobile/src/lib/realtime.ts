/** Native WebSocket ticket channel; mirrors client/web/src/lib/realtime.ts. */
import {mobileConfig} from './config';
import {request} from './request';
import {queryClient} from './queryClient';
import {network} from '@mobile/native/network';
import {notifications} from '@mobile/native/notifications';

type Handler = (payload: any) => void;
const handlers = new Map<string, Set<Handler>>();
let socket: WebSocket | null = null;
let active = false;
let healthy = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let attempts = 0;

export const realtimeHealthy = () => healthy;
function send(type: 'subscribe' | 'unsubscribe', topic: string) {if (socket?.readyState === WebSocket.OPEN) {socket.send(JSON.stringify({type, topic}));}}
export function subscribe(topic: string, handler: Handler) {
  let group = handlers.get(topic);
  if (!group) {group = new Set(); handlers.set(topic, group);}
  group.add(handler);
  if (topic.startsWith('chat:')) {send('subscribe', topic);}
  return () => {group?.delete(handler); if (!group?.size) {handlers.delete(topic); if (topic.startsWith('chat:')) {send('unsubscribe', topic);}}};
}
async function open() {
  if (!active || mobileConfig.transport !== 'gateway' || socket) {return;}
  if (!(await network.isReachable())) {retry(); return;}
  try {
    const {ticket} = await request<{ticket: string}>('/ws/ticket', {method: 'POST'});
    if (!active) {return;}
    const url = `${mobileConfig.gatewayUrl.replace(/^https:/, 'wss:')}/api/ws?ticket=${encodeURIComponent(ticket)}`;
    const connection = new WebSocket(url);
    socket = connection;
    connection.onopen = () => {healthy = true; attempts = 0; for (const topic of handlers.keys()) {if (topic.startsWith('chat:')) {send('subscribe', topic);}}};
    connection.onmessage = event => {
      try {const message = JSON.parse(String(event.data)); if (message.type === 'event' && message.topic) {handlers.get(message.topic)?.forEach(handler => handler(message.payload)); if (message.topic.startsWith('notif:')) {queryClient.invalidateQueries({queryKey: ['notifications']}); queryClient.invalidateQueries({queryKey: ['notifications-unread']}); void notifications.post('AARVETHU', 'You have a new update.');} if (message.topic.startsWith('chats:')) {queryClient.invalidateQueries({queryKey: ['chats']});}}} catch { /* Ignore malformed frames. */ }
    };
    connection.onclose = () => {if (socket !== connection) {return;} socket = null; healthy = false; retry();};
    connection.onerror = () => undefined;
  } catch {retry();}
}
function retry() {if (!active) {return;} if (timer) {clearTimeout(timer);} timer = setTimeout(open, Math.min(30_000, 1000 * 2 ** attempts++));}
export function connectRealtime() {if (mobileConfig.transport !== 'gateway') {return;} active = true; void open();}
export function disconnectRealtime() {active = false; healthy = false; if (timer) {clearTimeout(timer);} timer = null; socket?.close(); socket = null;}
