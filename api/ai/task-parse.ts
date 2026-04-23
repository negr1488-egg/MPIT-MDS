// api/ai/task-parse.ts
const GIGACHAT_TOKEN = process.env.GIGACHAT_API_TOKEN;
const GIGACHAT_API = 'https://gigachat.devices.sberbank.ru/api/v1/chat/completions';

interface ParsedTask {
  title: string;
  subject?: string;
  description?: string;
  priority: 'low' | 'medium' | 'high';
  deadline?: string;
}

function fallbackParse(input: string): ParsedTask {
  const normalized = input.toLowerCase();
  const priority = normalized.includes('срочно') || normalized.includes('важно') || normalized.includes('завтра')
    ? 'high'
    : normalized.includes('можно позже') || normalized.includes('не горит')
    ? 'low'
    : 'medium';

  const words = input.trim().split(/\s+/);
  const title = words.length > 5 ? words.slice(0, 5).join(' ') + '…' : input.trim();

  const subjectsMap: Record<string, string> = {
    алгебра: 'Алгебра', геометрия: 'Геометрия', русский: 'Русский язык',
    литература: 'Литература', физика: 'Физика', химия: 'Химия',
    биология: 'Биология', история: 'История', география: 'География',
    информатика: 'Информатика', английский: 'Английский язык',
  };
  let subject: string | undefined;
  for (const [key, value] of Object.entries(subjectsMap)) {
    if (normalized.includes(key)) { subject = value; break; }
  }

  const description = words.length > 5 ? words.slice(5).join(' ') : undefined;
  return { title, subject, description, priority };
}

export default async function handler(request: Request) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  try {
    const { text } = await request.json();
    if (!text) {
      return new Response(JSON.stringify({ error: 'text is required' }), { status: 400 });
    }

    // Пытаемся обратиться к GigaChat
    const response = await fetch(GIGACHAT_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${GIGACHAT_TOKEN}`,
      },
      body: JSON.stringify({
        model: 'GigaChat',
        messages: [
          {
            role: 'system',
            content: 'Ты ассистент для школьных задач. Извлеки из текста: название задачи, предмет, описание, приоритет (low/medium/high). Ответь строго JSON в формате: { "title": "...", "subject": "...", "description": "...", "priority": "..." }',
          },
          { role: 'user', content: text },
        ],
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('GigaChat API error:', response.status, errorText);
      // При ошибке используем fallback
      return new Response(JSON.stringify(fallbackParse(text)), { status: 200 });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (content) {
      try {
        const parsed = JSON.parse(content);
        return new Response(JSON.stringify({ ...parsed, source: 'gigachat' }), { status: 200 });
      } catch {}
    }

    // Если не удалось распарсить JSON – fallback
    return new Response(JSON.stringify(fallbackParse(text)), { status: 200 });
  } catch (error) {
    console.error('Task-parse handler error:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal Server Error' }), { status: 500 });
  }
}