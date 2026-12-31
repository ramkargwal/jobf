import { getAuth } from 'firebase/auth';
import { app, registerAuthProvider } from './firebase';

// Loaded only inside the lazy Admin chunk (keeps candidate bundle much smaller).
export const auth = getAuth(app);

registerAuthProvider(() => auth);
