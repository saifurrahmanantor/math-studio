import Link from 'next/link';
export default function NotFound() {
  return <section className="glass p-8"><h1 className="font-display text-3xl font-semibold">There is no figure at this address</h1><p className="mt-2 text-soft">The link may be old. All the tools are listed on the <Link href="/" className="underline">start page</Link>.</p></section>;
}
