import React, { useContext, useState } from 'react';
import db from '../db/mockDb';
import { AuthContext } from '../context/auth-context';
import { PrimaryButton } from '../components/UI';

export const ProfileTab: React.FC = () => {
  const { user, switchUser, updateUserPassport } = useContext(AuthContext);
  const [shape, setShape] = useState(user.nailPassport?.preferredShape || 'Almond');
  const [length, setLength] = useState(user.nailPassport?.preferredLength || 'Medium');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSavePassport = async () => {
    try {
      await updateUserPassport({
        preferredShape: shape,
        preferredLength: length,
        favoriteColors: ['Nude', 'Emerald Green', 'Glazed Donut'],
        favoriteStyles: ['Chrome', 'Minimalist French']
      });
      setSuccessMsg('Nail Passport Saved!');
    } catch (error) {
      console.error(error);
      setSuccessMsg('Nail Passport could not be saved.');
    }
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const usersList = db.getUsers();

  return (
    <div className="flex flex-col h-full bg-zinc-950 px-4 pt-4 overflow-y-auto pb-8">
      {/* Header */}
      <div className="flex items-center gap-4 border-b border-zinc-900 pb-4 mb-5">
        <img src={user.avatar} alt={user.name} className="w-16 h-16 rounded-full object-cover border border-zinc-800" />
        <div>
          <h2 className="text-lg font-bold text-zinc-100">{user.name}</h2>
          <p className="text-xs text-zinc-500">{user.email}</p>
          <div className="flex gap-1.5 mt-1.5 flex-wrap">
            {user.roles.map(r => (
              <span key={r} className="text-[9px] bg-zinc-900 border border-zinc-850 px-2 py-0.5 rounded text-zinc-400 font-semibold tracking-wider">
                {r}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Role Switching Sandbox Selector */}
      <div className="bg-rose-500/5 border border-rose-500/10 rounded-xl p-4 mb-5">
        <h3 className="text-xs font-bold text-rose-400 uppercase tracking-wider mb-2">🎭 Sandbox Role Switcher</h3>
        <p className="text-[11px] text-zinc-400 leading-relaxed mb-3">
          Swap context instantly to test the dashboard, booking notification workflows, and portals.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {usersList.map(u => (
            <button
              key={u.id}
              onClick={() => switchUser(u.id)}
              className={`py-2 px-3 rounded-lg text-[10px] font-bold border transition text-left truncate flex items-center justify-between ${
                user.id === u.id
                  ? 'border-rose-500 bg-rose-500/10 text-rose-300'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700'
              }`}
            >
              <span>{u.name}</span>
              <span className="text-[8px] bg-zinc-800 px-1 py-0.2 rounded text-zinc-500">{u.roles[0]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Nail Passport Section */}
      <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 flex flex-col gap-4">
        <div>
          <h3 className="text-sm font-bold text-zinc-200">💅 Nail Passport</h3>
          <p className="text-xs text-zinc-500 mt-0.5">Let technicians know your preferences instantly.</p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-zinc-500 font-medium block mb-1">Preferred Shape</label>
            <select
              value={shape}
              onChange={(e) => setShape(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 text-zinc-300 rounded-lg p-2.5 outline-none focus:border-rose-500/40"
            >
              <option>Almond</option>
              <option>Square</option>
              <option>Coffin</option>
              <option>Stiletto</option>
              <option>Oval</option>
            </select>
          </div>
          <div>
            <label className="text-zinc-500 font-medium block mb-1">Preferred Length</label>
            <select
              value={length}
              onChange={(e) => setLength(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 text-zinc-300 rounded-lg p-2.5 outline-none focus:border-rose-500/40"
            >
              <option>Short</option>
              <option>Medium</option>
              <option>Long</option>
              <option>Extra Long</option>
            </select>
          </div>
        </div>

        <PrimaryButton label="Save Passport Preferences" onClick={handleSavePassport} />
        {successMsg && <p className="text-xs text-emerald-400 text-center font-bold animate-pulse">{successMsg}</p>}
      </div>
    </div>
  );
};
