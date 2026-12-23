"use client";

import { ErrorState } from "@/components/states/ErrorState";
import { Wordmark } from "@/components/Wordmark";

/** Errors outside the dashboard shell (sign-in pages). */
export default function RootError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="lone">
      <Wordmark />
      <ErrorState {...props} home={false} />
    </div>
  );
}
