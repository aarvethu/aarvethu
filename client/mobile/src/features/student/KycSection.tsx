/** Student KYC: client/web/src/features/student/kyc-upload.tsx parity (§6.1). */
import React, {useState} from 'react';
import {Alert, Linking, Pressable, StyleSheet, Text, View} from 'react-native';
import {LuminaBadge, LuminaCard} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {pickDocument, type PickedDocument} from '@mobile/native/document-picker';
import {useKYCDocuments, useUploadKYC} from './hooks';

// Uploadable document types (user-directed 2026-11-03: Aadhaar, passport and the
// 10th/12th marksheets). The server is the single source of truth and rejects
// anything else (migration 093, kyc_model.go).
export const KYC_DOCUMENT_TYPES = [
  {value: 'aadhaar', label: 'Aadhaar card'},
  {value: 'passport', label: 'Passport'},
  {value: 'tenth_marksheet', label: '10th marksheet'},
  {value: 'twelfth_marksheet', label: '12th marksheet'},
] as const;

// Display labels include the retired types so an audited row still shows its real
// name in the history list (those rows are preserved and can no longer be uploaded).
const KYC_TYPE_LABEL: Record<string, string> = {
  aadhaar: 'Aadhaar card',
  passport: 'Passport',
  tenth_marksheet: '10th marksheet',
  twelfth_marksheet: '12th marksheet',
  pan: 'PAN card',
  voter_id: 'Voter ID',
  driving_license: 'Driving licence',
  other: 'Other government ID',
};

export function kycTypeLabel(value: string): string {
  return KYC_TYPE_LABEL[value] || 'Document';
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = /^application\/pdf$|^image\/(jpeg|png|webp)$/;
const ALLOWED_EXT = /\.(pdf|jpe?g|png|webp)$/i;

function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export function KycSection() {
  const {data, isLoading} = useKYCDocuments();
  const upload = useUploadKYC();
  const [open, setOpen] = useState(false);
  const [documentType, setDocumentType] = useState<string>('aadhaar');
  const [file, setFile] = useState<PickedDocument | null>(null);
  const [error, setError] = useState('');
  const documents = data?.documents || [];
  const current = documents.find((d: any) => d.is_current);
  const history = documents.filter((d: any) => !d.is_current);

  function reset() {setFile(null); setError('');}
  function close() {if (upload.isPending) {return;} reset(); setOpen(false);}

  async function choose() {
    setError('');
    try {
      const picked = await pickDocument();
      if (!picked) {return;}
      if (!ALLOWED_MIME.test(picked.type) || !ALLOWED_EXT.test(picked.name)) {setFile(null); setError('Use a PDF, JPG, PNG or WEBP file.'); return;}
      if (picked.size > MAX_BYTES) {setFile(null); setError('File must be 10MB or smaller.'); return;}
      setFile(picked);
    } catch (err) {setError(err instanceof Error ? err.message : 'Could not pick a file.');}
  }

  async function submit() {
    if (!file) {setError('Choose a document to upload.'); return;}
    setError('');
    try {
      const res = await upload.mutateAsync({file, documentType});
      notify(res.message || 'KYC document uploaded.');
      reset();
      setOpen(false);
    } catch (err) {setError(err instanceof Error ? err.message : 'Upload failed. Please try again.');}
  }

  function notify(message: string) {Alert.alert('KYC', message);}

  return (
    <LuminaCard>
      <View style={styles.head}>
        <View style={styles.headCopy}>
          <Text style={styles.title}>KYC Documents</Text>
          <Text style={styles.copy}>Upload an Aadhaar card, passport or 10th/12th marksheet for admission verification. One document is current at a time — uploading a new one replaces it (the previous is kept for audit). Optional now — required when you accept an offer.</Text>
        </View>
        <Pressable style={styles.primary} onPress={() => setOpen(value => !value)}>
          <Text style={styles.primaryText}>{current ? 'Replace document' : 'Upload document'}</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <Text style={styles.copy}>Loading...</Text>
      ) : current ? (
        <View style={styles.tile}>
          <View style={styles.tileCopy}>
            <View style={styles.tileTitleRow}>
              <Text style={styles.tileTitle}>{kycTypeLabel(current.document_type)}</Text>
              <LuminaBadge label={current.is_verified ? 'Verified' : 'Pending verification'} tone={current.is_verified ? 'success' : 'action'}/>
            </View>
            <Text style={styles.meta}>{current.file_name} · {bytes(current.file_size)} · uploaded {String(current.created_at).slice(0, 10)}</Text>
          </View>
          {current.url ? <Pressable onPress={() => {void Linking.openURL(current.url);}}><Text style={styles.link}>View</Text></Pressable> : null}
        </View>
      ) : (
        <View style={styles.empty}><Text style={styles.copy}>No document uploaded yet.</Text></View>
      )}

      {history.length > 0 && (
        <View style={styles.history}>
          <Text style={styles.historyTitle}>Previous uploads (kept for audit)</Text>
          {history.map((d: any) => <Text key={d.id} style={styles.meta}>{kycTypeLabel(d.document_type)} · {d.file_name} · {String(d.created_at).slice(0, 10)}</Text>)}
        </View>
      )}

      {open && (
        <View style={styles.uploader}>
          <Text style={styles.label}>Document type</Text>
          <View style={styles.chips}>
            {KYC_DOCUMENT_TYPES.map(type => (
              <Pressable key={type.value} style={[styles.chip, documentType === type.value && styles.selected]} disabled={upload.isPending} onPress={() => setDocumentType(type.value)}>
                <Text style={[styles.chipText, documentType === type.value && styles.selectedText]}>{type.label}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable style={styles.choose} disabled={upload.isPending} onPress={() => {void choose();}}>
            <Text style={styles.chooseText}>{file ? 'Choose a different file' : 'Choose a file'}</Text>
          </Pressable>
          {file && <View style={styles.file}><Text style={styles.tileTitle}>{file.name}</Text><Text style={styles.meta}>{bytes(file.size)}</Text></View>}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable style={styles.ghost} disabled={upload.isPending} onPress={close}><Text style={styles.ghostText}>Cancel</Text></Pressable>
            <Pressable style={[styles.primary, (upload.isPending || !file) && styles.disabled]} disabled={upload.isPending || !file} onPress={() => {void submit();}}>
              <Text style={styles.primaryText}>{upload.isPending ? 'Uploading...' : 'Upload document'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </LuminaCard>
  );
}

const styles = StyleSheet.create({
  head: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12},
  headCopy: {flex: 1, minWidth: 220},
  title: {fontSize: 24, fontWeight: '600', color: L.foreground},
  copy: {fontSize: 14, lineHeight: 21, color: L.mutedForeground, marginTop: 6},
  meta: {fontSize: 11, color: L.mutedForeground, marginTop: 4},
  tile: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 16, borderWidth: 1, borderColor: L.border, borderRadius: 16, padding: 16},
  tileCopy: {flex: 1, minWidth: 0},
  tileTitleRow: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8},
  tileTitle: {fontSize: 14, fontWeight: '600', color: L.foreground},
  link: {fontSize: 12, fontWeight: '700', color: L.primary},
  empty: {marginTop: 16, borderRadius: 16, backgroundColor: L.muted, padding: 16},
  history: {marginTop: 16},
  historyTitle: {fontSize: 12, fontWeight: '800', letterSpacing: 0.5, color: L.mutedForeground},
  uploader: {marginTop: 16, borderTopWidth: 1, borderColor: L.border, paddingTop: 16},
  label: {fontSize: 12, fontWeight: '700', color: L.mutedForeground, marginBottom: 8},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {paddingHorizontal: 14, minHeight: 40, borderRadius: 20, borderWidth: 1, borderColor: L.border, alignItems: 'center', justifyContent: 'center'},
  selected: {backgroundColor: 'rgba(0,82,204,0.08)', borderColor: T.trust},
  chipText: {fontSize: 13, color: L.mutedForeground, fontWeight: '600'},
  selectedText: {color: T.trust},
  choose: {minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: T.trust, backgroundColor: L.card, alignItems: 'center', justifyContent: 'center', marginTop: 14},
  chooseText: {color: T.trust, fontWeight: '700'},
  file: {marginTop: 12, borderWidth: 1, borderColor: L.border, borderRadius: 16, padding: 12},
  error: {fontSize: 12, color: '#B91C1C', marginTop: 12},
  actions: {flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16},
  ghost: {minHeight: 48, borderRadius: 14, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center'},
  ghostText: {color: L.mutedForeground, fontWeight: '700'},
  primary: {minHeight: 48, borderRadius: 14, backgroundColor: T.trust, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start'},
  primaryText: {color: L.card, fontWeight: '700'},
  disabled: {opacity: 0.5},
});
