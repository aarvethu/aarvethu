import { createContext } from 'react';

/** Enabled only around public chrome/content, never around role consoles. */
export const PublicIconContext = createContext(false);