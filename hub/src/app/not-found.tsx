import { NotFoundState } from "@/components/states/NotFoundState";
import { Wordmark } from "@/components/Wordmark";

/** Addresses outside the dashboard routes. Same look as the rest of the hub, no data. */
export default function RootNotFound() {
  return (
    <div className="lone">
      <Wordmark />
      <NotFoundState />
    </div>
  );
}
