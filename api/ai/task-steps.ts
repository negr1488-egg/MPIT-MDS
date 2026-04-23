// api/ai/task-steps.ts
const GIGACHAT_TOKEN = process.env.GIGACHAT_API_TOKEN;
const GIGACHAT_API = 'https://gigachat.devices.sberbank.ru/api/v1/chat/completions';

interface TaskSteps {
  steps: string[];
  estimatedTotalHours?: number;
}

function fallbackSteps(payload: { title: string; subject?: string; description?: string }): TaskSteps {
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

export default async function handler(request: Request) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  try {
    const { title, subject, description } = await request.json();
    if (!title) {
      return new Response(JSON.stringify({ error: 'title is required' }), { status: 400 });
    }

    const prompt = [
      `Название: ${title || ''}`,
      subject ? `Предмет: ${subject}` : '',
      description ? `Описание: ${description}` : '',
    ].filter(Boolean).join('\n');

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
            content: 'Ты помощник ученика. Разбей задачу на простые шаги (не более 5). Ответь строго JSON в формате: { "steps": ["шаг 1", "шаг 2", ...] }',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('GigaChat steps error:', response.status, errorText);
      return new Response(JSON.stringify(fallbackSteps({ title, subject, description })), { status: 200 });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (content) {
      try {
        const parsed = JSON.parse(content);
        return new Response(JSON.stringify(parsed), { status: 200 });
      } catch {}
    }

    return new Response(JSON.stringify(fallbackSteps({ title, subject, description })), { status: 200 });
  } catch (error) {
    console.error('Task-steps handler error:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal Server Error' }), { status: 500 });
  }
}