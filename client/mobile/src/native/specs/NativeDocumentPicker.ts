import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/**
 * Codegen contract for the OS document picker (Android ACTION_OPEN_DOCUMENT /
 * iOS UIDocumentPickerViewController). Returns a JSON string of
 * {uri, name, type, size}, or an empty string when the user cancels.
 */
export interface Spec extends TurboModule {
  pickDocument(): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('DocumentPicker');
