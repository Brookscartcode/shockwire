/** Sample-data identities: stable uuids and non-deliverable emails for the demo Floor's fictional users. */
export function sampleUserUuid(mockId: string): string {
  const n = Number(mockId.replace(/\D/g, ""));
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

export const sampleEmail = (mockId: string) => `${mockId}@sample.shockwire.invalid`;
