import React from 'react';
import db from '../db/mockDb';
import { User } from '../db/types';

export interface AuthContextType {
  user: User;
  switchUser: (userId: string) => void;
  updateUserPassport: (passport: NonNullable<User['nailPassport']>) => Promise<void>;
  loading: boolean;
  signOut: () => Promise<void>;
}

export const AuthContext = React.createContext<AuthContextType>({
  user: db.getCurrentUser(),
  switchUser: () => {},
  updateUserPassport: async () => {},
  loading: false,
  signOut: async () => {}
});
