 // ApplicationCard — ported from reference ApplicationCard (lines 819–922).
 // Progress bar, status pill, offer actions (review/pay admission fee), withdraw,
 // cancel-admission window, receipts + admission letter (jspdf), documents panel,
 // per-app college chat.
 'use client';
 import { useState } from 'react';
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 import { T, C } from '@/lib/tokens';
 import { Btn, Card, Pill, Modal, ChatInput } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { useAuth } from '@/lib/auth-context';
 import { useToast } from '@/lib/toast-context';
 import {
   useApplications,
   useDocuments,
   usePayments,
   useRefunds,
   useWithdraw,
   useCancelAdmission,
   useAcceptOffer,
   useDocumentView,
   type ApplicationListItem,
   type Payment,
 } from '@/features/admissions/hooks';
 import { useChats, useChatMessages, useSendChat } from '@/features/engagement/hooks';
 import { useCollegeDetail } from '@/hooks/use-college-detail';
 import { PaymentModal, PayMeta } from '@/components/payment-modal';
 import {
   STATUS_FLOW,
   STATUS_LABEL,
   STATUS_COLOR,
   fmtMoney,
   todayStr,
 } from '@/lib/admissions-constants';
 import { viewPDF, downloadPDF } from '@/lib/pdf';
 import { useLegalDoc } from '@/hooks/use-legal-doc';
 
 interface PayOpen {
   type: 'application_fee' | 'admission_fee';
   amount: number;
   applicationId: string;
 }
 
 export const ApplicationCard: React.FC<{ app: ApplicationListItem; focused?: boolean }> = ({
   app,
   focused,
 }) => {
   const { user } = useAuth();
   const { notify } = useToast();
   const [payOpen, setPayOpen] = useState<PayOpen | null>(null);
   const [offerModalOpen, setOfferModalOpen] = useState(false);
   const [docOpen, setDocOpen] = useState(false);
   const [chatOpen, setChatOpen] = useState(false);
 
   const { data: college } = useCollegeDetail(app.college_id);
   const { data: docsData } = useDocuments(app.id);
   const { data: payData } = usePayments(app.id);
   const { data: refundsData } = useRefunds();
   const { data: chatsData } = useChats();
   const withdraw = useWithdraw();
   const cancelAdmission = useCancelAdmission();
   const acceptOffer = useAcceptOffer();
   const viewDoc = useDocumentView();
   const sendChat = useSendChat();
 
   const { data: refundDoc } = useLegalDoc('refund_policy');
   const { data: termsDoc } = useLegalDoc('terms');
 
   const course = college?.courses.find((x) => x.id === app.course_id);
   const documents = docsData?.documents || [];
   const payments = payData?.payments || [];
   const refunds = (refundsData?.refund_requests || []).filter(
     (r) => r.application_id === app.id,
   );
 
   const chat = (chatsData?.chats || []).find((ch) => ch.college_id === app.college_id);
   const { data: messagesData } = useChatMessages(chatOpen ? chat?.id : undefined);
   const messages = messagesData?.messages || [];
 
   const { data: appsData } = useApplications();
   const hasConfirmedElsewhere = (appsData?.applications || []).some(
     (x) => x.status === 'confirmed' && x.id !== app.id,
   );
 
   // Cancel-admission window eligibility (reference slaCancelWindow L420–432).
   const { data: cancelEligibility, refetch: refetchCancelEligibility } = useQuery({
     queryKey: ['cancel-eligibility', app.id],
     queryFn: () =>
       api<{ eligible: boolean; reason?: string; cancellation_days?: number }>(
         `/applications/${app.id}/cancel-admission`,
       ),
     enabled: app.status === 'confirmed',
   });
 
   const admissionFee = course ? Math.round(course.fees.tuition * 0.1) : 0;
   const payMeta: PayMeta | undefined =
     college && course
       ? {
           collegeName: college.name,
           courseName: course.name,
           appNumber: app.app_number,
           cancellationDays: college.admission?.admission_cancellation_days,
           deadline: college.admission?.deadline,
         }
       : undefined;
 
   function receiptLines(p: Payment): string[] {
     return [
       'Demo / Sandbox — not a real financial document',
       '',
       `Transaction ID: ${p.txn_id}`,
       `Date: ${p.created_at.slice(0, 10)}`,
       `Student: ${user?.name || ''}`,
       `College: ${app.college_name}`,
       `Course: ${app.course_name}`,
       `Payment type: ${p.type}`,
       `Method: ${p.method || '—'}`,
       `Amount paid: ${fmtMoney(p.amount)}`,
       `Status: ${p.status.toUpperCase()}`,
       '',
       'Payment Sandbox — No Real Money.',
     ];
   }
 
   function admissionLetterLines(): string[] {
     return [
       'Demo / Sandbox — not an official admission document',
       '',
       `Student: ${user?.name || ''} (${user?.student_id || '—'})`,
       `College: ${app.college_name} (${college?.college_code || '—'})`,
       `Course: ${app.course_name}`,
       `Application: ${app.app_number}`,
       `Admission Number: ${app.admission_number || '—'}`,
       `Admission confirmed: ${todayStr()}`,
       '',
       'This letter confirms your seat is reserved pending any final college formalities.',
       '',
       'AARVETHU Sandbox Admission Letter.',
     ];
   }
 
   function handleWithdraw() {
     if (
       !confirm(
         'Withdraw this application and request a refund of the application fee (50% per AARVETHU policy)? This cannot be undone.',
       )
     )
       return;
     withdraw.mutate(app.id, {
       onError: (err) => notify(err.message),
     });
   }
 
   function handleCancelAdmission() {
     const days = cancelEligibility?.cancellation_days;
     if (
       !confirm(
         `Request admission cancellation? You are within ${days}-day cancellation window for ${app.college_name}.`,
       )
     )
       return;
     cancelAdmission.mutate(app.id, {
       onSuccess: () => notify('Cancellation & refund request submitted.'),
       onError: (err) => notify(err.message),
     });
   }
 
   function handleAcceptOffer() {
     acceptOffer.mutate(app.id, {
       onSuccess: () => {
         setOfferModalOpen(false);
         setPayOpen({ type: 'admission_fee', amount: admissionFee, applicationId: app.id });
       },
       onError: (err) => notify(err.message),
     });
   }
 
   function handleViewDoc(docId: string) {
     viewDoc.mutate(docId, {
       onSuccess: (res) => window.open(res.url, '_blank'),
       onError: (err) => notify(err.message),
     });
   }
 
   function handleSendChat(text: string) {
     if (!chat) return;
     sendChat.mutate({ chatId: chat.id, text }, { onError: (err) => notify(err.message) });
   }
 
   const idx = STATUS_FLOW.indexOf(app.status);
 
   return (
     <Card className={`p-5 ${focused ? 'ring-2' : ''}`} style={focused ? { borderColor: T.jade } : {}}>
       {/* Header */}
       <div className="flex items-center justify-between flex-wrap gap-2">
         <div>
           <p className="font-bold text-sm">{app.college_name}</p>
           <p className="text-xs" style={{ color: C.body }}>
             {app.course_name} · {app.app_number}
             {app.admission_number && ` · Admission No: ${app.admission_number}`}
           </p>
         </div>
         <Pill color={STATUS_COLOR[app.status]}>{STATUS_LABEL[app.status]}</Pill>
       </div>
 
       {/* Progress bar */}
       <div className="mt-4 flex gap-1 overflow-x-auto pb-1">
         {STATUS_FLOW.map((s, i) => {
           const done =
             i <= idx && !['rejected', 'withdrawn', 'offer_unavailable'].includes(app.status);
           return (
             <div
               key={s}
               className="h-1.5 rounded-full flex-1 min-w-[24px]"
               style={{ background: done ? T.jade : '#F1F5F9' }}
             />
           );
         })}
       </div>
 
       {/* Offer info text */}
       {app.status === 'offer' && (
         <p className="text-[11px] mt-2 flex items-start gap-1" style={{ color: C.faint }}>
           <I.Info size={11} className="shrink-0 mt-0.5" />
           Application Fee can be paid to multiple colleges. Admission Fee can only be paid to one
           college at a time — paying it here will make admission unavailable at any other college
           where you hold an offer.
         </p>
       )}
 
       {/* Action buttons */}
       <div className="mt-4 flex flex-wrap gap-2">
         <Btn variant="ghost" className="!text-xs !py-1.5" onClick={() => setDocOpen(!docOpen)}>
           Documents ({documents.length})
         </Btn>
         <Btn variant="ghost" className="!text-xs !py-1.5" onClick={() => setChatOpen(!chatOpen)}>
           Contact college
         </Btn>
         {app.status === 'offer' && (
           <Btn
             className="!text-xs !py-1.5"
             disabled={hasConfirmedElsewhere}
             onClick={() =>
               app.offer_accepted_at
                 ? setPayOpen({ type: 'admission_fee', amount: admissionFee, applicationId: app.id })
                 : (setOfferModalOpen(true), refetchCancelEligibility())
             }
           >
             {hasConfirmedElsewhere
               ? 'Admission already secured elsewhere'
               : app.offer_accepted_at
                 ? 'Pay admission fee'
                 : 'Review & accept offer'}
           </Btn>
         )}
         {!['confirmed', 'rejected', 'withdrawn', 'offer_unavailable'].includes(app.status) && (
           <Btn
             variant="outline"
             tone="danger"
             className="!text-xs !py-1.5"
             onClick={handleWithdraw}
           >
             Withdraw & request refund
           </Btn>
         )}
         {app.status === 'confirmed' && cancelEligibility?.eligible && (
           <Btn variant="outline" tone="copper" className="!text-xs !py-1.5" onClick={handleCancelAdmission}>
             Request admission cancellation
           </Btn>
         )}
         {payments.map((p) => (
           <span key={p.id} className="contents">
             <Btn
               variant="outline"
               tone="jade"
               className="!text-xs !py-1.5"
               onClick={() => viewPDF('AARVETHU — Payment Receipt', receiptLines(p))}
             >
               View receipt ({p.type === 'application_fee' ? 'app fee' : 'admission fee'})
             </Btn>
             <Btn
               variant="ghost"
               className="!text-xs !py-1.5"
               onClick={() =>
                 downloadPDF(
                   `AARVETHU_Receipt_${p.txn_id}.pdf`,
                   'AARVETHU — Payment Receipt',
                   receiptLines(p),
                 )
               }
             >
               <I.Download size={12} className="inline mr-1" />
               Download
             </Btn>
           </span>
         ))}
         {app.status === 'confirmed' && (
           <>
             <Btn
               variant="outline"
               tone="jade"
               className="!text-xs !py-1.5"
               onClick={() => viewPDF('AARVETHU — Admission Letter', admissionLetterLines())}
             >
               View admission letter
             </Btn>
             <Btn
               variant="ghost"
               className="!text-xs !py-1.5"
               onClick={() =>
                 downloadPDF(
                   'AARVETHU_Admission_Letter.pdf',
                   'AARVETHU — Admission Letter',
                   admissionLetterLines(),
                 )
               }
             >
               <I.Download size={12} className="inline mr-1" />
               Download letter
             </Btn>
           </>
         )}
       </div>
 
       {/* Refund pills */}
       {refunds.length > 0 && (
         <div className="mt-2 flex flex-wrap gap-1.5">
           {refunds.map((r) => (
             <Pill
               key={r.id}
               color={r.status === 'approved' ? T.jade : r.status === 'rejected' ? C.danger : T.copper}
             >
               {r.type === 'admission_fee' ? 'Admission cancellation' : 'Refund'}{' '}
               {r.refund_percent ? `(${r.refund_percent}%)` : ''} — {r.status}
             </Pill>
           ))}
         </div>
       )}
 
       {/* Documents panel */}
       {docOpen && (
         <div className="mt-4 pt-4 border-t space-y-2" style={{ borderColor: C.border }}>
           {documents.map((d) => (
             <div key={d.id} className="flex items-center justify-between text-xs">
               <span className="flex items-center gap-2">
                 <I.File size={13} color={C.faint} />
                 {d.name}
               </span>
               <div className="flex items-center gap-2">
                 <button onClick={() => handleViewDoc(d.id)} className="underline font-medium" style={{ color: T.jade }}>
                   View
                 </button>
                 <Pill color={d.status === 'verified' ? T.jade : T.copper}>{d.status}</Pill>
               </div>
             </div>
           ))}
           {documents.length === 0 && (
             <p className="text-xs" style={{ color: C.faint }}>
               No documents uploaded for this application.
             </p>
           )}
         </div>
       )}
 
       {/* Chat panel */}
       {chatOpen && (
         <div className="mt-4 pt-4 border-t" style={{ borderColor: C.border }}>
           <div className="max-h-40 overflow-y-auto space-y-2 mb-2">
             {messages.map((m) => (
               <div
                 key={m.id}
                 className={`text-xs max-w-[80%] rounded-xl px-3 py-1.5 ${m.sender === 'student' ? 'ml-auto' : ''}`}
                 style={{
                   background: m.sender === 'student' ? T.jade : '#F1F5F9',
                   color: m.sender === 'student' ? '#fff' : T.charcoal,
                 }}
               >
                 {m.text}
               </div>
             ))}
             {messages.length === 0 && (
               <p className="text-xs" style={{ color: C.faint }}>
                 {chat
                   ? 'No messages yet — ask the college a question.'
                   : 'No messages yet — the thread opens when you send the first message.'}
               </p>
             )}
           </div>
           <ChatInput onSend={handleSendChat} />
         </div>
       )}
 
       {/* Payment modal */}
       <PaymentModal
         payOpen={payOpen}
         onClose={() => setPayOpen(null)}
         meta={payMeta}
         policyExcerpt={refundDoc?.content?.split('\n\n')[1]}
         termsVersion={termsDoc?.version}
         refundVersion={refundDoc?.version}
       />
 
       {/* Offer review modal */}
       <Modal open={offerModalOpen} onClose={() => setOfferModalOpen(false)} title="Review Offer" wide>
         <div className="space-y-2 text-sm">
           <p>
             <b>College: </b>
             {app.college_name} ({college?.college_code || '—'})
           </p>
           <p>
             <b>Course: </b>
             {app.course_name}
           </p>
           <p>
             <b>Application: </b>
             {app.app_number}
           </p>
           <p>
             <b>Admission fee: </b>
             {fmtMoney(admissionFee)}
           </p>
           <p>
             <b>Admission cancellation window: </b>
             {college?.admission?.admission_cancellation_days
               ? `${college.admission.admission_cancellation_days} days from payment date`
               : 'Not specified by this college'}
           </p>
           {refundDoc?.content?.split('\n\n')[1] && (
             <p className="text-xs pt-2 border-t" style={{ borderColor: C.border, color: C.body }}>
               {refundDoc.content.split('\n\n')[1]}
             </p>
           )}
         </div>
         <div className="flex gap-2 mt-4">
           <Btn variant="ghost" onClick={() => setOfferModalOpen(false)}>
             Not yet
           </Btn>
           <Btn onClick={handleAcceptOffer}>Accept Offer & Continue</Btn>
         </div>
       </Modal>
     </Card>
   );
 };

(End of file - total 444 lines)