export function verifyInterviewQuotes(
  value: unknown,
  messages: { role: string; content: string }[],
): string[] {
  if (!Array.isArray(value)) return [];
  const answers = messages
    .filter(message => message.role.toLowerCase() === "user")
    .map(message => message.content);
  const quotes = value.filter((quote): quote is string => typeof quote === "string")
    .map(quote => quote.trim())
    .filter(quote => quote.length > 0 && answers.some(answer => answer.includes(quote)));
  return Array.from(new Set(quotes)).slice(0, 8);
}
