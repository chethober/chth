import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input } from '@chth/ui';
import { apiJson } from '../../../offline.ts';

export default function GymModulePanel() {
  const [exercises, setExercises] = useState<Record<string, any>[]>([]);
  const [programs, setPrograms] = useState<Record<string, any>[]>([]);
  const [title, setTitle] = useState('');
  const [exName, setExName] = useState('');

  const load = () => {
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/gym/exercises').then((r) => setExercises(r.data ?? [])).catch(() => {});
    void apiJson<{ programs: Record<string, any>[] }>('/api/modules/gym/programs').then((r) => setPrograms(r.programs ?? [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card title="Fitness Programs & Exercises" subtitle="GIF animations load from shared GYM_CDN_BASE_URL (zero Worker bloat)">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void apiJson('/api/modules/gym/exercises', {
                method: 'POST',
                body: JSON.stringify({ name: exName, muscle_group: 'full_body', gif_path: '0003.gif' }),
              }).then(() => { setExName(''); load(); });
            }}
            style={{ display: 'flex', gap: 8, alignItems: 'end' }}
          >
            <Field label="Add Exercise"><Input value={exName} onChange={(e) => setExName(e.target.value)} placeholder="Barbell Squat" /></Field>
            <Button variant="primary" type="submit">Add</Button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void apiJson('/api/modules/gym/programs', {
                method: 'POST',
                body: JSON.stringify({ title, goal: 'hypertrophy', weeks: 6 }),
              }).then(() => { setTitle(''); load(); });
            }}
            style={{ display: 'flex', gap: 8, alignItems: 'end' }}
          >
            <Field label="New Program"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="6-Week Hypertrophy" /></Field>
            <Button type="submit" variant="secondary">Create Program</Button>
          </form>
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          {programs.map((p) => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
              <strong>{p.title}</strong>
              <Badge tone="accent">{p.weeks} weeks · {p.difficulty}</Badge>
            </div>
          ))}
          {exercises.map((ex) => (
            <div key={ex.id} style={{ fontSize: 13, opacity: 0.85 }}>
              {ex.name} ({ex.muscle_group}) {ex.gif_url ? `· ${ex.gif_url}` : ''}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
