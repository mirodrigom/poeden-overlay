/** What PoB Redux answers, without dependencies so it can be tested. */

export type PobReply =
  | { status: "ok"; data: unknown }
  /** It understood the question and could not answer it. */
  | { status: "refused"; message: string };

interface Rpc {
  error?: { message?: string };
  result?: {
    isError?: boolean;
    content?: Array<{ text?: string }>;
    structuredContent?: unknown;
  };
}

/** The answer comes as JSON, or in the last event of a stream of them. */
export function readReply(body: string): PobReply {
  const events = body
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice("data:".length).trim())
    .filter(Boolean);
  const { error, result } = JSON.parse(events.at(-1) ?? body) as Rpc;
  if (error || !result) {
    return { status: "refused", message: error?.message ?? "No result" };
  }
  if (result.isError) {
    return { status: "refused", message: result.content?.[0]?.text ?? "" };
  }
  return { status: "ok", data: result.structuredContent };
}
