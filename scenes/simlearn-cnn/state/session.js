let current;
export const registerSession = (session) => { current = session; };
export const currentSession = () => current;
export const releaseSession = (session) => { if (current === session) current = undefined; };
