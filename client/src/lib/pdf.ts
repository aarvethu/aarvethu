 // lib/pdf.ts — PDF view/download helpers (reference viewPDF/downloadPDF, L375–399).
 // Uses jspdf (installed) to render text-line documents: receipts, admission
 // letters, prospectus, fee structures, compare reports.
 import { jsPDF } from 'jspdf';
 
 function makePDFBlob(title: string, lines: string[]): Blob | null {
   try {
     const doc = new jsPDF();
     doc.setFontSize(13);
     doc.setFont('helvetica', 'bold');
     doc.text(title, 15, 18);
     doc.setFontSize(10);
     doc.setFont('helvetica', 'normal');
     let y = 28;
     for (const line of lines) {
       if (y > 280) {
         doc.addPage();
         y = 18;
       }
       doc.text(line, 15, y);
       y += 6;
     }
     return doc.output('blob');
   } catch {
     return null;
   }
 }
 
 // downloadPDF builds a PDF blob and triggers a client download. Falls back to a
 // .txt download if PDF generation is unavailable (matches the reference).
 export function downloadPDF(filename: string, title: string, lines: string[]) {
   const blob = makePDFBlob(title, lines);
   if (!blob) {
     const textBlob = new Blob([title + '\n\n' + lines.join('\n')], { type: 'text/plain' });
     triggerDownload(URL.createObjectURL(textBlob), filename.replace(/\.pdf$/, '.txt'));
     return;
   }
   const url = URL.createObjectURL(blob);
   triggerDownload(url, filename);
   setTimeout(() => URL.revokeObjectURL(url), 4000);
 }
 
 function triggerDownload(url: string, filename: string) {
   const a = document.createElement('a');
   a.href = url;
   a.download = filename;
   document.body.appendChild(a);
   a.click();
   document.body.removeChild(a);
 }
 
 // viewPDF opens a PDF blob in a new tab. Falls back to a text preview window.
 export function viewPDF(title: string, lines: string[]) {
   const blob = makePDFBlob(title, lines);
   if (!blob) {
     const w = window.open('', '_blank');
     if (w) w.document.write('<pre>' + title + '\n\n' + lines.join('\n') + '</pre>');
     return;
   }
   const url = URL.createObjectURL(blob);
   window.open(url, '_blank');
   setTimeout(() => URL.revokeObjectURL(url), 60000);
 }

(End of file - total 63 lines)