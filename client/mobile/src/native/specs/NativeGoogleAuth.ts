import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/**
 * Codegen contract for native Google sign-in (Android Credential Manager /
 * iOS Google Sign-In SDK). The OS pops up the account picker and returns a
 * Google ID-token JWT; complex payloads cross the boundary as a JSON string
 * so the contract stays primitive-only (AGENTS.md §3.12).
 *
 * Resolves { idToken: string; email: string } as a JSON string, or rejects
 * with a native error when the user cancels or sign-in fails.
 */
export interface Spec extends TurboModule {
  signInWithGoogle(serverClientId: string, iosClientId?: string): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('GoogleAuth');
