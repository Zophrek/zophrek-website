"use client";
import { Button, type ButtonProps } from "@/components/ui/button";

/** Submit button that asks for confirmation first — guided admin UX for destructive actions. */
export function ConfirmButton({
  confirmMessage,
  children,
  ...props
}: ButtonProps & { confirmMessage: string }) {
  return (
    <Button
      {...props}
      type="submit"
      onClick={(e) => {
        if (!window.confirm(confirmMessage)) e.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}
