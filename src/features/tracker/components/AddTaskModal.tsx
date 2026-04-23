import React, { useEffect, useState, useRef } from 'react';
import { X, LoaderCircle, Paperclip, Trash2, Sparkles } from 'lucide-react';
import type { CreateTaskInput } from '../hooks/useTasks';
import type { TaskRoleOwner } from '../types/task';
import { parseTask, buildTaskSteps } from '../../../services/gigachat/client';

interface AddTaskModalProps {
  open: boolean;
  onClose: () => void;
  onAddTask: (input: CreateTaskInput) => Promise<void>;
  defaultCreatedBy?: TaskRoleOwner;
  selectedStudentId?: string;
  students?: { id: string; full_name: string | null }[];
}

function AddTaskModalComponent({
  open,
  onClose,
  onAddTask,
  defaultCreatedBy = 'student',
  selectedStudentId = '',
  students = [],
}: AddTaskModalProps) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [deadline, setDeadline] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [studentId, setStudentId] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // GigaChat
  const [rawInput, setRawInput] = useState('');
  const [aiSteps, setAiSteps] = useState<string[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const isTeacher = defaultCreatedBy === 'teacher';
  const titleInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previousOpen = useRef(open);

  // сброс формы при открытии
  useEffect(() => {
    if (open && !previousOpen.current) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(18, 0, 0, 0);
      setDeadline(tomorrow.toISOString().slice(0, 16));
      setError('');
      setTitle('');
      setSubject('');
      setPriority('medium');
      setDescription('');
      setFiles([]);
      setRawInput('');
      setAiSteps([]);
      if (isTeacher) {
        setStudentId(selectedStudentId || (students.length > 0 ? students[0].id : ''));
      } else {
        setStudentId('');
      }
      setIsSubmitting(false);
      requestAnimationFrame(() => {
        titleInputRef.current?.focus();
      });
    }
    previousOpen.current = open;
  }, [open, isTeacher, selectedStudentId, students]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setFiles(Array.from(e.target.files));
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async () => {
    if (!title.trim()) { setError('Введите название'); return; }
    if (!deadline) { setError('Укажите дедлайн'); return; }
    if (isTeacher && !studentId) { setError('Выберите ученика'); return; }
    setError('');
    setIsSubmitting(true);
    try {
      await onAddTask({
        title: title.trim(),
        subject: subject.trim() || undefined,
        description: description.trim() || undefined,
        deadline: new Date(deadline).toISOString(),
        priority,
        createdBy: defaultCreatedBy,
        studentId: isTeacher ? studentId : undefined,
        attachments: files,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать задачу');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open) return null;

  // Обработчик для кнопки ИИ (выделил отдельно для наглядности)
  const handleAiParse = async () => {
    if (!rawInput.trim()) return;
    setIsAiLoading(true);
    try {
      console.log('[AddTaskModal] Parsing input:', rawInput.trim());
      const parsed = await parseTask(rawInput.trim());
      console.log('[AddTaskModal] Parsed result:', parsed);

      // Заполняем поля в любом случае, даже если parsed пустой
      setTitle(parsed.title || 'Новая задача');
      if (parsed.subject) setSubject(parsed.subject);
      if (parsed.description) setDescription(parsed.description);
      setPriority(parsed.priority || 'medium');

      // Этапы
      const stepsResult = await buildTaskSteps({
        title: parsed.title,
        subject: parsed.subject ?? '',
        description: parsed.description ?? '',
      });
      console.log('[AddTaskModal] Steps result:', stepsResult);
      setAiSteps(stepsResult.steps || []);
    } catch (err) {
      console.error('[AddTaskModal] AI error:', err);
      // Если даже локальный парсинг провалился, заполняем хоть чем-то
      setTitle(rawInput.trim());
      setAiSteps([]);
    } finally {
      setIsAiLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/40 p-4 backdrop-blur-sm">
      <div className="my-6 w-full max-w-2xl rounded-[32px] border border-white/70 bg-white p-6 shadow-[0_30px_80px_rgba(15,23,42,0.18)]">
        <div className="flex items-start justify-between">
          <h2 className="text-2xl font-semibold">Новая задача</h2>
          <button onClick={onClose} className="rounded-2xl bg-slate-100 p-3 hover:bg-slate-200" disabled={isSubmitting} aria-label="Закрыть">
            <X className="h-5 w-5" />
          </button>
        </div>

        {isTeacher && (
          <div className="mt-6 rounded-[28px] bg-slate-50 p-5">
            <label className="text-sm font-medium">Ученик</label>
            <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="mt-3 h-12 w-full rounded-2xl border bg-white px-4 focus:border-slate-400 focus:outline-none" disabled={isSubmitting}>
              <option value="">Выберите</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name}</option>
              ))}
            </select>
          </div>
        )}

        {/* Блок ИИ */}
        <div className="mt-6 rounded-[28px] bg-gradient-to-r from-violet-50 to-indigo-50 p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            <label className="text-sm font-medium text-slate-900">Быстрый ввод через ИИ</label>
          </div>
          <p className="mt-1 text-xs text-slate-500">Вставьте текст задания, и StudyBuddy сам заполнит поля.</p>
          <textarea
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="Например: «Доделать задачу 245 по алгебре к завтра, срочно»"
            rows={2}
            className="mt-2 w-full rounded-2xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-indigo-400"
            disabled={isAiLoading || isSubmitting}
          />
          <button
            onClick={handleAiParse}
            disabled={isAiLoading || !rawInput.trim()}
            className="mt-2 inline-flex items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {isAiLoading ? (
              <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Анализируем…</>
            ) : (
              <><Sparkles className="mr-2 h-4 w-4" /> Распознать через ИИ</>
            )}
          </button>

          {aiSteps.length > 0 && (
            <div className="mt-3 rounded-2xl bg-white/60 p-3">
              <p className="text-xs font-medium text-indigo-800">Предложенные этапы:</p>
              <ul className="mt-1 list-inside list-decimal text-sm text-indigo-900">
                {aiSteps.map((step, idx) => <li key={idx}>{step}</li>)}
              </ul>
            </div>
          )}
        </div>

        {/* Остальные поля формы */}
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="text-sm font-medium">Название</label>
            <input ref={titleInputRef} value={title} onChange={(e) => setTitle(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border px-4 focus:border-slate-400 focus:outline-none" placeholder="Например: Домашнее задание" disabled={isSubmitting} />
          </div>
          <div>
            <label className="text-sm font-medium">Предмет</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border px-4 focus:border-slate-400 focus:outline-none" placeholder="Математика" disabled={isSubmitting} />
          </div>
          <div>
            <label className="text-sm font-medium">Дедлайн</label>
            <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border px-4 focus:border-slate-400 focus:outline-none" disabled={isSubmitting} />
          </div>
          <div className="md:col-span-2">
            <label className="text-sm font-medium">Приоритет</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className="mt-2 h-12 w-full rounded-2xl border px-4 focus:border-slate-400 focus:outline-none" disabled={isSubmitting}>
              <option value="low">Низкий</option>
              <option value="medium">Средний</option>
              <option value="high">Высокий</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="text-sm font-medium">Описание</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="mt-2 min-h-[100px] w-full rounded-2xl border p-4 focus:border-slate-400 focus:outline-none" placeholder="Подробности..." disabled={isSubmitting} />
          </div>
          <div className="md:col-span-2">
            <label className="text-sm font-medium">Прикрепить файлы</label>
            <div className="mt-2">
              <input ref={fileInputRef} type="file" multiple onChange={handleFileChange} className="hidden" id="file-upload" disabled={isSubmitting} />
              <label htmlFor="file-upload" className="inline-flex h-11 cursor-pointer items-center justify-center rounded-2xl bg-slate-100 px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-200">
                <Paperclip className="mr-2 h-4 w-4" /> Выбрать файлы
              </label>
              {files.length > 0 && (
                <div className="mt-3 space-y-2">
                  {files.map((file, index) => (
                    <div key={index} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2">
                      <span className="text-sm text-slate-700">{file.name}</span>
                      <button type="button" onClick={() => removeFile(index)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {error && <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

        <div className="mt-6 flex gap-3">
          <button onClick={handleSubmit} disabled={isSubmitting} className="inline-flex h-11 items-center rounded-2xl bg-slate-950 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">
            {isSubmitting ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Создание...</> : 'Создать'}
          </button>
          <button onClick={onClose} disabled={isSubmitting} className="inline-flex h-11 items-center rounded-2xl bg-slate-100 px-4 text-sm font-medium hover:bg-slate-200 disabled:opacity-50">Отмена</button>
        </div>
      </div>
    </div>
  );
}

export const AddTaskModal = React.memo(AddTaskModalComponent);