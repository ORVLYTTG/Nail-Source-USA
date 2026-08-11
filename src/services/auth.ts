import { isLocalDemoMode, supabase } from '../lib/supabase';
import db from '../db/mockDb';
import { User } from '../db/types';

export const authService = {
  // Simulates login but attempts real Supabase sign-in if connected
  async signIn(email: string, password = 'password123'): Promise<User> {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      // Load profile info & roles from DB
      const userProfile = await this.getUserProfile(data.user.id);
      db.setCurrentUser(userProfile.id);
      return userProfile;
    } catch (err) {
      if (!isLocalDemoMode) throw err;
      // Local fallback is restricted to an explicitly unconfigured development build.
      console.warn("Supabase auth failed, falling back to local simulation:", err);
      const mockUsers = db.getUsers();
      const match = mockUsers.find(u => u.email === email) || mockUsers[0];
      db.setCurrentUser(match.id);
      return match;
    }
  },

  async signUp(email: string, name: string, password = 'password123'): Promise<User> {
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      if (!data.user) throw new Error("Sign up failed");

      // Create profile record
      const newProfile = {
        id: data.user.id,
        name,
        email,
        roles: ['CUSTOMER' as const],
        avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150'
      };

      const { error: pErr } = await supabase.from('profiles').insert({
        id: newProfile.id,
        name: newProfile.name,
        email: newProfile.email,
        avatar_url: newProfile.avatar
      });
      if (pErr) throw pErr;

      // Assign role
      await supabase.from('user_roles').insert({
        user_id: newProfile.id,
        role: 'CUSTOMER'
      });

      return newProfile;
    } catch (err) {
      if (!isLocalDemoMode) throw err;
      console.warn("Supabase signup failed, simulating locally:", err);
      const id = 'u_' + Date.now();
      const newMock: User = { id, name, email, roles: ['CUSTOMER'] };
      const users = db.getUsers();
      users.push(newMock);
      db.saveUsers(users);
      db.setCurrentUser(id);
      return newMock;
    }
  },

  async signOut() {
    await supabase.auth.signOut().catch(() => {});
  },

  async getUserProfile(userId: string): Promise<User> {
    const { data: profile, error: pErr } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (pErr || !profile) throw pErr || new Error("Profile not found");

    const { data: roles, error: rErr } = await supabase.from('user_roles').select('role').eq('user_id', userId);
    if (rErr) throw rErr;

    return {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      roles: roles.map((r: any) => r.role),
      avatar: profile.avatar_url,
      nailPassport: profile.nail_passport
    };
  }
};
