"use client";
import { useActionState, useEffect, useRef } from "react";
import { sendMessageAction, type MessageState } from "@/lib/actions/contacts";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send } from "lucide-react";

export function MessageComposer({ threadId }: { threadId: string }) {
  const [state, action, pending] = useActionState<MessageState, FormData>(sendMessageAction, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex items-end gap-2">
      <input type="hidden" name="threadId" value={threadId} />
      <Textarea
        name="body"
        rows={2}
        required
        placeholder="Write a message…"
        className="min-h-[44px] flex-1 resize-none"
      />
      <Button type="submit" disabled={pending} size="icon" aria-label="Send">
        <Send className="h-4 w-4" />
      </Button>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
