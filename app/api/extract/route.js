import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

export async function POST(request) {
  const formData = await request.formData();
  const file = formData.get('file');

  if (!file) {
    return Response.json({ error: 'No file uploaded' }, { status: 400 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString('base64');

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 4096,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'document',
              source: { type: 'base64', media_type: 'application/pdf', data: base64 },
            },
            {
              type: 'text',
              text: `Extract all assignments, exams, quizzes, and deadlines from this syllabus.
Return ONLY valid JSON with no explanation, no markdown, no code blocks.
Format: { "course_name": "...", "items": [{ "name": "...", "type": "assignment|exam|quiz", "due_date": "YYYY-MM-DD", "due_time": "7:00 PM", "weight_pct": 0 }] }
Rules:
- due_date must be ISO format YYYY-MM-DD. If the syllabus gives no year, use the year of the semester named in the syllabus (for example "Spring 2026" means 2026).
- due_time is the start time as written like "7:00 PM", or null if none is given.
- course_name must be short: the course code and title only, like "PHYS 1010L Physics Lab" or "Math 2300". No semester, no section lists.
- If a date or weight is not stated, use null. Never guess a date.`,
            },
          ],
        },
      ],
    });

    const text = message.content[0].text.replace(/```json|```/g, '').trim();
    return Response.json(JSON.parse(text));
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'Extraction failed' }, { status: 500 });
  }
}