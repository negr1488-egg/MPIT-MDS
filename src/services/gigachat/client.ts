// /src/services/gigachat/client.ts

interface ParsedTask {
  title: string;
  subject?: string;
  description?: string;
  priority: 'low' | 'medium' | 'high';
  deadline?: string;
}

interface TaskSteps {
  steps: string[];
  estimatedTotalHours?: number;
}

/**
 * Пытаемся достучаться до серверного API.
 * Если API недоступен или ответ не JSON – возвращаем null.
 */
async function tryApi(path: string, body: unknown): Promise<Response | null> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const contentType = response.headers.get('content-type');
    if (!response.ok || !contentType || !contentType.includes('application/json')) {
      return null;
    }
    return response;
  } catch {
    return null;
  }
}

/* ---------- локальный fallback – работает всегда ---------- */

function localParse(rawText: string): ParsedTask {
  console.log('[client] Using local parse for:', rawText);
  const lower = rawText.toLowerCase();
  let priority: ParsedTask['priority'] = 'medium';
  if (lower.includes('срочно') || lower.includes('важно') || lower.includes('завтра')) {
    priority = 'high';
  } else if (lower.includes('можно позже') || lower.includes('не горит') || lower.includes('не срочно')) {
    priority = 'low';
  }

  const words = rawText.trim().split(/\s+/);
  const title = words.length > 5 ? words.slice(0, 5).join(' ') + '…' : rawText.trim();

  const subjectsMap: Record<string, string> = {
    алгебра: 'Алгебра',
    геометрия: 'Геометрия',
    русский: 'Русский язык',
    литература: 'Литература',
    физика: 'Физика',
    химия: 'Химия',
    биология: 'Биология',
    история: 'История',
    география: 'География',
    информатика: 'Информатика',
    английский: 'Английский язык',
  };
  let subject: string | undefined;
  for (const [key, value] of Object.entries(subjectsMap)) {
    if (lower.includes(key)) {
      subject = value;
      break;
    }
  }

  const descriptionWords = words.length > 5 ? words.slice(5).join(' ') : undefined;
  return { title, subject, description: descriptionWords, priority };
}

function localSteps(payload: { title: string; subject?: string; description?: string }): TaskSteps {
  return {
    steps: [
      'Прочитай условие и пойми, что требуется',
      'Собери необходимые материалы (учебник, тетрадь, конспект)',
      payload.subject
        ? `Выполни основную работу по предмету «${payload.subject}»`
        : 'Выполни основную часть задания',
      'Проверь правильность и оформи результат',
    ],
    estimatedTotalHours: 1.5,
  };
}

/* ---------- экспортируемые функции ---------- */

export async function parseTask(rawText: string): Promise<ParsedTask> {
  // Сначала пытаемся вызвать серверную функцию (работает только на Vercel)
  const response = await tryApi('/api/ai/task-parse', { text: rawText });
  if (response) {
    try {
      const data = await response.json();
      console.log('[client] Got API response:', data);
      return {
        title: data.title || '',
        subject: data.subject || undefined,
        description: data.description || undefined,
        priority: data.priority || 'medium',
        deadline: data.deadline || undefined,
      };
    } catch {}
  }
  // Если сервер недоступен или ответ не JSON – используем локальный парсинг
  return localParse(rawText);
}

export async function buildTaskSteps(
  payload: { title: string; subject?: string; description?: string }
): Promise<TaskSteps> {
  const response = await tryApi('/api/ai/task-steps', payload);
  if (response) {
    try {
      return await response.json();
    } catch {}
  }
  return localSteps(payload);
}

export async function sendChatMessage(messages: { role: 'user' | 'assistant'; content: string }[]) {
  const response = await tryApi('/api/ai/chat', { messages });
  if (response) {
    try {
      const data = await response.json();
      return data.reply as string;
    } catch {}
  }
  return 'Извини, чат пока недоступен. Попробуй позже.';
}