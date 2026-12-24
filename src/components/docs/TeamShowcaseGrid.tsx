import { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import type { TeamConfig, TeamMember } from '../../types/docs';

export function TeamPhoto({ member, className = '' }: { member: Pick<TeamMember, 'avatarUrl' | 'fullName'>; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [member.avatarUrl]);
  const initials = member.fullName.trim().split(/\s+/).filter(Boolean).map((w) => [...w][0]).slice(0, 2).join('');
  return member.avatarUrl && !failed ? (
    <img src={member.avatarUrl} alt="" loading="lazy" onError={() => setFailed(true)} className={`aspect-square object-cover ${className}`} />
  ) : (
    <span aria-hidden="true" className={`furrows display grid aspect-square place-items-center bg-sunken text-2xl text-ink-2 ${className}`}>{initials || '?'}</span>
  );
}

export default function TeamList({ team }: { team: TeamConfig }) {
  const { language, tr } = useLanguage();
  const pick = (en: string, bn: string) => (language === 'bn' && bn.trim()) || en;
  if (!team.members.length) return <p className="border-y border-line py-6 text-ink-3">{tr('No one is listed yet.', 'এখনও কারও নাম যোগ করা হয়নি।')}</p>;
  return (
    <div className="my-6">
      {(team.name || team.line) && (
        <p className="mb-4 text-ink-2">
          {language === 'en' && team.name && <span className="font-semibold text-ink">{team.name}. </span>}
          {pick(team.line, team.lineBn)}
        </p>
      )}
      <ul className="divide-y divide-line border-y border-line">
        {team.members.map((m) => (
          <li key={m.id} className="group grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-5 py-5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-x-7">
            <div className="overflow-hidden"><TeamPhoto member={m} className="w-full transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transform-none" /></div>
            <div className="min-w-0">
              <p className="display text-[1.6rem]">{m.fullName}</p>
              <p className="mt-1.5 text-sm font-semibold text-leaf">{pick(m.role, m.roleBn)}</p>
              {pick(m.bio, m.bioBn) && <p className="mt-2 leading-relaxed text-ink-2">{pick(m.bio, m.bioBn)}</p>}
              {m.email && <a href={`mailto:${m.email}`} className="-ml-1 mt-1 inline-flex min-h-11 max-w-full items-center px-1 font-mono text-[13px] text-ink-2 underline decoration-line underline-offset-4 [overflow-wrap:anywhere] hover:text-leaf hover:decoration-leaf">{m.email}</a>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
