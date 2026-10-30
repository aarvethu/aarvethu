import {mockTransport} from '../src/lib/transports/mockTransport';
import {state} from '../src/data';

type KYCResult = {documents: Array<{id: string; document_type: string; is_current: boolean}>; has_current: boolean};

describe('mobile KYC mock routes', () => {
  it('serves the seeded current KYC document', async () => {
    const result = await mockTransport<KYCResult>('/student/kyc');
    expect(result.has_current).toBe(true);
    expect(result.documents.some(doc => doc.is_current && doc.document_type === 'aadhaar')).toBe(true);
  });

  it('adds a new current document on upload and demotes the previous one', async () => {
    const previous = state.kyc.find(doc => doc.is_current);
    const result = await mockTransport<{document: {document_type: string; is_current: boolean}; message: string}>(
      '/student/kyc?document_type=passport',
      {method: 'POST'},
    );
    expect(result.document.is_current).toBe(true);
    expect(result.document.document_type).toBe('passport');
    expect(result.message).toBe('KYC document saved.');
    const current = state.kyc.filter(doc => doc.is_current);
    expect(current).toHaveLength(1);
    expect(current[0].document_type).toBe('passport');
    if (previous) {
      expect(state.kyc.find(doc => doc.id === previous.id)?.is_current).toBe(false);
    }
  });

  it('rejects an invalid document type with a 400', async () => {
    await expect(mockTransport('/student/kyc?document_type=pan', {method: 'POST'})).rejects.toMatchObject({status: 400});
  });
});
