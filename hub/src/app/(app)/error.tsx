"use client";

import { ErrorState } from "@/components/states/ErrorState";

/** Any dashboard page that fails to render keeps the navigation and shows what to do. */
export default function AppError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState {...props} />;
}
