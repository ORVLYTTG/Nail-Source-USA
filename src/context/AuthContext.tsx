import React, { useState, useEffect } from 'react';
import db from '../db/mockDb';
import { User } from '../db/types';
import { authService } from '../services/auth';
import { isLocalDemoMode, supabase } from '../lib/supabase';
import { AuthContext } from './auth-context';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User>(db.getCurrentUser());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isLocalDemoMode) {
      setLoading(false);
      return;
    }

    // 1. Session check to restore real active user session
    const getSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const profile = await authService.getUserProfile(session.user.id);
          setUser(profile);
        }
      } catch {
        console.warn("No active Supabase session, using mock sandbox user.");
      } finally {
        setLoading(false);
      }
    };
    getSession();

    // 2. Auth state subscription
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        try {
          const profile = await authService.getUserProfile(session.user.id);
          setUser(profile);
        } catch (error) {
          console.warn('Unable to load the authenticated user profile.', error);
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const switchUser = (userId: string) => {
    // DEVELOPMENT ONLY - Sandbox switcher bypass
    if (import.meta.env.DEV) {
      db.setCurrentUser(userId);
      const updated = db.getCurrentUser();
      setUser(updated);
      db.recordEvent('user_switched', { targetUserId: userId, roles: updated.roles });
    } else {
      console.warn("Sandbox switches are disabled in Production environment.");
    }
  };

  const updateUserPassport = async (passport: NonNullable<User['nailPassport']>) => {
    const users = db.getUsers();
    const idx = users.findIndex(u => u.id === user.id);
    if (idx !== -1) {
      users[idx].nailPassport = passport;
      db.saveUsers(users);
      setUser({ ...user, nailPassport: passport });
      db.recordEvent('nail_passport_updated');
    }

    if (!isLocalDemoMode) {
      const { error } = await supabase.from('profiles').update({ nail_passport: passport }).eq('id', user.id);
      if (error) throw error;
    }
  };

  const signOut = async () => {
    await authService.signOut();
    const fallback = db.getUsers()[0];
    db.setCurrentUser(fallback.id);
    setUser(fallback);
  };

  return (
    <AuthContext.Provider value={{ user, switchUser, updateUserPassport, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
