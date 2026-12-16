// Shared by the AI fill panel and its server action, which enforces both.
export const AI_PROMPT_MAX_LENGTH = 4000;
export const AI_COOLDOWN_SECONDS = 10;

// Backed by public.ai_fill_requests / check_and_record_ai_request — a per-
// server-instance in-memory cooldown doesn't work on Vercel's serverless
// model, so this cap is enforced in the database instead (see
// 20261010060000_ai_fill_request_log.sql).
export const AI_DAILY_LIMIT_PER_USER = 50;

// The file travels in a server-action request, and Vercel refuses any
// function request body over 4.5 MB before the code even runs — a bigger
// file failed with an unreadable error. 4 MB leaves room for the form
// fields and stays far under Gemini's own 20 MB inline limit.
export const AI_FILE_MAX_BYTES = 4 * 1024 * 1024;

export const AI_FILE_ACCEPT = ".pdf,.docx,.txt,image/*";
