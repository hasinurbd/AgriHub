import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from 'lucide-react';
import { useDocs } from '../../context/DocsContext';
import { useLanguage } from '../../context/LanguageContext';
import { squarePhoto } from '../../lib/docsStore';
import type { TeamMember } from '../../types/docs';
import { Field } from '../../ui';
import { Confirm } from '../admin/kit';
import { TeamPhoto } from './TeamShowcaseGrid';

export default function TeamEditor() {
  const { docs, editTeam } = useDocs();
  const { tr } = useLanguage();
  const team = docs.draft.team;
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const edit = (id: string, patch: Partial<TeamMember>) => editTeam({ members: team.members.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  const move = (i: number, by: -1 | 1) => {
    const members = [...team.members];
    [members[i], members[i + by]] = [members[i + by], members[i]];
    editTeam({ members });
  };
  const add = () => {
    const id = `tm-${Date.now()}`;
    editTeam({ members: [...team.members, { id, fullName: '', role: '', roleBn: '', email: '', avatarUrl: '', bio: '', bioBn: '' }] });
    requestAnimationFrame(() => { document.querySelector<HTMLInputElement>(`[data-member="${id}"] input:not([type=file])`)?.focus(); });
  };
  const photo = async (id: string, input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      edit(id, { avatarUrl: await squarePhoto(file) });
    } catch {
      setPhotoError(id);
    }
  };
  const icon = 'rounded-xl grid size-11 place-items-center text-ink-3 hover:text-ink disabled:opacity-30';

  return (
    <div className="rounded-xl border border-line bg-surface">
      <div className="grid gap-5 border-b border-line p-4 sm:p-6 lg:grid-cols-3">
        <Field label={tr('Team name', 'দলের নাম')}>{(p) => <input {...p} className="agri-input" value={team.name} onChange={(e) => editTeam({ name: e.target.value })} />}</Field>
        <Field label={tr('One line about the team', 'দল নিয়ে একটি কথা')}>{(p) => <input {...p} className="agri-input" value={team.line} onChange={(e) => editTeam({ line: e.target.value })} />}</Field>
        <Field label={tr('The same line in Bangla', 'কথাটি বাংলায়')}>{(p) => <input {...p} lang="bn" className="agri-input" value={team.lineBn} onChange={(e) => editTeam({ lineBn: e.target.value })} />}</Field>
      </div>
      <ul className="divide-y divide-line">
        {team.members.map((m, i) => (
          <li key={m.id} data-member={m.id} className="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:p-6">
            <div className="flex gap-4 sm:block">
              <TeamPhoto member={m} className="w-24 sm:w-full" />
              <div className="flex-1 sm:mt-2">
                <label className="agri-btn agri-btn-secondary agri-btn-sm w-full cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-leaf">
                  <Upload className="size-4" />{tr('Photo', 'ছবি')}
                  <input type="file" accept="image/*" className="sr-only" aria-label={tr(`Photo of ${m.fullName}`, `${m.fullName}-এর ছবি`)} onChange={(e) => void photo(m.id, e.currentTarget)} />
                </label>
                {m.avatarUrl && <button type="button" className="mt-1 min-h-9 w-full text-xs text-ink-3 underline underline-offset-4 hover:text-ink" onClick={() => edit(m.id, { avatarUrl: '' })}>{tr('Remove photo', 'ছবি সরান')}</button>}
                {photoError === m.id && <p role="alert" className="mt-1 text-xs text-chili">{tr('That file is not a picture this browser can open.', 'এই ফাইলটি ছবি হিসেবে খোলা যাচ্ছে না।')}</p>}
              </div>
            </div>
            <div className="min-w-0">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={tr('Name', 'নাম')}>{(p) => <input {...p} className="agri-input" value={m.fullName} onChange={(e) => edit(m.id, { fullName: e.target.value })} />}</Field>
                <Field label={tr('Email', 'ইমেইল')} error={m.email && !/^\S+@\S+\.\S+$/.test(m.email) ? tr('This does not look like an email address.', 'ইমেইল ঠিকানাটি ঠিক মনে হচ্ছে না।') : null}>{(p) => <input {...p} type="email" className="agri-input" value={m.email} onChange={(e) => edit(m.id, { email: e.target.value.trim() })} />}</Field>
                <Field label={tr('Role', 'দায়িত্ব')}>{(p) => <input {...p} className="agri-input" value={m.role} onChange={(e) => edit(m.id, { role: e.target.value })} />}</Field>
                <Field label={tr('Role in Bangla', 'দায়িত্ব, বাংলায়')}>{(p) => <input {...p} lang="bn" className="agri-input" value={m.roleBn} onChange={(e) => edit(m.id, { roleBn: e.target.value })} />}</Field>
                <Field label={tr('What they do', 'কী কাজ করেন')}>{(p) => <textarea {...p} rows={2} className="agri-input" value={m.bio} onChange={(e) => edit(m.id, { bio: e.target.value })} />}</Field>
                <Field label={tr('The same in Bangla', 'একই কথা বাংলায়')}>{(p) => <textarea {...p} lang="bn" rows={2} className="agri-input" value={m.bioBn} onChange={(e) => edit(m.id, { bioBn: e.target.value })} />}</Field>
              </div>
              <div className="-mr-2 mt-2 flex justify-end">
                <button type="button" className={icon} disabled={i === 0} onClick={() => move(i, -1)} aria-label={tr(`Move up: ${m.fullName}`, `ওপরে নিন: ${m.fullName}`)}><ArrowUp className="size-4" /></button>
                <button type="button" className={icon} disabled={i === team.members.length - 1} onClick={() => move(i, 1)} aria-label={tr(`Move down: ${m.fullName}`, `নিচে নিন: ${m.fullName}`)}><ArrowDown className="size-4" /></button>
                <button type="button" className={`${icon} hover:text-chili`} onClick={() => (m.fullName || m.role || m.email ? setRemoving(m) : editTeam({ members: team.members.filter((x) => x.id !== m.id) }))} aria-label={tr(`Remove ${m.fullName}`, `${m.fullName}-কে সরান`)}><Trash2 className="size-4" /></button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="border-t border-line p-4 sm:px-6"><button type="button" className="agri-btn agri-btn-secondary" onClick={add}><Plus className="size-4" />{tr('Add a person', 'একজন যোগ করুন')}</button></div>
      <Confirm open={Boolean(removing)} title={tr('Remove this person?', 'তাঁকে সরাবেন?')} action={tr('Remove', 'সরান')} onClose={() => setRemoving(null)} onConfirm={async () => { editTeam({ members: team.members.filter((x) => x.id !== removing!.id) }); setRemoving(null); }}>
        <p>{tr(`${removing?.fullName} leaves the draft. Readers see the change when you publish.`, `খসড়া থেকে ${removing?.fullName}-এর নাম বাদ যাবে। প্রকাশ করলে পাঠক বদলটি দেখবেন।`)}</p>
      </Confirm>
    </div>
  );
}
