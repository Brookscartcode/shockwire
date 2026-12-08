import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-20 text-center">
      <p className="readout text-5xl text-amber">No signal</p>
      <h1 className="font-display text-2xl font-bold">We couldn&apos;t find that page</h1>
      <p className="text-steel">The link may be old, or the ticker or event doesn&apos;t exist. Try search, or head back to the feed.</p>
      <ButtonLink href="/">Back to the feed</ButtonLink>
    </div>
  );
}
