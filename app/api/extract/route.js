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
"adjustments": [{ "kind": "replace_lowest", "source": "Final Exam", "targets": ["Midterm Exam 1", "Midterm Exam 2"] }, { "kind": "drop_lowest", "category": "Quizzes", "count": 2 }]
Rules:
- due_date must be ISO format YYYY-MM-DD. If the syllabus gives no year, use the year of the semester named in the syllabus (for example "Spring 2026" means 2026).
- due_time is the start time as written like "7:00 PM", or null if none is given.
- course_name must be short: the course code and title only, like "PHYS 1010L Physics Lab" or "Math 2300". No semester, no section lists.
- section: if an item applies only to one lecture group or section (like "MWF sections", "TR sections", or "Section 02"), give a short label such as "MWF", "TR", or "Section 02", spelled the same way every time. Otherwise null.
- Before giving a null due_date, check the whole document, including any course schedule, calendar, or table. An item's date is often in the schedule instead of next to its name.
- Include weight_pct whenever the syllabus states it or clearly implies it (for example, if three equal exams share 50% of the grade, each is 16.67).
- rules: list every grading rule that changes how the final grade is computed, one short plain sentence each. Examples: lowest scores dropped, a final that replaces the lowest midterm, extra credit, minimum requirements to pass. Use an empty list if there are none.
- adjustments: when the syllabus says one item's score replaces the lowest of a group of other items if it is higher (for example a final that replaces the lowest midterm), add {"kind":"replace_lowest","source":"<item name>","targets":["<item name>", ...]}. Use the item names exactly as they appear in items. Use an empty list if there is no such rule.
- adjustments, continued: when the syllabus says the lowest N scores in a category are dropped (for example "lowest two quiz scores dropped"), add {"kind":"drop_lowest","category":"<item name>","count":N}. Use the item name exactly as it appears in items.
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