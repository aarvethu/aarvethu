import NativeDocumentPicker from './specs/NativeDocumentPicker';
import {isMockTransport, nativeModule} from './capability';

export type PickedDocument = {uri: string; name: string; type: string; size: number};

const MOCK: PickedDocument = {uri: 'file:///mock/aadhaar.pdf', name: 'aadhaar.pdf', type: 'application/pdf', size: 12345};
const module = () => nativeModule('DocumentPicker', 'documentPicker', NativeDocumentPicker);

/**
 * OS document picker facade. Returns the picked file's uri/name/type/size, or
 * null when the user cancels. Native owns OS access only — validation, pricing
 * and eligibility stay on the server (AGENTS.md §3.12). The mock sandbox returns
 * the documented `aadhaar.pdf` fixture so the dev loop works without a picker.
 */
export async function pickDocument(): Promise<PickedDocument | null> {
  if (isMockTransport()) {
    return MOCK;
  }
  const native = module();
  if (!native) {
    return MOCK;
  }
  const value = await native.pickDocument();
  if (!value) {
    return null;
  }
  try {
    const data = JSON.parse(value) as Partial<PickedDocument>;
    return {
      uri: String(data.uri ?? ''),
      name: String(data.name ?? ''),
      type: String(data.type ?? ''),
      size: Number(data.size ?? 0),
    };
  } catch {
    return null;
  }
}
