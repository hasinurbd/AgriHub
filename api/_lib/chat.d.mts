export interface ChatResult {
  status: number;
  retryAfter?: number;
  body: { success: boolean; reply?: string; message?: string; assistant?: boolean };
}
export function assistantAvailable(): boolean;
export function limitVisitor(address: string, now?: number): number;
export function answerChat(input: unknown, address: string): Promise<ChatResult>;
