export type AuthContext = {
  userId: string;
  sessionId: string;
  roles: string[];
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
