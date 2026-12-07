'use client';

import { useEffect, useState } from 'react';
import { ClassroomCelebration, ClassroomRoom, useClassroomChampion } from '../ClassroomRoom';
import { classroomCopy, classroomLanguages } from '../copy';
import { normalizeRoomCode, type ClassroomLocale } from '../protocol';
import { useClassroom } from '../useClassroom';

function Student({ code, locale }: { code: string; locale: ClassroomLocale }) {
  const connection = useClassroom('student', code);
  const event = useClassroomChampion(connection, 'student');
  return <>
    <ClassroomRoom code={code} locale={locale} connection={connection} role="student" />
    <ClassroomCelebration locale={locale} event={event} />
  </>;
}

export default function JoinClassroom() {
  const [code, setCode] = useState('');
  const [locale, setLocale] = useState<ClassroomLocale>('en');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setCode(normalizeRoomCode(params.get('room') ?? ''));
    const lang = params.get('lang');
    if (lang && Object.hasOwn(classroomLanguages, lang)) setLocale(lang as ClassroomLocale);
    setReady(true);
  }, []);

  const chooseLocale = (next: ClassroomLocale) => {
    setLocale(next);
    const url = new URL(window.location.href);
    url.searchParams.set('lang', next);
    window.history.replaceState(null, '', url);
  };

  const t = classroomCopy[locale];
  return <main className="classroom-student-page" lang={locale}>
    <header className="classroom-student-header">
      <a href="/">Chinese Pinyin Online</a>
      <select aria-label={t.language} value={locale} onChange={(event) => chooseLocale(event.target.value as ClassroomLocale)}>
        {Object.entries(classroomLanguages).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select>
    </header>
    {ready && (/^[A-Z2-9]{8}$/.test(code)
      ? <Student code={code} locale={locale} />
      : <div className="classroom-room-empty"><h1>{t.live}</h1><p>{t.roomMissing}</p></div>)}
  </main>;
}
