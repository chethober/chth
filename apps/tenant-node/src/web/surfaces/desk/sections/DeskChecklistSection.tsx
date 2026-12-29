import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  ChthCombobox,
  ChthSelect,
  Field,
  Input,
  Notice,
  Segmented,
  useUiTranslator,
} from '@chth/ui';
import type { StaffMember } from '@chth/types';
import { CheckCircle2, Circle, Trash2 } from 'lucide-react';
import { apiJson } from '../../../offline.ts';

interface TaskRow {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  assigned_staff_id: string | null;
  completed_at: string | null;
  created_at: string;
}

export function DeskChecklistSection({ staff }: { staff: StaffMember[] }) {
  const tr = useUiTranslator();
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [filterCat, setFilterCat] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'completed'>('all');
  const [form, setForm] = useState({ title: '', category: 'Opening', priority: 'medium', assigned_staff_id: '' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadTasks = async () => {
    try {
      const res = await apiJson<{ data: TaskRow[] }>('/api/tasks');
      setTasks(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    }
  };

  useEffect(() => {
    void loadTasks();
  }, []);

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await apiJson('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          category: form.category,
          priority: form.priority,
          assigned_staff_id: form.assigned_staff_id || null,
        }),
      });
      setForm((f) => ({ ...f, title: '' }));
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleTask = async (task: TaskRow) => {
    const next = task.status === 'completed' ? 'pending' : 'completed';
    setError(null);
    try {
      await apiJson(`/api/tasks/${encodeURIComponent(task.id)}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: next }),
      });
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    }
  };

  const deleteTask = async (id: string) => {
    setError(null);
    try {
      await apiJson(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    }
  };

  const staffNameById = new Map(staff.map((s) => [s.id, s.name]));
  const visible = tasks.filter((t) => {
    if (filterCat && t.category !== filterCat) return false;
    if (filterStatus !== 'all' && t.status !== filterStatus) return false;
    return true;
  });

  return (
    <Card title={tr('Daily Checklist')}>
      {error && <div style={{ marginBottom: 10 }}><Notice tone="danger">{error}</Notice></div>}

      <form onSubmit={(e) => void addTask(e)} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end', marginBottom: 14 }}>
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          <Field label={tr('Task title')}>
            <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
          </Field>
        </div>
        <Field label={tr('Category')}>
          <ChthSelect
            value={form.category}
            onChange={(v) => setForm((f) => ({ ...f, category: v }))}
            options={[
              { value: 'Opening', label: tr('Opening') },
              { value: 'Service', label: tr('Service') },
              { value: 'Cleaning', label: tr('Cleaning') },
              { value: 'Closing', label: tr('Closing') },
            ]}
          />
        </Field>
        <Field label={tr('Priority')}>
          <ChthSelect
            value={form.priority}
            onChange={(v) => setForm((f) => ({ ...f, priority: v }))}
            options={[
              { value: 'low', label: tr('Low priority') },
              { value: 'medium', label: tr('Medium priority') },
              { value: 'high', label: tr('High priority') },
            ]}
          />
        </Field>
        <Field label={tr('Assigned to')}>
          <ChthCombobox
            value={form.assigned_staff_id}
            onChange={(v) => setForm((f) => ({ ...f, assigned_staff_id: v }))}
            options={[
              { value: '', label: tr('Unassigned') },
              ...staff.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
        </Field>
        <Button type="submit" variant="primary" disabled={saving} loading={saving}>{tr('Add task')}</Button>
      </form>

      <div className="ws-filter-bar" style={{ marginBlockEnd: 12 }}>
        <Segmented
          label={tr('Daily Checklist')}
          value={filterStatus}
          onChange={(st) => setFilterStatus(st as 'all' | 'pending' | 'completed')}
          options={[
            { value: 'all', label: tr('All'), count: tasks.filter((t) => !filterCat || t.category === filterCat).length },
            { value: 'pending', label: tr('Pending'), count: tasks.filter((t) => (!filterCat || t.category === filterCat) && t.status !== 'completed').length },
            { value: 'completed', label: tr('Completed'), count: tasks.filter((t) => (!filterCat || t.category === filterCat) && t.status === 'completed').length },
          ]}
        />
        <ChthSelect
          aria-label={tr('Category')}
          value={filterCat}
          onChange={setFilterCat}
          options={[
            { value: '', label: tr('All categories') },
            { value: 'Opening', label: tr('Opening') },
            { value: 'Service', label: tr('Service') },
            { value: 'Cleaning', label: tr('Cleaning') },
            { value: 'Closing', label: tr('Closing') },
          ]}
        />
      </div>

      <div style={{ display: 'grid', gap: 10 }}>
        {visible.map((t) => {
          const done = t.status === 'completed';
          const catLabel = tr(t.category);
          const priorityLabel = t.priority === 'high' ? tr('High priority') : t.priority === 'low' ? tr('Low priority') : tr('Medium priority');
          return (
            <div key={t.id} className={`ws-row-card${done ? ' ws-row-card--done' : ''}`}>
              <button
                type="button"
                aria-pressed={done}
                onClick={() => void toggleTask(t)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  minHeight: 44,
                  background: 'transparent',
                  border: 0,
                  padding: 0,
                  cursor: 'pointer',
                  color: 'inherit',
                  textAlign: 'start',
                  flex: '1 1 200px',
                }}
              >
                {done ? <CheckCircle2 width={20} height={20} aria-hidden="true" style={{ color: 'var(--ws-positive, #16a34a)', flexShrink: 0 }} /> : <Circle width={20} height={20} aria-hidden="true" style={{ opacity: 0.65, flexShrink: 0 }} />}
                <div>
                  <div style={{ fontWeight: 700, textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.7 : 1 }}>
                    {t.title}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                    <Badge>{catLabel}</Badge>
                    <Badge tone={t.priority === 'high' ? 'danger' : t.priority === 'low' ? 'neutral' : 'warning'}>{priorityLabel}</Badge>
                    {t.assigned_staff_id && <Badge tone="accent">{staffNameById.get(t.assigned_staff_id) || t.assigned_staff_id}</Badge>}
                  </div>
                </div>
              </button>
              <Button size="sm" variant="danger-ghost" icon={<Trash2 width={14} height={14} aria-hidden="true" />} onClick={() => void deleteTask(t.id)}>
                {tr('Delete')}
              </Button>
            </div>
          );
        })}
        {visible.length === 0 && <p style={{ opacity: 0.75, margin: 0 }}>{tr('No tasks yet.')}</p>}
      </div>
    </Card>
  );
}
